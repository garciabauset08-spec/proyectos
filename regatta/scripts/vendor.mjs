// Copia las librerías y fuentes de node_modules a la web (sin CDN de terceros).
import { cpSync, mkdirSync } from 'node:fs';
const nm = 'node_modules/';
const copy = (from, to) => { mkdirSync(to.split('/').slice(0, -1).join('/'), { recursive: true }); cpSync(nm + from, to); };
copy('gsap/dist/gsap.min.js', 'js/vendor/gsap.min.js');
copy('gsap/dist/ScrollTrigger.min.js', 'js/vendor/ScrollTrigger.min.js');
copy('lenis/dist/lenis.min.js', 'js/vendor/lenis.min.js');
for (const f of ['draco_decoder.wasm', 'draco_wasm_wrapper.js'])
  copy('three/examples/jsm/libs/draco/gltf/' + f, 'js/vendor/draco/' + f);
copy('@fontsource-variable/fraunces/files/fraunces-latin-opsz-normal.woff2', 'assets/fonts/fraunces-latin-opsz-normal.woff2');
copy('@fontsource-variable/fraunces/files/fraunces-latin-opsz-italic.woff2', 'assets/fonts/fraunces-latin-opsz-italic.woff2');
copy('@fontsource-variable/inter/files/inter-latin-wght-normal.woff2', 'assets/fonts/inter-latin-wght-normal.woff2');
console.log('vendor ok');
