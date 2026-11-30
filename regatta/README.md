# Regatta · Tu evento en el mar en una sola reserva

Web de **Regatta**, una startup creada dentro del **Startup Programme de Junior Achievement España**.

Regatta conecta a personas que tienen un barco (particulares, empresas de chárter y propietarios que lo tienen en venta) con grupos que quieren celebrar algo en el mar: cumpleaños, despedidas, pedidas de mano, aniversarios, eventos de empresa y fiestas privadas. Todas las salidas van con patrón profesional.

## Qué incluye la web

- **Hero 3D**: catamarán con guirnaldas de luces modelado en Blender y mostrado con Three.js. Al hacer scroll, el cielo anochece, la cámara gira alrededor del barco y las luces brillan más. En móvil, en equipos lentos o con «reducir movimiento» se muestra una imagen renderizada.
- **Calculadora de evento**: tipo de evento, número de personas, horas, barco (solo los que tienen aforo para el grupo) y extras. Calcula el total, el precio por persona y el pago dividido, y prepara la reserva o el mensaje de WhatsApp.
- Cómo funciona, tipos de evento, barcos de ejemplo con precios orientativos, extras, sección para propietarios (con estimador de ingresos y «Alquílalo mientras lo vendes»), empresas, seguridad y normativa, preguntas frecuentes, formulario de reserva/contacto y footer.
- El formulario **no envía datos**: muestra una confirmación en pantalla (aún no hay backend).

## Tecnologías

- HTML semántico, CSS con variables (sistema de diseño «Riviera al atardecer») y JavaScript sin framework.
- [GSAP](https://gsap.com/) + ScrollTrigger para las animaciones y [Lenis](https://lenis.darkroom.engineering/) para el scroll suave.
- [Three.js](https://threejs.org/) para la escena 3D (agua con reflejo plano, cielo procedural, bloom), compilada con esbuild.
- [Blender](https://www.blender.org/) 5.3 en modo headless (`bpy`) para modelar los barcos y renderizar las imágenes con Cycles.
- glTF-Transform para optimizar el modelo (`.glb` con compresión Draco, unos 20 KB).
- sharp para generar las imágenes AVIF y WebP.
- Fuentes Fraunces e Inter servidas desde el propio sitio (Fontsource, licencia SIL OFL).

## Estructura

```
index.html            Página principal
legal.html            Aviso legal, privacidad y cookies
css/styles.css        Sistema de diseño y estilos (mobile-first)
js/main.js            Datos, calculadora, formulario, animaciones y carga del 3D
js/hero3d.js          Escena 3D compilada (no editar: se genera desde src/)
js/vendor/            GSAP, ScrollTrigger, Lenis y decodificador Draco
src/hero3d.js         Código fuente de la escena 3D
assets/img/           Renders de los barcos, hero, iconos e imagen para redes
assets/models/        Catamarán .glb y posiciones de las luces
assets/fonts/         Fuentes variables
blender/              Script de Blender que genera barcos, escenas y modelo
scripts/              Scripts de copia de librerías y de imágenes
```

## Editar contenidos

- **Barcos, extras, eventos y precios**: al principio de `js/main.js` (`BOATS`, `EXTRAS`, `EVENTS`). Los precios son orientativos, con IVA y patrón incluidos.
- **Número de WhatsApp**: `CONFIG.whatsapp` en `js/main.js` (con prefijo de país y sin espacios, por ejemplo `34600111222`). Mientras esté vacío, los botones abren WhatsApp con el mensaje escrito para que elijas el contacto.
- **Redes sociales**: enlaces del footer en `index.html`. Ahora apuntan a la portada de cada red; cámbialos por los perfiles reales cuando existan.

## Desarrollo

```bash
npm install
npm run vendor   # copia librerías y fuentes desde node_modules
npm run build    # compila src/hero3d.js → js/hero3d.js
```

Para regenerar el 3D y las imágenes (necesita Blender o `pip install bpy`):

```bash
python blender/regatta_scene.py glb assets/models/catamaran-raw.glb assets/models/catamaran-lights.json
npm run model
python blender/regatta_scene.py card catamaran renders/catamaran.png 1200 900 96
python blender/regatta_scene.py hero dusk renders/hero-land.png 2400 1350 128 land
node scripts/images.mjs renders
```

Para verla en local basta con un servidor estático, por ejemplo `npx serve .`.

## Créditos

- **Imágenes y modelo 3D**: creados por el equipo con Blender (renders propios). La web no usa fotografías de stock.
- **Fuentes**: Fraunces (Undercase Type) e Inter (Rasmus Andersson), licencia SIL Open Font License, vía Fontsource.
- **Librerías**: Three.js (MIT), GSAP (licencia estándar de GreenSock, gratuita), Lenis (MIT), Draco (Apache 2.0).
- **Iconos**: dibujados a mano en SVG para este proyecto.

Regatta es un proyecto del Startup Programme de Junior Achievement España. Precios, barcos y servicios son orientativos.
