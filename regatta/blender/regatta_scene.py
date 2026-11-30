"""
Regatta · generador 3D con Blender (bpy, modo headless).

Construye de forma procedural los barcos de la web (lancha, velero, llaüt,
catamarán, catamarán de eventos y yate a motor), el mar al atardecer y las
luces de fiesta. Renderiza las imágenes con Cycles y exporta el catamarán a
.glb para la escena interactiva de Three.js.

Uso:
  python regatta_scene.py card <barco> <salida.png> [ancho] [alto] [muestras]
  python regatta_scene.py hero <golden|dusk> <salida.png> [ancho] [alto] [muestras] [encuadre]
  python regatta_scene.py glb <salida.glb> <luces.json>

Barcos: lancha, velero, llaut, catamaran, maxicat, yate
"""
import bpy, bmesh, math, json, sys, random
from mathutils import Vector
import addon_utils

addon_utils.enable("cycles", default_set=True)
addon_utils.enable("io_scene_gltf2", default_set=True)

random.seed(7)

# ───────────────────────── utilidades ─────────────────────────

def srgb(hexstr):
    h = hexstr.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return (*lin, 1.0)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    addon_utils.enable("cycles", default_set=True)
    addon_utils.enable("io_scene_gltf2", default_set=True)


def principled(m):
    if m.node_tree is None:
        try:
            m.use_nodes = True
        except Exception:
            pass
    for n in m.node_tree.nodes:
        if n.type == "BSDF_PRINCIPLED":
            return n
    n = m.node_tree.nodes.new("ShaderNodeBsdfPrincipled")
    out = [x for x in m.node_tree.nodes if x.type == "OUTPUT_MATERIAL"][0]
    m.node_tree.links.new(n.outputs[0], out.inputs[0])
    return n


def setin(node, names, value):
    for nm in names:
        if nm in node.inputs:
            node.inputs[nm].default_value = value
            return


def mat(name, color, rough=0.45, metal=0.0, emit=None, strength=0.0, alpha=1.0,
        transmission=0.0, coat=0.0):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    b = principled(m)
    setin(b, ["Base Color"], srgb(color))
    setin(b, ["Roughness"], rough)
    setin(b, ["Metallic"], metal)
    if coat:
        setin(b, ["Coat Weight", "Clearcoat"], coat)
    if transmission:
        setin(b, ["Transmission Weight", "Transmission"], transmission)
    if emit:
        setin(b, ["Emission Color", "Emission"], srgb(emit))
        setin(b, ["Emission Strength"], strength)
    if alpha < 1:
        setin(b, ["Alpha"], alpha)
    m.diffuse_color = srgb(color)
    return m


M = {}


def materials():
    M["white"] = mat("Casco blanco", "#F4F1EA", 0.28, coat=0.6)
    M["offwhite"] = mat("Superestructura", "#ECE6DA", 0.35)
    M["navy"] = mat("Azul marino", "#12304D", 0.3, coat=0.5)
    M["coral"] = mat("Coral", "#E8643C", 0.35, coat=0.4)
    M["teal"] = mat("Turquesa", "#1F8A8A", 0.35, coat=0.4)
    M["antifouling"] = mat("Obra viva", "#0E2233", 0.6)
    M["teak"] = mat("Teca", "#B98A5A", 0.6)
    M["wood"] = mat("Madera barnizada", "#8A5A33", 0.3, coat=0.7)
    M["glass"] = mat("Cristal", "#10202C", 0.05, metal=0.2, coat=1.0)
    M["steel"] = mat("Acero", "#C9CFD4", 0.2, metal=1.0)
    M["dark"] = mat("Gris oscuro", "#1E2A33", 0.5)
    M["canvas"] = mat("Lona", "#EFE6D3", 0.8)
    M["sail"] = mat("Vela", "#F7F1E4", 0.75)
    M["cushion"] = mat("Cojines", "#1D3E5E", 0.85)
    M["cushion2"] = mat("Cojines arena", "#E9D9C1", 0.85)
    M["net"] = mat("Red trampolín", "#22313B", 0.9)
    M["wire"] = mat("Cable", "#2A2A2A", 0.6)


BULB_COLORS = ["#FFD39A", "#FFD39A", "#FFD39A", "#FF8A5C", "#FFC54D", "#FF9EC0", "#8FE8E2"]
LANTERN_COLORS = ["#FF7A4D", "#FFB84D", "#FF8FB1", "#FFD27A"]


def link(obj, coll=None):
    (coll or bpy.context.scene.collection).objects.link(obj)
    return obj


def new_obj(name, me, material=None):
    o = bpy.data.objects.new(name, me)
    if material is not None:
        o.data.materials.append(material)
    link(o, BOAT)
    return o


def smooth_bm(bm, angle=35):
    for f in bm.faces:
        f.smooth = True
    lim = math.radians(angle)
    for e in bm.edges:
        if len(e.link_faces) == 2:
            try:
                if e.calc_face_angle() > lim:
                    e.smooth = False
            except ValueError:
                e.smooth = False
        else:
            e.smooth = False


def box(name, size, loc, material, bevel=0.06, rot=(0, 0, 0), segs=2):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel, min(size) * 0.45),
                        segments=segs, affect="EDGES", profile=0.5)
    smooth_bm(bm, 40)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = new_obj(name, me, material)
    o.location = loc
    o.rotation_euler = rot
    return o


