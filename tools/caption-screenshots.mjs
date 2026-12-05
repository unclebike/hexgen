// caption-screenshots.mjs — Frame the raw App Store screenshots with captions
//
//   node tools/caption-screenshots.mjs
//
// Reads ios/AppStore/screenshots/en-GB/*.png (raw simulator captures) and writes
// captioned shots at the same pixel size to ios/AppStore/screenshots-captioned/
// en-GB and en-US. Each shot takes its
// skin's colours and display font from skins.json; en-US gets US spelling. Needs Google Chrome; renders
// headless. Re-run it after retaking the raw shots.

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { execFile, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const repo = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const raw = path.join(repo, 'ios/AppStore/screenshots/en-GB');
const outDir = path.join(repo, 'ios/AppStore/screenshots-captioned');
const skins = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(repo, 'skins.json'), 'utf8')).skins.map(s => [s.id, s]));

// In store order: the first three carry most of the page's weight
const SHOTS = [
  { file: 'iphone-01-play-base.png', skin: 'base', caption: 'turn six. make one.', sub: 'grab a point. turn the six round it.' },
  { file: 'iphone-04-play-riso.png', skin: 'riso', caption: 'six skins to unlock.', sub: 'each with its own palette, type and sound.' },
  { file: 'iphone-02-gameover.png', skin: 'crt', caption: 'spectrum. endless. sprint.', sub: 'three modes, a leaderboard each.' },
  { file: 'iphone-06-play-flash.png', skin: 'flash', caption: 'plays with a controller.', sub: 'or your keyboard, or touch.' },
  { file: 'iphone-07-play-mono.png', skin: 'mono', caption: 'no ads. no tracking.', sub: 'no purchases. works offline.' },
  { file: 'iphone-08-play-acid.png', skin: 'acid', caption: 'faster with every colour.', sub: 'up to eight colours. how far can you get?' },
  { file: 'ipad-01-play-base.png', skin: 'base', caption: 'turn six. make one.', sub: 'grab a point. turn the six round it.' },
];

const size = file => {
  const out = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', file], { encoding: 'utf8' });
  return { w: +/pixelWidth: (\d+)/.exec(out)[1], h: +/pixelHeight: (\d+)/.exec(out)[1] };
};

function html({ file, skin: id, caption, sub }, { w, h }) {
  const skin = skins[id];
  const font = skin.fonts.display;
  const ext = font.startsWith('Dialhex') ? 'woff2' : 'ttf';
  const top = Math.round(h * 0.2);
  const pad = Math.round(w * 0.07);
  const shotH = h - top;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: Cap; src: url(/fonts/${font}.${ext}); }
html, body { margin: 0; width: ${w}px; height: ${h}px; overflow: hidden; background: ${skin.background}; color: ${skin.ink}; }
.cap { height: ${top}px; display: flex; flex-direction: column; justify-content: center; padding: 0 ${pad}px; box-sizing: border-box; }
h1 { font: ${Math.round(w * 0.064)}px/1.05 Cap, sans-serif; margin: 0; }
p { font: 500 ${Math.round(w * 0.033)}px/1.3 -apple-system, system-ui, sans-serif; margin: ${Math.round(w * 0.02)}px 0 0; opacity: 0.7; }
img { display: block; margin: 0 auto; height: ${Math.round(shotH * 0.98)}px; border-radius: ${Math.round(w * 0.06)}px ${Math.round(w * 0.06)}px 0 0;
  box-shadow: 0 0 0 ${Math.max(4, Math.round(w * 0.006))}px color-mix(in srgb, ${skin.ink} 25%, transparent); }
</style></head><body><div class="cap"><h1>${caption}</h1><p>${sub}</p></div>
<img src="/raw/${file}" style="margin-top:${Math.round(shotH * 0.02)}px"></body></html>`;
}

// A throwaway server so Chrome can load the fonts and the raw shot
const pages = new Map();
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url);
  if (pages.has(url)) return res.end(pages.get(url));
  const file = url.startsWith('/raw/') ? path.join(raw, url.slice(5)) : path.join(repo, url);
  if (!file.startsWith(repo) || !fs.existsSync(file)) { res.statusCode = 404; return res.end(); }
  fs.createReadStream(file).pipe(res);
});
await new Promise(resolve => server.listen(0, resolve));
const port = server.address().port;

/**
 * Screenshot a page with headless Chrome. Chrome sometimes crashes while shutting
 * down after writing the file, so a written file counts; otherwise try again.
 */
async function capture(url, { w, h }, file, tries = 3) {
  for (let attempt = 1; ; attempt++) {
    fs.rmSync(file, { force: true });
    // Async, so the server on this event loop can answer Chrome
    const error = await new Promise(resolve => execFile(CHROME, [
      '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
      `--user-data-dir=${path.join(tmp, 'profile')}`,
      `--window-size=${w},${h}`, '--virtual-time-budget=4000', `--screenshot=${file}`, url,
    ], resolve));
    if (fs.existsSync(file) && fs.statSync(file).size > 0) return;
    if (attempt >= tries) throw error ?? new Error(`no screenshot of ${url}`);
  }
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'captions-'));
for (const locale of ['en-GB', 'en-US']) fs.mkdirSync(path.join(outDir, locale), { recursive: true });
const american = text => text.replace(/colour/g, 'color').replace(/ round it/g, ' around it');
let n = 0;
for (const [i, shot] of SHOTS.entries()) for (const locale of ['en-GB', 'en-US']) {
  const dims = size(path.join(raw, shot.file));
  const text = locale === 'en-US' ? { ...shot, caption: american(shot.caption), sub: american(shot.sub) } : shot;
  const name = `/page-${n++}.html`;
  pages.set(name, html(text, dims));
  const index = String(i + 1).padStart(2, '0');
  const device = shot.file.startsWith('ipad') ? 'ipad' : 'iphone';
  const target = path.join(outDir, locale, `${device}-${index}-${shot.skin}.png`);
  const shotFile = path.join(tmp, 'shot.png');
  await capture(`http://localhost:${port}${name}`, dims, shotFile);
  fs.copyFileSync(shotFile, target);
  console.log(`${path.relative(repo, target)}  ${dims.w}×${dims.h}`);
}
server.close();
fs.rmSync(tmp, { recursive: true, force: true });
