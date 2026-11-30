// Convierte los renders de Blender (PNG) a AVIF y WebP en varios tamaños,
// y genera favicon, apple-touch-icon e imagen Open Graph.
// Uso: node scripts/images.mjs <carpeta-de-renders>
import sharp from 'sharp';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const src = process.argv[2];
if (!src) { console.error('Falta la carpeta de renders'); process.exit(1); }
const out = 'assets/img';
mkdirSync(`${out}/boats`, { recursive: true });
mkdirSync(`${out}/hero`, { recursive: true });

const variants = async (file, dest, widths, { avifQ = 52, webpQ = 78 } = {}) => {
  for (const w of widths) {
    const base = sharp(join(src, file)).resize({ width: w, withoutEnlargement: true });
    await base.clone().avif({ quality: avifQ, effort: 6 }).toFile(`${dest}-${w}.avif`);
    await base.clone().webp({ quality: webpQ, effort: 6 }).toFile(`${dest}-${w}.webp`);
  }
};

for (const b of ['lancha', 'velero', 'llaut', 'catamaran', 'maxicat', 'yate']) {
  await variants(`${b}.png`, `${out}/boats/${b}`, [800, 1200]);
}
await variants('hero-port.png', `${out}/hero/hero-port`, [720, 1080]);
await variants('hero-land.png', `${out}/hero/hero-land`, [1600, 2400]);

// Open Graph con titular
const og = Buffer.from(`
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
  <defs><linearGradient id="s" x1="0" x2="1"><stop offset="0" stop-color="#0C1630" stop-opacity=".78"/><stop offset=".6" stop-color="#0C1630" stop-opacity="0"/></linearGradient></defs>
  <rect width="1200" height="630" fill="url(#s)"/>
  <text x="64" y="120" font-family="Georgia, serif" font-style="italic" font-size="44" fill="#FFD98A">Regatta</text>
  <text x="64" y="300" font-family="Georgia, serif" font-size="76" fill="#FBF6EE">Tu evento en el mar</text>
  <text x="64" y="388" font-family="Georgia, serif" font-size="76" fill="#FBF6EE">en una sola reserva</text>
  <text x="64" y="470" font-family="Helvetica, Arial, sans-serif" font-size="28" fill="#E7E2EC">Barco · patrón · extras · pago dividido</text>
</svg>`);
await sharp(join(src, 'og.png')).composite([{ input: og }]).jpeg({ quality: 82, mozjpeg: true }).toFile(`${out}/og-regatta.jpg`);

// Iconos
const fav = readFileSync(`${out}/favicon.svg`);
await sharp(fav, { density: 384 }).resize(32, 32).png().toFile(`${out}/favicon-32.png`);
await sharp(fav, { density: 384 }).resize(180, 180).png().toFile(`${out}/apple-touch-icon.png`);
await sharp(fav, { density: 384 }).resize(512, 512).png().toFile(`${out}/icon-512.png`);
console.log('imágenes ok');