def tapered_box(name, x, y, z, loc, material, front_pull=0.6, back_pull=0.2, top_shrink=0.3, bevel=0.08):
    """Superestructura con parabrisas inclinado (proa hacia +Y)."""
    bm = bmesh.new()
    hx, hy = x / 2, y / 2
    tx = hx - top_shrink
    pts = [(-hx, -hy, 0), (hx, -hy, 0), (hx, hy, 0), (-hx, hy, 0),
           (-tx, -hy + back_pull, z), (tx, -hy + back_pull, z), (tx, hy - front_pull, z), (-tx, hy - front_pull, z)]
    v = [bm.verts.new(p) for p in pts]
    for f in [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]:
        bm.faces.new([v[i] for i in f])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2, affect="EDGES", profile=0.5)
    smooth_bm(bm, 40)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = new_obj(name, me, material)
    o.location = loc
    return o


def cyl(name, r, a, b, material, verts=12):
    a, b = Vector(a), Vector(b)
    d = b - a
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=verts, radius1=r, radius2=r, depth=d.length)
    smooth_bm(bm, 50)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = new_obj(name, me, material)
    o.location = (a + b) / 2
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
    return o


def sphere(name, r, loc, material, scale=(1, 1, 1), subdiv=2):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=r)
    for f in bm.faces:
        f.smooth = True
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = new_obj(name, me, material)
    o.location = loc
    o.scale = scale
    return o


def plane_mesh(name, verts, faces, material):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    for p in me.polygons:
        p.use_smooth = True
    return new_obj(name, me, material)


# ───────────────────────── casco procedural ─────────────────────────

def hull(name, L, B, zb, zt, x=0.0, bow_start=0.55, stern_w=0.9, double_ender=False,
         sheer_rise=0.3, stern_rise=0.0, mats=None, section=None, seg_mat=None, n=56):
    """Casco por secciones: proa hacia +Y. Devuelve el objeto."""
    sec = section or [(0, 0), (0.7, 0.1), (1.0, 0.22), (1.03, 0.42), (1.045, 0.55), (1.07, 1.0)]
    seg_mat = seg_mat or [2, 2, 2, 1, 0]  # 0 casco, 1 franja, 2 obra viva
    mats = mats or [M["white"], M["navy"], M["antifouling"], M["teak"]]
    bm = bmesh.new()
    rings = []
    for i in range(n + 1):
        t = i / n
        y = (t - 0.5) * L
        if t > bow_start:
            wf = math.sqrt(max(0.0, 1 - ((t - bow_start) / (1 - bow_start)) ** 2))
        elif double_ender and t < (1 - bow_start):
            k = ((1 - bow_start) - t) / (1 - bow_start)
            wf = math.sqrt(max(0.0, 1 - k ** 2))
        else:
            wf = stern_w + (1 - stern_w) * min(1.0, t / max(bow_start, 1e-3))
        wf = max(wf, 0.02)
        rise = max(0.0, (t - 0.62) / 0.38) ** 1.7
        zbb = zb + (zt - zb) * 0.6 * rise
        if double_ender:
            rise2 = max(0.0, (0.38 - t) / 0.38) ** 1.7
            zbb += (zt - zb) * 0.5 * rise2
        ztt = zt + sheer_rise * (t ** 2.4) + stern_rise * ((1 - t) ** 3)
        right = [(x + sx * wf * B / 2, y, zbb + sz * (ztt - zbb)) for sx, sz in sec]
        left = [(x - p[0] + 2 * x, p[1], p[2]) for p in right]  # espejo respecto a x
        left = [(2 * x - p[0], p[1], p[2]) for p in right]
        ring_pts = list(reversed(left[1:])) + right
        rings.append([bm.verts.new(p) for p in ring_pts])
    ns = len(sec)
    for i in range(n):
        a, b = rings[i], rings[i + 1]
        for j in range(len(a) - 1):
            f = bm.faces.new([a[j], a[j + 1], b[j + 1], b[j]])
            k = (ns - 2 - j) if j < ns - 1 else (j - (ns - 1))
            f.material_index = seg_mat[k]
        f = bm.faces.new([a[0], b[0], b[-1], a[-1]])
        f.material_index = 3
    if not double_ender:
        f = bm.faces.new(rings[0])
        f.material_index = 0
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.004)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    smooth_bm(bm, 32)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    for m_ in mats:
        o.data.materials.append(m_)
    link(o, BOAT)
    return o


# ───────────────────────── luces de fiesta ─────────────────────────

LIGHTS = {"bulbs": [], "wires": [], "lanterns": []}


def string_lights(a, b, sag=0.4, spacing=0.5, make=True, radius=0.055):
    a, b = Vector(a), Vector(b)
    n = max(2, int((b - a).length / spacing))
    pts = []
    for i in range(n + 1):
        t = i / n
        p = a.lerp(b, t)
        p.z -= sag * 4 * t * (1 - t)
        pts.append(p)
    LIGHTS["wires"].append([tuple(p) for p in pts])
    if make:
        # cable
        cd = bpy.data.curves.new("cable", "CURVE")
        cd.dimensions = "3D"
        cd.bevel_depth = 0.008
        sp = cd.splines.new("POLY")
        sp.points.add(len(pts) - 1)
        for i, p in enumerate(pts):
            sp.points[i].co = (p.x, p.y, p.z, 1)
        co = bpy.data.objects.new("cable", cd)
        co.data.materials.append(M["wire"])
        link(co, BOAT)
        co["regatta_skip_glb"] = True
    for i, p in enumerate(pts[1:-1]):
        col = random.choice(BULB_COLORS)
        LIGHTS["bulbs"].append({"p": tuple(p - Vector((0, 0, 0.06))), "c": col})
        if make:
            m = bulb_mat(col)
            o = sphere("bulbo", radius, p - Vector((0, 0, 0.06)), m, subdiv=1)
            o["regatta_skip_glb"] = True


