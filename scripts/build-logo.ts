/**
 * Draws every logo and icon file from constants/mark.ts.
 *
 *   npx tsx scripts/build-logo.ts
 *
 * Writes the drawings to design/logo/mark.html, then has Chrome paint each one
 * at its exact size. Set CHROME if it is not in the usual place on a Mac.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { MARK, MARK_CORE, MARK_RINGS } from '../constants/mark';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const TILE = 1024;

/** The mark centred on a 1024 tile, in white, with rings this big. */
const drawing = (id: string, { radius, plain = false, tile = false }: { radius: number; plain?: boolean; tile?: boolean }) => {
  const scale = radius / MARK.radius;
  const shift = TILE / 2 - 50 * scale;
  // The middle's colour runs across the whole tile, so it is laid out from there.
  const [from, to] = [-shift / scale, (TILE - shift) / scale].map((value) => value.toFixed(3));
  return `<svg id="${id}" width="${TILE}" height="${TILE}" viewBox="0 0 ${TILE} ${TILE}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="${id}-tile" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1b2136"/><stop offset="100%" stop-color="#0b0f1a"/></linearGradient>
    <linearGradient id="${id}-hot" gradientUnits="userSpaceOnUse" x1="${from}" y1="${from}" x2="${to}" y2="${to}"><stop offset="0%" stop-color="#a5b4fc"/><stop offset="100%" stop-color="#4f46e5"/></linearGradient>
  </defs>${tile ? `\n  <rect width="${TILE}" height="${TILE}" rx="230" fill="url(#${id}-tile)"/>` : ''}
  <g transform="translate(${shift.toFixed(3)} ${shift.toFixed(3)}) scale(${scale.toFixed(4)})">
    <path fill="${plain ? '#ffffff' : `url(#${id}-hot)`}" d="${MARK_CORE}"/>
${MARK_RINGS.map((path) => `    <path fill="#ffffff" fill-rule="evenodd" d="${path}"/>`).join('\n')}
  </g>
</svg>`;
};

const DRAWINGS = {
  'app-icon': drawing('app-icon', { radius: 205, tile: true }),
  // Android trims its icons to a circle or a square, so these leave more room.
  'android-fg': drawing('android-fg', { radius: 127.1 }),
  'android-mono': drawing('android-mono', { radius: 127.1, plain: true }),
  // White, because the splash screen is dark in both modes.
  splash: drawing('splash', { radius: 180.4 }),
  'mark-light': drawing('mark-light', { radius: 180.4, plain: true }),
};

const FILES: [file: string, drawing: keyof typeof DRAWINGS, size: number][] = [
  ['design/logo/app-icon.png', 'app-icon', 1024],
  ['assets/logo.png', 'app-icon', 1024],
  ['assets/images/icon.png', 'app-icon', 1024],
  ['assets/images/favicon.png', 'app-icon', 64],
  ['public/favicon.png', 'app-icon', 64],
  ['public/icons/apple-touch-icon.png', 'app-icon', 180],
  ['public/icons/icon-192.png', 'app-icon', 192],
  ['public/icons/icon-512.png', 'app-icon', 512],
  ['assets/images/android-icon-foreground.png', 'android-fg', 1024],
  ['assets/images/android-icon-monochrome.png', 'android-mono', 1024],
  ['assets/images/splash-icon.png', 'splash', 1024],
  ['assets/images/logo-mark-light.png', 'mark-light', 1024],
];

const page = (body: string) =>
  `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;background:#8b90a0}svg{display:block}</style></head><body>${body}</body></html>\n`;
writeFileSync('design/logo/mark.html', page(Object.values(DRAWINGS).join('\n')));

const work = mkdtempSync(join(tmpdir(), 'logo-'));
try {
  const painter = join(work, 'paint.html');
  writeFileSync(
    painter,
    page(`<pre id="out"></pre><script>
const drawings = ${JSON.stringify(DRAWINGS)}, files = ${JSON.stringify(FILES)};
Promise.all(files.map(async ([, name, size]) => {
  const image = new Image(size, size);
  image.src = 'data:image/svg+xml,' + encodeURIComponent(drawings[name]);
  await image.decode();
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
  canvas.getContext('2d').drawImage(image, 0, 0, size, size);
  return canvas.toDataURL('image/png').split(',')[1];
})).then((all) => { document.getElementById('out').textContent = all.join(' '); });
</script>`)
  );
  const dom = execFileSync(
    CHROME,
    ['--headless=new', '--disable-gpu', '--no-first-run', `--user-data-dir=${join(work, 'profile')}`, '--virtual-time-budget=10000', '--dump-dom', pathToFileURL(painter).href],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] }
  );
  const painted = dom.match(/<pre id="out">([^<]+)<\/pre>/)?.[1].split(' ') ?? [];
  if (painted.length !== FILES.length) throw new Error(`Chrome painted ${painted.length} of ${FILES.length} files`);
  FILES.forEach(([file], index) => writeFileSync(file, Buffer.from(painted[index], 'base64')));
  console.log(`Wrote design/logo/mark.html and ${FILES.length} images`);
} finally {
  rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
