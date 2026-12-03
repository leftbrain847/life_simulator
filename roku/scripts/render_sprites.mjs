#!/usr/bin/env node
// Pre-render every Roku sprite with our real three.js furniture (src/render/furniture.js + src/content/catalog.js)
// in headless Chromium, through one isometric camera (true 2:1). Writes trimmed raw PNGs and anchors to
// roku/art_raw/ (not committed); then run scripts/pack_atlas.py to pack, palette-compress and emit
// source/sprites_gen.brs.
//   node scripts/render_sprites.mjs [--only items|people|floors|walls|props|ui] [--item sofa_3]
// Pattern adapted from kart_roku scripts/video/render.mjs (source commit 235f725).
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROKU = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = resolve(ROKU, '..');
const OUT = join(ROKU, 'art_raw');
const content = JSON.parse(readFileSync(join(ROKU, 'scripts/sprites/content.json'), 'utf8'));
const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : null; };
const only = opt('only'), onlyItem = opt('item');

function loadPlaywright() {
  const req = createRequire(import.meta.url);
  try { return req('playwright'); } catch { /* fall through to the global install */ }
  const g = execSync('npm root -g', { encoding: 'utf8' }).trim();
  return createRequire(join(g, 'noop.js'))('playwright');
}

const { createServer } = await import(join(REPO, 'node_modules/vite/dist/node/index.js'));
const server = await createServer({ root: REPO, configFile: false, logLevel: 'error', server: { port: 5176, strictPort: false, host: '127.0.0.1' } });
await server.listen();
const port = server.config.server.port;
const { chromium } = loadPlaywright();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 800, height: 1200 } });
page.on('pageerror', (e) => console.log('pageerror:', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text()); });
await page.goto(`http://127.0.0.1:${port}/roku/scripts/sprites/index.html`);
await page.waitForFunction(() => window.READY, null, { timeout: 120000 });
await page.evaluate((c) => window.API.setup(c), content);

const metaPath = join(OUT, 'meta.json');
let meta = {};
try { meta = JSON.parse(readFileSync(metaPath, 'utf8')); } catch { meta = {}; }
if (!only && !onlyItem) { rmSync(OUT, { recursive: true, force: true }); meta = {}; }

function save(group, name, shot, extra = {}) {
  if (!shot) return;
  const dir = join(OUT, group);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${name}.png`), Buffer.from(shot.png.slice(shot.png.indexOf(',') + 1), 'base64'));
  meta[name] = { group, w: shot.w, h: shot.h, ax: shot.ax, ay: shot.ay, ...extra };
}
const want = (k) => !only || only === k;
let n = 0;
const t0 = Date.now();

if (want('items')) {
  const ids = onlyItem ? [onlyItem] : [...content.items, ...Object.keys(content.composites)];
  for (const id of ids) {
    const variants = [null, ...(content.states[id] || [])];
    for (const st of variants) {
      const chunks = await page.evaluate(([i, s]) => window.API.item(i, s), [id, st]);
      for (const c of chunks) { save('items', c.name, c); n++; }
    }
    console.log(`item ${id} (${Date.now() - t0} ms)`);
  }
  if (!onlyItem) for (const id of content.rugs) {
    const chunks = await page.evaluate(([i]) => window.API.item(i, null), [id]);
    for (const c of chunks) { save('world', c.name, c); n++; }
  }
}
if (want('floors')) {
  for (const f of content.floors) for (let r = 0; r < 4; r++) { save('world', `floor_${f}_r${r}`, await page.evaluate(([k, rr]) => window.API.floor(k, rr), [f, r])); n++; }
  console.log('floors done');
}
if (want('walls')) {
  for (const kind of ['wall', 'door', 'window']) for (const full of [true, false]) for (const face of Object.keys(content.walls.faces)) for (const axis of ['a', 'b']) {
    if (!full && kind === 'window') continue; // a window stub is a wall stub
    save('world', `wall_${kind}_${full ? 'full' : 'stub'}_${face}_${axis}`, await page.evaluate((a) => window.API.wall(...a), [kind, full, face, axis])); n++;
  }
  console.log('walls done');
}
if (want('props')) {
  for (const p of content.props) for (let r = 0; r < 4; r++) { save('items', `prop_${p}_r${r}`, await page.evaluate(([k, rr]) => window.API.prop(k, rr), [p, r])); n++; if (p !== 'car' && p !== 'mailbox') break; }
  console.log('props done');
}
if (want('ui')) {
  for (const u of ['cursor', 'cursor_ok', 'cursor_bad', 'cursor_grid', 'ring', 'blob', 'privacy', 'bubble', 'heart', 'spark', 'panel', 'pointer']) { save('world', `ui_${u}`, await page.evaluate((k) => window.API.ui(k), u)); n++; }
}
if (want('people')) {
  for (const spec of content.neighbors) {
    for (const p of content.poses) for (let r = 0; r < 4; r++) { save(`people_${spec.id}`, `nb_${spec.id}_${p}_r${r}`, await page.evaluate((a) => window.API.person(...a), [spec, p, r])); n++; }
    console.log(`neighbor ${spec.id} (${Date.now() - t0} ms)`);
  }
}
mkdirSync(OUT, { recursive: true });
writeFileSync(metaPath, JSON.stringify(meta, null, 1));
console.log(`rendered ${n} sprites in ${((Date.now() - t0) / 1000).toFixed(1)} s -> ${OUT}`);
await browser.close();
await server.close();