BULB_STRENGTH = {"v": 18.0}


def bulb_mat(col):
    return mat("Bombilla " + col, col, 0.4, emit=col, strength=BULB_STRENGTH["v"])


def lantern(p, col, r=0.2):
    LIGHTS["lanterns"].append({"p": tuple(p), "c": col, "r": r})
    m = mat("Farolillo " + col, col, 0.7, emit=col, strength=BULB_STRENGTH["v"] * 0.45)
    o = sphere("farolillo", r, p, m, scale=(1, 1, 1.25), subdiv=2)
    cyl("hilo farolillo", 0.006, Vector(p) + Vector((0, 0, r * 1.2)), Vector(p) + Vector((0, 0, r * 2.2)), M["wire"], 4)
    return o


# ───────────────────────── barcos ─────────────────────────

def catamaran(s=1.0, party=True, lanterns=True):
    L, Bh, sep = 12.0 * s, 1.55 * s, 2.65 * s
    zb, zt = -0.55 * s, 1.05 * s
    for side in (-1, 1):
        hull("Casco catamarán", L, Bh, zb, zt, x=side * sep, bow_start=0.62, stern_w=0.86,
             sheer_rise=0.12 * s, mats=[M["white"], M["navy"], M["antifouling"], M["teak"]])
    dw = 2 * sep + Bh * 1.05
    box("Puente", (dw, 7.8 * s, 0.32 * s), (0, -1.9 * s, zt + 0.02 * s), M["white"], 0.1 * s)
    box("Cubierta teca", (dw - 0.3 * s, 3.2 * s, 0.05 * s), (0, -4.1 * s, zt + 0.2 * s), M["teak"], 0.02)
    # trampolín y travesaño
    plane_mesh("Trampolín", [(-sep + 0.6 * s, 2.1 * s, zt + 0.05), (sep - 0.6 * s, 2.1 * s, zt + 0.05),
                             (sep - 0.7 * s, 4.9 * s, zt + 0.05), (-sep + 0.7 * s, 4.9 * s, zt + 0.05)],
               [(0, 1, 2, 3)], M["net"])
    cyl("Travesaño", 0.09 * s, (-sep, 4.95 * s, zt + 0.08), (sep, 4.95 * s, zt + 0.08), M["white"], 10)
    # salón
    tapered_box("Salón", 5.2 * s, 4.4 * s, 1.75 * s, (0, -0.9 * s, zt + 0.16 * s), M["offwhite"],
                front_pull=0.9 * s, back_pull=0.05, top_shrink=0.25 * s, bevel=0.12 * s)
    tapered_box("Ventanas salón", 5.28 * s, 3.9 * s, 0.8 * s, (0, -0.75 * s, zt + 0.95 * s), M["glass"],
                front_pull=0.45 * s, back_pull=0.0, top_shrink=0.12 * s, bevel=0.04 * s)
    box("Techo rígido", (5.9 * s, 6.6 * s, 0.14 * s), (0, -2.65 * s, zt + 1.98 * s), M["white"], 0.06 * s)
    for sx in (-1, 1):
        cyl("Pilar", 0.06 * s, (sx * 2.75 * s, -5.6 * s, zt + 0.18 * s), (sx * 2.75 * s, -5.6 * s, zt + 1.92 * s), M["steel"], 10)
    # sofá y mesa en bañera
    box("Sofá", (4.6 * s, 0.7 * s, 0.42 * s), (0, -5.25 * s, zt + 0.42 * s), M["cushion"], 0.12 * s)
    box("Respaldo", (4.6 * s, 0.22 * s, 0.6 * s), (0, -5.62 * s, zt + 0.62 * s), M["cushion"], 0.08 * s)
    box("Mesa", (2.2 * s, 1.0 * s, 0.08 * s), (0, -4.2 * s, zt + 0.7 * s), M["teak"], 0.03 * s)
    cyl("Pie mesa", 0.06 * s, (0, -4.2 * s, zt + 0.2 * s), (0, -4.2 * s, zt + 0.66 * s), M["steel"], 8)
    box("Solárium", (2.6 * s, 1.7 * s, 0.22 * s), (0, 1.75 * s, zt + 1.98 * s + 0.15 * s), M["cushion2"], 0.08 * s)
    # mástil, botavara, jarcia
    mast_y, top = 1.25 * s, zt + 15.5 * s
    cyl("Mástil", 0.1 * s, (0, mast_y, zt + 2.05 * s), (0, mast_y, top), M["offwhite"], 12)
    cyl("Botavara", 0.08 * s, (0, mast_y, zt + 3.1 * s), (0, -4.6 * s, zt + 3.25 * s), M["offwhite"], 10)
    cyl("Funda vela", 0.2 * s, (0, mast_y - 0.3 * s, zt + 3.4 * s), (0, -4.3 * s, zt + 3.5 * s), M["navy"], 12)
    cyl("Estay", 0.012 * s, (0, mast_y, top - 0.2), (0, 4.95 * s, zt + 0.1), M["steel"], 4)
    for sx in (-1, 1):
        cyl("Obenque", 0.01 * s, (0, mast_y, top - 1.0 * s), (sx * (sep + 0.5 * s), mast_y - 0.6 * s, zt + 0.25), M["steel"], 4)
    if party:
        mt = Vector((0, mast_y, top - 0.4 * s))
        string_lights(mt, (0, 4.95 * s, zt + 0.25), sag=0.15 * s)
        for sx in (-1, 1):
            string_lights(mt - Vector((0, 0, 1.0 * s)), (sx * sep, L / 2 - 0.25 * s, zt + 0.35 * s), sag=0.3 * s)
            string_lights(mt - Vector((0, 0, 0.6 * s)), (sx * 2.9 * s, -5.95 * s, zt + 2.05 * s), sag=0.4 * s)
        # perímetro del techo
        y0, y1, ztop = 0.65 * s, -5.95 * s, zt + 2.04 * s
        for sx in (-1, 1):
            string_lights((sx * 2.95 * s, y0, ztop), (sx * 2.95 * s, y1, ztop), sag=0.25 * s, spacing=0.42)
        string_lights((-2.95 * s, y1, ztop), (2.95 * s, y1, ztop), sag=0.25 * s, spacing=0.42)
    if lanterns:
        for i, xx in enumerate([-2.0, -0.7, 0.7, 2.0]):
            lantern((xx * s, -4.6 * s + (i % 2) * 0.5 * s, zt + 1.45 * s), LANTERN_COLORS[i % 4], 0.19 * s)
    return {"L": L, "H": top, "W": dw}


