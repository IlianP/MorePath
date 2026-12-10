// Erzeugt die PNG-Icons aus public/icon.svg (mit dem global installierten Playwright).
// Aufruf: node scripts/make-icons.mjs
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const load = () => {
  try {
    return require('playwright');
  } catch {
    const { execSync } = require('node:child_process');
    return require(join(execSync('npm root -g').toString().trim(), 'playwright'));
  }
};
const { chromium } = load();

const pub = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const svg = readFileSync(join(pub, 'icon.svg'), 'utf8');
// Vollflächige Variante: Android und iOS schneiden die Ecken selbst zu.
const square = svg.replace(/(<rect width="512" height="512") rx="\d+"/, '$1');
// Maskierbare Icons brauchen das Motiv in der sicheren Mitte (80 % des Durchmessers).
const safe = square.replace('<g id="motif">', '<g id="motif" transform="translate(256 256) scale(.8) translate(-256 -256)">');

const targets = [
  { file: 'icon-192.png', size: 192, src: svg, transparent: true },
  { file: 'icon-512.png', size: 512, src: svg, transparent: true },
  { file: 'icon-maskable-512.png', size: 512, src: safe, transparent: false },
  { file: 'apple-touch-icon.png', size: 180, src: square, transparent: false },
];

const browser = await chromium.launch();
try {
  for (const t of targets) {
    const page = await browser.newPage({ viewport: { width: t.size, height: t.size }, deviceScaleFactor: 1 });
    await page.setContent(
      `<style>html,body{margin:0;background:${t.transparent ? 'transparent' : '#2a1017'}}svg{display:block;width:${t.size}px;height:${t.size}px}</style>${t.src}`,
    );
    await page.screenshot({ path: join(pub, t.file), omitBackground: t.transparent });
    await page.close();
    console.log('geschrieben:', t.file);
  }
} finally {
  await browser.close();
}
