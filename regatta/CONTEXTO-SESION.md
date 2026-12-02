# Contexto de Regatta para una nueva sesión

Pega este archivo (o su enlace) al empezar otra sesión con Claude para continuar donde lo dejamos.

## La empresa

- **Regatta**: startup del Startup Programme de Junior Achievement España.
- Conecta a dueños de barcos (particulares, empresas de chárter y propietarios que lo tienen en venta) con grupos que quieren celebrar en el mar: cumpleaños, despedidas, pedidas de mano, aniversarios, eventos de empresa y fiestas privadas.
- Todas las salidas van con patrón profesional.
- Lema: «Tu evento en el mar en una sola reserva».
- Reglas de contenido: nada de testimonios, valoraciones, logos de clientes ni premios inventados; sin marcas reales. Los precios se presentan como orientativos.
- Ciudad o costa de lanzamiento: aún sin decidir.

## La web

- **Dirección pública**: https://garciabauset08-spec.github.io/regatta/
- **Repositorio de la web**: `garciabauset08-spec/regatta` (público), rama `main`. Cada cambio subido a `main` se publica solo mediante GitHub Actions (workflow «Publicar en GitHub Pages»; en Settings → Pages, Source = GitHub Actions).
- **Copia de trabajo**: `garciabauset08-spec/proyectos`, carpeta `regatta/`, rama `claude/determined-edison-lzc3od`.
- **No tocar** el repositorio antiguo `regatta-yachts` sin preguntar.
- Estilo visual «Riviera al atardecer»: arena, azul noche, coral, dorado y tonos de anochecer. Tipografías Fraunces e Inter.
- Tecnología:
  - HTML, CSS y JS sin framework.
  - GSAP + ScrollTrigger y Lenis para animaciones y scroll.
  - Three.js para el catamarán 3D del inicio, con imagen fija en móvil o si se pide reducir movimiento.
  - Blender (bpy) para modelos y renders.
- Secciones: inicio 3D, cómo funciona, tipos de evento, barcos con precios orientativos, extras, calculadora (elemento estrella), propietarios, empresas, seguridad, preguntas frecuentes, formulario (sin backend, solo confirmación en pantalla) más WhatsApp, y footer con la mención a Junior Achievement.
- **Precios orientativos** (desde, con IVA y patrón): lancha 390 € (2 h), llaüt 555 €, velero 690 €, catamarán 1.050 €, yate 1.900 € (4 h), maxicatamarán 2.880 €. Comisión de servicio del 5 % y 10 % de descuento en el barco desde 6 h.
- Datos editables al principio de `js/main.js` (`BOATS`, `EXTRAS`, `EVENTS`, `CONFIG`).

## Pendiente

- Número de WhatsApp: `CONFIG.whatsapp` en `js/main.js` está vacío; poner prefijo y número sin espacios, por ejemplo `34600111222`.
- Enlaces reales de Instagram, TikTok y LinkedIn en el footer de `index.html`; ahora apuntan a la portada de cada red.
- Sustituir los renders por fotos reales de salidas cuando las haya.
- Si se añade backend al formulario, conectar el envío real.

## Google Business Profile

- Imágenes preparadas en `regatta/google-business/` (repositorio `proyectos`):
  - Logo `01-logo-regatta.png` (1080×1080).
  - Portada `02-portada-catamaran-luces.jpg` (1920×1080).
  - 10 fotos: catamarán al atardecer, de fiesta y de noche, más un barco de cada tipo.
- Son renders hechos con Blender, no fotos reales. Google puede preferir fotos reales del negocio.

## Textos de la empresa

**Corta**: Celebra en el mar sin complicaciones: barco, patrón y extras en una sola reserva. 🌊 Cumpleaños, despedidas, pedidas y eventos de empresa.

**Media**: Regatta es la plataforma que conecta a propietarios de barcos con grupos que quieren celebrar algo especial en el mar. Cumpleaños, despedidas, pedidas de mano, aniversarios, eventos de empresa o fiestas privadas: eliges el plan, el barco y los extras, y nosotros nos encargamos del resto. Todas las salidas van con patrón profesional. Tu evento en el mar en una sola reserva.

**Larga**:

Regatta nace con una idea sencilla: celebrar en el mar no debería ser complicado. Hoy, organizar un evento en un barco obliga a buscar embarcación, patrón, catering, decoración y música por separado, comparar precios sin referencias claras y coordinarlo todo a la vez.

En Regatta lo reunimos en un solo lugar. El grupo elige el tipo de celebración, el número de personas y las horas. Ve los barcos disponibles para su aforo, añade los extras que quiera y conoce el precio total y lo que paga cada persona antes de reservar. Todas las salidas van con patrón profesional, para que la única preocupación sea disfrutar.

Al otro lado están los propietarios: particulares, empresas de chárter y personas que tienen su barco en venta. Regatta les ayuda a sacar rentabilidad a una embarcación que pasa gran parte del año amarrada, con reservas de grupos ya organizados y sin tener que gestionar la parte comercial.

Regatta es un proyecto creado dentro del Startup Programme de Junior Achievement España.

## Cómo prefiere trabajar el usuario

- En español.
- Que Claude lo haga directamente, sin teoría ni listas de recomendaciones.
- Que solo pregunte cuando necesite algo del usuario.
- Que le envíe los archivos ya listos para descargar.