def velero():
    L, B = 12.2, 3.9
    zb, zt = -0.6, 1.05
    hull("Casco velero", L, B, zb, zt, bow_start=0.52, stern_w=0.82, sheer_rise=0.32,
         mats=[M["navy"], M["white"], M["antifouling"], M["teak"]],
         section=[(0, 0), (0.55, 0.06), (0.9, 0.2), (1.0, 0.4), (1.01, 0.5), (1.02, 1.0)])
    tapered_box("Cabina", 2.7, 4.6, 0.55, (0, 0.9, zt + 0.05), M["white"], front_pull=0.6, back_pull=0.1, top_shrink=0.2, bevel=0.1)
    tapered_box("Portillos", 2.74, 3.0, 0.16, (0, 0.8, zt + 0.3), M["glass"], front_pull=0.2, back_pull=0, top_shrink=0.05, bevel=0.03)
    # bañera y rueda
    box("Bancos bañera", (2.6, 2.6, 0.3), (0, -3.0, zt + 0.15), M["teak"], 0.05)
    bm = bmesh.new()
    bmesh.ops.create_circle(bm, segments=24, radius=0.48)
    me = bpy.data.meshes.new("rueda")
    bm.to_mesh(me)
    bm.free()
    o = new_obj("Rueda", me, M["steel"])
    o.location = (0, -4.3, zt + 0.95)
    o.rotation_euler = (math.radians(90), 0, 0)
    sk = o.modifiers.new("piel", "SKIN")
    sk.use_smooth_shade = True
    for v in o.data.skin_vertices[0].data:
        v.radius = (0.025, 0.025)
    mast_y, top = 1.9, zt + 16.5
    cyl("Mástil", 0.11, (0, mast_y, zt + 0.5), (0, mast_y, top), M["offwhite"], 12)
    cyl("Botavara", 0.08, (0, mast_y, zt + 2.0), (0, -3.6, zt + 2.1), M["offwhite"], 10)
    cyl("Estay", 0.012, (0, mast_y, top - 0.3), (0, L / 2 - 0.05, zt + 0.45), M["steel"], 4)
    cyl("Backstay", 0.012, (0, mast_y, top - 0.1), (0, -L / 2 + 0.2, zt + 0.3), M["steel"], 4)
    # mayor con bolsa
    verts, faces = [], []
    rows, cols = 14, 8
    for i in range(rows + 1):
        u = i / rows
        z = zt + 2.15 + u * (top - zt - 2.6)
        foot = 5.4 * (1 - u) ** 1.05 + 0.15
        for j in range(cols + 1):
            v = j / cols
            yy = mast_y - 0.12 - v * foot
            xx = 0.55 * math.sin(math.pi * v) * (1 - u * 0.75)
            verts.append((xx, yy, z))
    for i in range(rows):
        for j in range(cols):
            a = i * (cols + 1) + j
            faces.append((a, a + 1, a + cols + 2, a + cols + 1))
    plane_mesh("Vela mayor", verts, faces, M["sail"])
    # génova
    verts, faces = [], []
    for i in range(rows + 1):
        u = i / rows
        head = Vector((0, mast_y + 0.15, top - 2.4))
        tack = Vector((0, L / 2 - 0.35, zt + 0.6))
        clew = Vector((0.9, mast_y - 1.6, zt + 1.4))
        luff = tack.lerp(head, u)
        for j in range(cols + 1):
            v = j / cols
            p = luff.lerp(head.lerp(clew, 1 - u) if False else clew.lerp(head, u), v)
            p.x += 0.5 * math.sin(math.pi * v) * (1 - u)
            verts.append(tuple(p))
    for i in range(rows):
        for j in range(cols):
            a = i * (cols + 1) + j
            faces.append((a, a + 1, a + cols + 2, a + cols + 1))
    plane_mesh("Génova", verts, faces, M["sail"])
    return {"L": L, "H": top, "W": B}


