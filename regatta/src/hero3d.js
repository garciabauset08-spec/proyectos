/* ==========================================================================
   Regatta · escena 3D del hero (Three.js)
   Catamarán modelado en Blender (assets/models/catamaran.glb, Draco),
   mar con reflejos planos, cielo de atardecer que anochece con el scroll,
   guirnaldas que se encienden en ola y confeti.
   Se compila con esbuild → js/hero3d.js (npm run build).
   ========================================================================== */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

const MODEL_URL = new URL('../assets/models/catamaran.glb', import.meta.url).href;
const LIGHTS_URL = new URL('../assets/models/catamaran-lights.json', import.meta.url).href;
const DRACO_URL = new URL('./vendor/draco/', import.meta.url).href;

const PALETTE = {
  golden: { top: '#2E5A93', mid: '#B994B8', low: '#F49A8E', hor: '#FFC98A', glow: '#FFB45E', deep: '#0E3A55' },
  dusk: { top: '#0C1634', mid: '#463F7E', low: '#D8607E', hor: '#FF9A55', glow: '#FF8A40', deep: '#081A2B' },
};
const col = (h) => new THREE.Color(h);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

const SKY_GLSL = /* glsl */`
  uniform vec3 uTop, uMid, uLow, uHor, uGlow, uDeep, uSunDir;
  vec3 skyColor(vec3 d) {
    float h = d.y;
    float t = max(h, 0.0);
    vec3 c = mix(uHor, uLow, smoothstep(0.0, 0.05, t));
    c = mix(c, uMid, smoothstep(0.03, 0.2, t));
    c = mix(c, uTop, smoothstep(0.15, 0.65, t));
    float s = max(dot(d, uSunDir), 0.0);
    c += uGlow * (pow(s, 28.0) * 0.3 + pow(s, 260.0) * 0.32);
    c += vec3(1.0, 0.86, 0.62) * smoothstep(0.99955, 0.99975, s) * 1.05;
    return h < 0.0 ? mix(c, uDeep, smoothstep(0.0, -0.08, h)) : c;
  }
`;

export async function initHero(canvas, { onReady } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
  let dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(dpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 6000);

  /* ───── uniforms compartidos del cielo ───── */
  const sunAz = THREE.MathUtils.degToRad(-122);
  const sunEl = THREE.MathUtils.degToRad(1.8);
  const sunDir = new THREE.Vector3(Math.sin(sunAz) * Math.cos(sunEl), Math.sin(sunEl), -Math.cos(sunAz) * Math.cos(sunEl)).normalize();
  const U = {
    uTop: { value: col('#000') }, uMid: { value: col('#000') }, uLow: { value: col('#000') }, uHor: { value: col('#000') },
    uGlow: { value: col('#000') }, uDeep: { value: col('#000') }, uSunDir: { value: sunDir },
  };
  const setDusk = (k) => {
    for (const key of ['top', 'mid', 'low', 'hor', 'glow', 'deep']) {
      const u = U['u' + key[0].toUpperCase() + key.slice(1)];
      u.value.copy(col(PALETTE.golden[key])).lerp(col(PALETTE.dusk[key]), k);
    }
  };

  /* ───── cielo ───── */
  const skyMat = new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false,
    vertexShader: /* glsl */`varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */`${SKY_GLSL} varying vec3 vDir; void main(){ gl_FragColor = vec4(skyColor(normalize(vDir)), 1.0); }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 48, 24), skyMat);
  sky.frustumCulled = false;
  scene.add(sky);

  /* ───── reflejo plano ───── */
  const reflRT = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType });
  const mirrorCam = new THREE.PerspectiveCamera();
  const textureMatrix = new THREE.Matrix4();
  const clipPlane = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.02)];

  /* ───── mar ───── */
  const waterU = {
    ...U,
    uTime: { value: 0 }, uRefl: { value: reflRT.texture }, uTexMat: { value: textureMatrix },
    uLights: { value: 0 }, uWarm: { value: col('#FFB45E') },
  };
  const waterMat = new THREE.ShaderMaterial({
    uniforms: waterU,
    vertexShader: /* glsl */`
      uniform mat4 uTexMat; varying vec3 vWorld; varying vec4 vReflUv;
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz; vReflUv = uTexMat * w;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      ${SKY_GLSL}
      uniform float uTime, uLights; uniform sampler2D uRefl; uniform vec3 uWarm;
      varying vec3 vWorld; varying vec4 vReflUv;
      vec2 wave(vec2 p, vec2 dir, float freq, float amp, float speed){
        float ph = dot(p, dir) * freq + uTime * speed;
        return dir * cos(ph) * freq * amp;
      }
      void main(){
        vec3 V = normalize(cameraPosition - vWorld);
        float dist = length(cameraPosition - vWorld);
        vec2 p = vWorld.xz;
        vec2 g = vec2(0.0);
        g += wave(p, normalize(vec2(0.8, 0.6)), 0.21, 0.32, 0.9);
        g += wave(p, normalize(vec2(-0.5, 0.9)), 0.37, 0.18, 1.3);
        g += wave(p, normalize(vec2(0.95, -0.3)), 0.73, 0.09, 1.9);
        g += wave(p, normalize(vec2(-0.2, -1.0)), 1.31, 0.045, 2.6);
        g += wave(p, normalize(vec2(0.6, -0.8)), 2.7, 0.018, 3.7);
        g *= mix(1.0, 0.12, smoothstep(40.0, 900.0, dist));
        vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
        vec3 R = reflect(-V, N);
        R.y = abs(R.y);
        float f = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
        vec3 skyR = skyColor(normalize(R));
        vec4 rp = vReflUv; rp.xy += N.xz * 1.6 * rp.w * 0.06;
        vec4 boat = texture2DProj(uRefl, rp);
        vec3 refl = mix(skyR, boat.rgb * 0.85, clamp(boat.a, 0.0, 1.0));
        vec3 c = mix(uDeep, refl, clamp(f * 1.15, 0.0, 1.0));
        // reflejo cálido de las guirnaldas bajo el barco
        vec2 q = vWorld.xz;
        float glow = exp(-(q.x * q.x) / 50.0 - (q.y * q.y) / 70.0);
        float ripple = 0.6 + 0.4 * sin(q.x * 3.1 + uTime * 2.0) * sin(q.y * 2.3 - uTime * 1.6);
        c += uWarm * glow * ripple * uLights * 0.22;
        // brillo del sol
        float sp = pow(max(dot(R, uSunDir), 0.0), 1400.0);
        c += uGlow * sp * 0.9;
        // niebla hacia el horizonte
        c = mix(c, skyColor(normalize(vec3(-V.x, 0.004, -V.z))), smoothstep(250.0, 2600.0, dist));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), waterMat);
  water.rotation.x = -Math.PI / 2;
  scene.add(water);

  /* ───── luces ───── */
  const hemi = new THREE.HemisphereLight(0xffffff, 0x0b2133, 1.1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffb37a, 2.0);
  sun.position.copy(sunDir).multiplyScalar(100);
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xffc2b0, 1.1);
  fill.position.set(60, 30, -20);
  scene.add(fill);

  // Entorno para los reflejos de la pintura (se genera a partir del cielo)
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), skyMat));
  let envRT = null;
  let envK = -1;
  const updateEnv = (k) => {
    if (Math.abs(k - envK) < 0.08) return;
    envK = k;
    const old = envRT;
    envRT = pmrem.fromScene(envScene, 0.02);
    scene.environment = envRT.texture;
    if (old) old.dispose();
  };

  /* ───── barco ───── */
  const draco = new DRACOLoader().setDecoderPath(DRACO_URL);
  const loader = new GLTFLoader().setDRACOLoader(draco);
  const [gltf, lightData] = await Promise.all([
    loader.loadAsync(MODEL_URL),
    fetch(LIGHTS_URL).then((r) => r.json()),
  ]);
  const boat = new THREE.Group();
  boat.add(gltf.scene);
  scene.add(boat);

  const lanternMats = [];
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material;
    if (m && m.name && m.name.startsWith('Farolillo')) {
      m.userData.base = m.emissive.clone();
      m.toneMapped = false;
      lanternMats.push(m);
    }
    if (m && m.isMeshStandardMaterial) m.envMapIntensity = 0.9;
  });

  // Bombillas instanciadas
  const bulbs = lightData.bulbs;
  const bulbGeo = new THREE.SphereGeometry(0.075, 10, 8);
  const bulbMat = new THREE.MeshBasicMaterial({ toneMapped: false });
  const bulbMesh = new THREE.InstancedMesh(bulbGeo, bulbMat, bulbs.length);
  const tmp = new THREE.Object3D();
  const mastTop = new THREE.Vector3(0, 16, -1.2);
  const bulbInfo = bulbs.map((b, i) => {
    tmp.position.set(...b.p);
    tmp.updateMatrix();
    bulbMesh.setMatrixAt(i, tmp.matrix);
    const c = col(b.c);
    return { base: c, delay: 0.25 + tmp.position.distanceTo(mastTop) * 0.06, phase: Math.random() * 6.28, speed: 1.5 + Math.random() * 2.5 };
  });
  bulbMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(bulbs.length * 3), 3);
  boat.add(bulbMesh);

  // Cables de las guirnaldas
  const wireMat = new THREE.LineBasicMaterial({ color: 0x14141c, transparent: true, opacity: 0.55 });
  lightData.wires.forEach((w) => {
    const g = new THREE.BufferGeometry().setFromPoints(w.map((p) => new THREE.Vector3(...p)));
    boat.add(new THREE.Line(g, wireMat));
  });

  // Luz cálida sobre cubierta
  const deckLights = [[0, 3.6, 4], [0, 4.2, -1], [0, 2.4, -5]].map((p) => {
    const l = new THREE.PointLight(0xffb46b, 0, 14, 2);
    l.position.set(...p);
    boat.add(l);
    return l;
  });

  /* ───── confeti ───── */
  const CONF = 240;
  const confGeo = new THREE.PlaneGeometry(0.14, 0.08);
  const confMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false });
  const confetti = new THREE.InstancedMesh(confGeo, confMat, CONF);
  const confCols = ['#FF7A4D', '#FFC24B', '#FF8FB1', '#8FE8E2', '#FBF6EE', '#F26B3A'].map(col);
  const confData = Array.from({ length: CONF }, (_, i) => {
    const a = Math.random() * Math.PI * 2;
    const r = 2 + Math.random() * 9;
    confetti.setColorAt(i, confCols[i % confCols.length].clone().multiplyScalar(0.85));
    return {
      x: Math.cos(a) * r, z: Math.sin(a) * r - 1, y: Math.random() * 16,
      vy: 0.35 + Math.random() * 0.5, sway: Math.random() * 6.28, rx: Math.random() * 6, ry: Math.random() * 6, spin: 1 + Math.random() * 3,
    };
  });
  confetti.frustumCulled = false;
  scene.add(confetti);

  /* ───── postproceso ───── */
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.8, 0.5, 1.0);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  /* ───── tamaño y cámara ───── */
  let W = 1;
  let H = 1;
  const resize = () => {
    const r = canvas.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width));
    H = Math.max(1, Math.round(r.height));
    renderer.setSize(W, H, false);
    composer.setSize(W, H);
    composer.setPixelRatio(dpr);
    bloom.resolution.set(W / 2, H / 2);
    reflRT.setSize(Math.round(W * dpr * 0.5), Math.round(H * dpr * 0.5));
    camera.aspect = W / H;
    // desplaza el barco hacia la derecha para dejar sitio al titular
    const shift = W > 1100 ? 0.2 : 0.12;
    camera.setViewOffset(W, H, -W * shift, 0, W, H);
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  const target = new THREE.Vector3(0, 5.2, 0);
  const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
  window.addEventListener('pointermove', (e) => {
    mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.y = (e.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });

  let progress = 0;
  let sp = 0;

  const placeCamera = () => {
    sp += (progress - sp) * 0.08;
    mouse.sx += (mouse.x - mouse.sx) * 0.05;
    mouse.sy += (mouse.y - mouse.sy) * 0.05;
    const az = THREE.MathUtils.degToRad(lerp(48, 78, sp) + mouse.sx * 3);
    const el = THREE.MathUtils.degToRad(lerp(5.5, 10, sp) - mouse.sy * 1.2);
    const dist = lerp(50, 38, sp);
    camera.position.set(
      target.x + Math.sin(az) * Math.cos(el) * dist,
      target.y + Math.sin(el) * dist,
      target.z - Math.cos(az) * Math.cos(el) * dist,
    );
    camera.lookAt(target.x, target.y + lerp(0, -1.5, sp), target.z);
  };

  const renderReflection = () => {
    // cámara espejo respecto al plano y = 0
    mirrorCam.position.set(camera.position.x, -camera.position.y, camera.position.z);
    const lookDir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const look = camera.position.clone().add(lookDir);
    mirrorCam.up.set(0, -1, 0);
    mirrorCam.lookAt(look.x, -look.y, look.z);
    mirrorCam.far = camera.far;
    mirrorCam.updateMatrixWorld();
    mirrorCam.projectionMatrix.copy(camera.projectionMatrix);
    textureMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    textureMatrix.multiply(mirrorCam.projectionMatrix).multiply(mirrorCam.matrixWorldInverse);

    water.visible = false;
    sky.visible = false;
    confetti.visible = false;
    renderer.clippingPlanes = clipPlane;
    renderer.setRenderTarget(reflRT);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, mirrorCam);
    renderer.setRenderTarget(null);
    renderer.clippingPlanes = [];
    water.visible = true;
    sky.visible = true;
    confetti.visible = true;
  };

  /* ───── bucle ───── */
  const clock = new THREE.Clock();
  let running = true;
  let visible = true;
  let first = true;
  let raf = 0;
  const frameTimes = [];
  const c = new THREE.Color();

  const tick = () => {
    raf = 0;
    if (!running || !visible) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    const dusk = lerp(0.55, 1.0, sp);
    setDusk(dusk);
    updateEnv(dusk);
    hemi.color.copy(U.uMid.value).lerp(col('#ffffff'), 0.35);
    hemi.intensity = lerp(1.1, 0.75, sp);
    sun.intensity = lerp(2.0, 0.9, sp);

    placeCamera();
    boat.position.y = Math.sin(t * 0.9) * 0.1 - 0.05;
    boat.rotation.x = Math.sin(t * 0.7) * 0.012;
    boat.rotation.z = Math.sin(t * 0.55 + 1.0) * 0.02;

    // guirnaldas: encendido en ola y parpadeo suave
    const lightsOn = lerp(0.75, 1.0, sp);
    for (let i = 0; i < bulbInfo.length; i++) {
      const b = bulbInfo[i];
      const on = smooth(b.delay, b.delay + 0.35, t);
      const tw = 0.78 + 0.22 * Math.sin(t * b.speed + b.phase);
      c.copy(b.base).multiplyScalar(on * tw * lightsOn * 2.6);
      bulbMesh.setColorAt(i, c);
    }
    bulbMesh.instanceColor.needsUpdate = true;
    const allOn = smooth(0.4, 2.2, t) * lightsOn;
    lanternMats.forEach((m, i) => {
      m.emissiveIntensity = allOn * (1.4 + 0.3 * Math.sin(t * 2 + i));
    });
    deckLights.forEach((l) => { l.intensity = allOn * 10; });
    waterU.uLights.value = allOn;
    waterU.uTime.value = t;

    // confeti
    for (let i = 0; i < CONF; i++) {
      const d = confData[i];
      d.y -= d.vy * dt;
      if (d.y < 0.2) d.y = 16 + Math.random() * 3;
      tmp.position.set(d.x + Math.sin(t * 0.8 + d.sway) * 0.6, d.y, d.z + Math.cos(t * 0.7 + d.sway) * 0.4);
      tmp.rotation.set(d.rx + t * d.spin, d.ry + t * d.spin * 0.7, 0);
      tmp.updateMatrix();
      confetti.setMatrixAt(i, tmp.matrix);
    }
    confetti.position.copy(boat.position);
    confetti.instanceMatrix.needsUpdate = true;

    renderReflection();
    composer.render(dt);

    if (first) {
      first = false;
      requestAnimationFrame(() => onReady && onReady());
    }

    // Ajuste de rendimiento: si va lento, baja la resolución
    frameTimes.push(dt);
    if (frameTimes.length === 90) {
      const avg = frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length;
      if (avg > 0.034 && dpr > 1) { dpr = 1; renderer.setPixelRatio(dpr); resize(); }
      frameTimes.length = 0;
    }
    raf = requestAnimationFrame(tick);
  };

  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !raf) { clock.getDelta(); raf = requestAnimationFrame(tick); }
  });
  io.observe(canvas);
  document.addEventListener('visibilitychange', () => {
    running = !document.hidden;
    if (running && !raf) { clock.getDelta(); raf = requestAnimationFrame(tick); }
  });

  setDusk(0.55);
  updateEnv(0.55);
  raf = requestAnimationFrame(tick);

  return {
    setProgress: (p) => { progress = clamp01(p); },
    dispose: () => {
      running = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      renderer.dispose();
    },
  };
}