def lancha():
    L, B = 7.4, 2.55
    zb, zt = -0.38, 0.72
    hull("Casco lancha", L, B, zb, zt, bow_start=0.48, stern_w=0.93, sheer_rise=0.28,
         mats=[M["white"], M["coral"], M["antifouling"], M["cushion2"]],
         section=[(0, 0), (0.72, 0.13), (1.0, 0.24), (1.03, 0.45), (1.045, 0.58), (1.06, 1.0)])
    box("Consola", (0.95, 0.8, 0.85), (0, 0.15, zt + 0.42), M["white"], 0.12)
    o = box("Parabrisas", (1.05, 0.06, 0.42), (0, 0.48, zt + 0.98), M["glass"], 0.02)
    o.rotation_euler = (math.radians(-28), 0, 0)
    box("Solárium proa", (1.7, 1.5, 0.22), (0, 1.9, zt + 0.12), M["cushion2"], 0.08)
    box("Banco popa", (2.1, 0.7, 0.32), (0, -2.45, zt + 0.16), M["cushion2"], 0.1)
    box("Respaldo popa", (2.1, 0.18, 0.4), (0, -2.85, zt + 0.42), M["cushion2"], 0.06)
    box("Asiento piloto", (0.8, 0.6, 0.35), (0, -0.85, zt + 0.25), M["cushion2"], 0.1)
    box("Motor", (0.62, 0.55, 0.95), (0, -L / 2 - 0.22, zt + 0.15), M["white"], 0.18)
    box("Pata motor", (0.18, 0.3, 0.9), (0, -L / 2 - 0.25, zt - 0.7), M["dark"], 0.04)
    for sx in (-1, 1):
        for sy in (-1.2, 0.9):
            cyl("Poste toldo", 0.03, (sx * 0.85, sy, zt + 0.1), (sx * 0.85, sy, zt + 1.75), M["steel"], 8)
    box("Toldo", (1.95, 2.4, 0.08), (0, -0.15, zt + 1.78), M["canvas"], 0.04)
    for sx in (-1, 1):
        cyl("Barandilla", 0.018, (sx * 0.9, 0.9, zt + 0.32), (sx * 0.55, 3.2, zt + 0.55), M["steel"], 6)
    return {"L": L, "H": 2.5, "W": B}


def llaut():
    L, B = 9.2, 3.0
    zb, zt = -0.5, 0.85
    hull("Casco llaüt", L, B, zb, zt, bow_start=0.6, double_ender=True, sheer_rise=0.42, stern_rise=0.3,
         mats=[M["white"], M["teal"], M["antifouling"], M["teak"]],
         section=[(0, 0), (0.6, 0.12), (0.92, 0.32), (1.0, 0.5), (1.02, 0.86), (1.03, 1.0)],
         seg_mat=[2, 2, 0, 0, 1])
    cyl("Roda", 0.08, (0, L / 2 - 0.05, zt + 0.2), (0, L / 2 + 0.1, zt + 1.15), M["wood"], 8)
    box("Tambucho", (1.5, 1.3, 0.55), (0, -0.3, zt + 0.27), M["wood"], 0.06)
    box("Bancos", (2.4, 2.4, 0.3), (0, -2.0, zt + 0.15), M["teak"], 0.05)
    box("Colchoneta", (2.0, 1.8, 0.16), (0, 1.9, zt + 0.25), M["cushion"], 0.06)
    for sx in (-1, 1):
        for sy in (-3.0, 0.2):
            cyl("Poste toldo", 0.035, (sx * 1.15, sy, zt + 0.15), (sx * 1.15, sy, zt + 1.85), M["wood"], 8)
    # toldo con caída
    verts, faces = [], []
    for i in range(7):
        y = -3.15 + i * 0.58
        for j in range(5):
            x = -1.3 + j * 0.65
            z = zt + 1.95 + 0.12 * math.cos((j - 2) / 2 * math.pi / 2)
            verts.append((x, y, z))
    for i in range(6):
        for j in range(4):
            a = i * 5 + j
            faces.append((a, a + 1, a + 6, a + 5))
    plane_mesh("Toldo", verts, faces, M["canvas"])
    return {"L": L, "H": 3.0, "W": B}


def yate():
    L, B = 16.5, 4.7
    zb, zt = -0.7, 1.55
    hull("Casco yate", L, B, zb, zt, bow_start=0.5, stern_w=0.94, sheer_rise=0.45,
         mats=[M["white"], M["navy"], M["antifouling"], M["teak"]],
         section=[(0, 0), (0.7, 0.1), (1.0, 0.2), (1.03, 0.32), (1.045, 0.42), (1.07, 1.0)])
    tapered_box("Superestructura", 4.1, 8.6, 1.35, (0, -0.6, zt + 0.02), M["offwhite"], front_pull=1.6, back_pull=0.1, top_shrink=0.2, bevel=0.18)
    tapered_box("Cristales", 4.17, 7.8, 0.62, (0, -0.4, zt + 0.55), M["glass"], front_pull=0.8, back_pull=0, top_shrink=0.06, bevel=0.05)
    tapered_box("Flybridge", 3.8, 5.0, 0.55, (0, -2.0, zt + 1.36), M["white"], front_pull=0.5, back_pull=0.0, top_shrink=0.1, bevel=0.12)
    box("Hardtop", (3.7, 3.8, 0.12), (0, -2.6, zt + 3.2), M["white"], 0.05)
    for sx in (-1, 1):
        for sy in (-4.2, -1.0):
            cyl("Poste", 0.05, (sx * 1.6, sy, zt + 1.9), (sx * 1.6, sy, zt + 3.15), M["steel"], 8)
        for i, yy in enumerate((-2.0, 0.0, 2.0)):
            box("Ventana casco", (0.06, 1.3, 0.22), (sx * 2.47, yy, zt - 0.35), M["glass"], 0.03)
    box("Plataforma baño", (4.2, 1.2, 0.14), (0, -L / 2 - 0.45, 0.35), M["teak"], 0.03)
    box("Solárium proa", (2.6, 2.0, 0.22), (0, 4.3, zt + 0.35), M["cushion2"], 0.08)
    box("Sofá fly", (2.8, 0.6, 0.3), (0, -4.1, zt + 2.05), M["cushion2"], 0.1)
    for sx in (-1, 1):
        cyl("Barandilla", 0.025, (sx * 2.1, 2.0, zt + 0.75), (sx * 1.0, 7.2, zt + 0.95), M["steel"], 6)
    return {"L": L, "H": 5.4, "W": B}


BOATS = {"lancha": lancha, "velero": velero, "llaut": llaut, "catamaran": lambda: catamaran(1.0),
         "maxicat": lambda: catamaran(1.5), "yate": yate}


# ───────────────────────── mar y cielo ─────────────────────────

SKIES = {
    "golden": dict(stops=[(0.0, "#FFD08A"), (0.025, "#FFB27A"), (0.07, "#F49A8E"), (0.15, "#B994B8"), (0.3, "#6F8EC4"), (0.6, "#3A68A8"), (1.0, "#22497F")],
                   glow="#FFB45E", glow_k=3.0, glow_pow=24.0, sun_el=4.0, sun_str=3.0, sun_col="#FFB37A",
                   water="#0E3A55", bulbs=6.0, exposure=0.0),
    "dusk": dict(stops=[(0.0, "#FF9A55"), (0.02, "#F77C68"), (0.06, "#D8607E"), (0.13, "#8A4E8E"), (0.25, "#463F7E"), (0.5, "#1E2A5C"), (1.0, "#0C1634")],
                 glow="#FF8A40", glow_k=2.5, glow_pow=20.0, sun_el=1.2, sun_str=0.8, sun_col="#FF8A5A",
                 water="#0A2236", bulbs=30.0, exposure=0.0),
}


def world(preset, sun_dir):
    P = SKIES[preset]
    w = bpy.data.worlds.new("Cielo")
    bpy.context.scene.world = w
    try:
        w.use_nodes = True
    except Exception:
        pass
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    norm = nt.nodes.new("ShaderNodeVectorMath")
    norm.operation = "NORMALIZE"
    nt.links.new(tc.outputs["Generated"], norm.inputs[0])
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(norm.outputs[0], sep.inputs[0])
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs[1].default_value = 0.0
    mr.inputs[2].default_value = 1.0
    nt.links.new(sep.outputs[2], mr.inputs[0])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    els = ramp.color_ramp.elements
    els[0].position, els[0].color = P["stops"][0][0], srgb(P["stops"][0][1])
    els[1].position, els[1].color = P["stops"][-1][0], srgb(P["stops"][-1][1])
    for pos, c in P["stops"][1:-1]:
        e = els.new(pos)
        e.color = srgb(c)
    nt.links.new(mr.outputs[0], ramp.inputs[0])
    # halo del sol
    dot = nt.nodes.new("ShaderNodeVectorMath")
    dot.operation = "DOT_PRODUCT"
    dot.inputs[1].default_value = sun_dir
    nt.links.new(norm.outputs[0], dot.inputs[0])
    clamp = nt.nodes.new("ShaderNodeMath")
    clamp.operation = "MAXIMUM"
    clamp.inputs[1].default_value = 0.0
    nt.links.new(dot.outputs["Value"], clamp.inputs[0])
    pw = nt.nodes.new("ShaderNodeMath")
    pw.operation = "POWER"
    pw.inputs[1].default_value = P["glow_pow"]
    nt.links.new(clamp.outputs[0], pw.inputs[0])
    mul = nt.nodes.new("ShaderNodeMath")
    mul.operation = "MULTIPLY"
    mul.inputs[1].default_value = P["glow_k"]
    nt.links.new(pw.outputs[0], mul.inputs[0])
    pw2 = nt.nodes.new("ShaderNodeMath")
    pw2.operation = "POWER"
    pw2.inputs[1].default_value = 6000.0
    nt.links.new(clamp.outputs[0], pw2.inputs[0])
    mul2 = nt.nodes.new("ShaderNodeMath")
    mul2.operation = "MULTIPLY"
    mul2.inputs[1].default_value = 6.0
    nt.links.new(pw2.outputs[0], mul2.inputs[0])
    add = nt.nodes.new("ShaderNodeMath")
    add.operation = "ADD"
    nt.links.new(mul.outputs[0], add.inputs[0])
    nt.links.new(mul2.outputs[0], add.inputs[1])
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "ADD"
    nt.links.new(add.outputs[0], mix.inputs[0])
    nt.links.new(ramp.outputs[0], mix.inputs[6])
    mix.inputs[7].default_value = srgb(P["glow"])
    # bajo el horizonte: tono del agua profunda
    below = nt.nodes.new("ShaderNodeMath")
    below.operation = "LESS_THAN"
    below.inputs[1].default_value = 0.0
    nt.links.new(sep.outputs[2], below.inputs[0])
    mix2 = nt.nodes.new("ShaderNodeMix")
    mix2.data_type = "RGBA"
    nt.links.new(below.outputs[0], mix2.inputs[0])
    nt.links.new(mix.outputs[2], mix2.inputs[6])
    mix2.inputs[7].default_value = srgb(P["stops"][0][1])
    nt.links.new(mix2.outputs[2], bg.inputs[0])
    bg.inputs[1].default_value = 1.0
    nt.links.new(bg.outputs[0], out.inputs[0])


def sea(preset, seed=3):
    P = SKIES[preset]
    wm = mat("Agua", P["water"], 0.09)
    b = principled(wm)
    setin(b, ["Specular IOR Level", "Specular"], 0.6)
    me = bpy.data.meshes.new("Mar")
    me.from_pydata([(-1, -1, 0), (1, -1, 0), (1, 1, 0), (-1, 1, 0)], [], [(0, 1, 2, 3)])
    o = bpy.data.objects.new("Mar", me)
    link(o)
    o.data.materials.append(wm)
    oc = o.modifiers.new("Oleaje", "OCEAN")
    oc.geometry_mode = "GENERATE"
    oc.spatial_size = 22
    oc.repeat_x = oc.repeat_y = 9
    oc.resolution = 14
    oc.wave_scale = 0.42
    oc.choppiness = 1.1
    oc.wind_velocity = 7
    oc.wave_alignment = 0.4
    oc.random_seed = seed
    o.location = (-99, -99, 0)
    # horizonte lejano
    me2 = bpy.data.meshes.new("Horizonte")
    R = 60000
    me2.from_pydata([(-R, -R, -0.05), (R, -R, -0.05), (R, R, -0.05), (-R, R, -0.05)], [], [(0, 1, 2, 3)])
    o2 = bpy.data.objects.new("Horizonte", me2)
    link(o2)
    wm2 = mat("Agua lejana", P["water"], 0.07)
    nt = wm2.node_tree
    bsdf = principled(wm2)
    tex = nt.nodes.new("ShaderNodeTexNoise")
    tex.inputs["Scale"].default_value = 1.2
    tex.inputs["Detail"].default_value = 6.0
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.3
    nt.links.new(tex.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    o2.data.materials.append(wm2)
    for p in o.data.polygons:
        p.use_smooth = True


def lighting(preset, sun_dir):
    P = SKIES[preset]
    ld = bpy.data.lights.new("Sol", "SUN")
    ld.energy = P["sun_str"]
    ld.color = srgb(P["sun_col"])[:3]
    ld.angle = math.radians(1.5)
    so = bpy.data.objects.new("Sol", ld)
    link(so)
    so.rotation_mode = "QUATERNION"
    so.rotation_quaternion = Vector((0, 0, -1)).rotation_difference(-Vector(sun_dir).normalized())


def camera(target, az, el, dist, lens=50, shift_y=0.0, pan=0.0):
    cd = bpy.data.cameras.new("Cámara")
    cd.lens = lens
    cd.clip_start = 0.1
    cd.clip_end = 20000
    cd.shift_y = shift_y
    c = bpy.data.objects.new("Cámara", cd)
    link(c)
    t = Vector(target)
    d = Vector((math.cos(math.radians(el)) * math.sin(math.radians(az)),
                math.cos(math.radians(el)) * math.cos(math.radians(az)),
                math.sin(math.radians(el))))
    c.location = t + d * dist
    c.rotation_mode = "QUATERNION"
    c.rotation_quaternion = (-d).to_track_quat("-Z", "Y")
    if pan:
        from mathutils import Quaternion
        c.rotation_quaternion = Quaternion((0, 0, 1), math.radians(pan)) @ c.rotation_quaternion
    bpy.context.scene.camera = c
    return c


VIEW = {"t": "Standard", "l": "None"}
import os
if os.environ.get("RVIEW"):
    VIEW["t"], VIEW["l"] = os.environ["RVIEW"].split("|")


def render_settings(w, h, samples, exposure=0.0):
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.device = "CPU"
    s.cycles.samples = samples
    s.cycles.use_adaptive_sampling = True
    s.cycles.use_denoising = True
    try:
        s.cycles.denoiser = "OPENIMAGEDENOISE"
    except Exception:
        pass
    s.cycles.max_bounces = 6
    s.cycles.glossy_bounces = 3
    s.cycles.transparent_max_bounces = 4
    s.render.resolution_x, s.render.resolution_y = w, h
    s.render.resolution_percentage = 100
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_mode = "RGB"
    s.render.film_transparent = False
    try:
        s.view_settings.view_transform = VIEW["t"]
        s.view_settings.look = VIEW["l"]
    except Exception:
        pass
    s.view_settings.exposure = exposure
    s.render.threads_mode = "AUTO"


def sun_vector(az, el):
    return (math.cos(math.radians(el)) * math.sin(math.radians(az)),
            math.cos(math.radians(el)) * math.cos(math.radians(az)),
            math.sin(math.radians(el)))


# ───────────────────────── tareas ─────────────────────────

CARD_CAM = {
    # azimut, elevación, distancia, objetivo z, lente, giro del barco
    "lancha": (38, 7, 14.5, 1.5, 50, 0),
    "velero": (62, 5, 32, 5.6, 50, 0),
    "llaut": (40, 6.5, 17.5, 1.7, 50, 0),
    "catamaran": (40, 5.5, 30, 4.6, 50, 0),
    "maxicat": (40, 5.5, 44, 6.6, 50, 0),
    "yate": (40, 6, 28, 3.0, 50, 0),
}


def setup(preset, boat, party):
    global BOAT
    reset()
    BOAT = bpy.data.collections.new("Barco")
    bpy.context.scene.collection.children.link(BOAT)
    materials()
    BULB_STRENGTH["v"] = SKIES[preset]["bulbs"]
    if boat in ("catamaran", "maxicat"):
        info = catamaran(1.0 if boat == "catamaran" else 1.5, party=party, lanterns=party)
    else:
        info = BOATS[boat]()
    return info


def task_card(boat, out, w=1200, h=900, samples=96):
    preset = "golden"
    setup(preset, boat, party=False)
    az, el, dist, tz, lens, rot = CARD_CAM[boat]
    sd = sun_vector(az - 196, SKIES[preset]["sun_el"])
    world(preset, sd)
    sea(preset)
    lighting(preset, sd)
    # luz de relleno cálida desde cámara
    fl = bpy.data.lights.new("Relleno", "AREA")
    fl.energy = 900 if boat not in ("maxicat",) else 2000
    fl.size = 12
    fl.color = srgb("#FFD2B0")[:3]
    fo = bpy.data.objects.new("Relleno", fl)
    link(fo)
    cam = camera((0, 0, tz), az, el, dist, lens)
    fo.location = cam.location + Vector((0, 0, 6))
    fo.rotation_mode = "QUATERNION"
    fo.rotation_quaternion = (Vector((0, 0, tz)) - fo.location).to_track_quat("-Z", "Y")
    render_settings(w, h, samples, SKIES[preset]["exposure"])
    bpy.context.scene.render.filepath = out
    bpy.ops.render.render(write_still=True)


def task_hero(preset, out, w=1920, h=1080, samples=128, framing="land"):
    setup(preset, "catamaran", party=True)
    if framing == "land":
        az, el, dist, tz, lens, shift, pan = 50, 4.5, 50, 7.5, 40, 0.0, 9
    elif framing == "port":
        az, el, dist, tz, lens, shift, pan = 42, 3.5, 31, 5.0, 30, 0.14, 0
    else:  # og
        az, el, dist, tz, lens, shift, pan = 50, 4.5, 46, 7.0, 40, 0.0, 12
    sd = sun_vector(az - 200, SKIES[preset]["sun_el"])
    world(preset, sd)
    sea(preset, seed=5)
    lighting(preset, sd)
    fl = bpy.data.lights.new("Relleno", "AREA")
    fl.energy = 700
    fl.size = 14
    fl.color = srgb("#FFB8A0")[:3]
    fo = bpy.data.objects.new("Relleno", fl)
    link(fo)
    cam = camera((0, -1.0, tz), az, el, dist, lens, shift, pan)
    fo.location = cam.location + Vector((0, 0, 8))
    fo.rotation_mode = "QUATERNION"
    fo.rotation_quaternion = (Vector((0, 0, tz)) - fo.location).to_track_quat("-Z", "Y")
    # luz cálida de las guirnaldas sobre la cubierta
    for p in [(0, -3.5, 2.6), (0, 0.5, 3.6), (0, 4.0, 2.0)]:
        pl = bpy.data.lights.new("Guirnalda", "POINT")
        pl.energy = 120 if preset == "dusk" else 40
        pl.color = srgb("#FFB46B")[:3]
        pl.shadow_soft_size = 1.5
        po = bpy.data.objects.new("Guirnalda", pl)
        po.location = p
        link(po)
    render_settings(w, h, samples, SKIES[preset]["exposure"])
    bpy.context.scene.render.filepath = out
    bpy.ops.render.render(write_still=True)


def task_glb(out, lights_json):
    setup("dusk", "catamaran", party=True)
    for o in list(BOAT.objects):
        if o.get("regatta_skip_glb"):
            bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.object.select_all(action="DESELECT")
    for o in BOAT.objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = BOAT.objects[0]
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True,
                              export_apply=True, export_yup=True, export_cameras=False,
                              export_lights=False, export_materials="EXPORT")
    conv = lambda p: [round(p[0], 3), round(p[2], 3), round(-p[1], 3)]
    data = {
        "bulbs": [{"p": conv(b["p"]), "c": b["c"]} for b in LIGHTS["bulbs"]],
        "wires": [[conv(p) for p in w] for w in LIGHTS["wires"]],
        "lanterns": [{"p": conv(l["p"]), "c": l["c"], "r": l["r"]} for l in LIGHTS["lanterns"]],
    }
    with open(lights_json, "w") as f:
        json.dump(data, f, separators=(",", ":"))


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[0] == "card":
        task_card(a[1], a[2], *[int(x) for x in a[3:6]])
    elif a[0] == "hero":
        extra = a[3:]
        nums = [int(x) for x in extra[:3]]
        task_hero(a[1], a[2], *nums, *(extra[3:4] or []))
    elif a[0] == "glb":
        task_glb(a[1], a[2])
