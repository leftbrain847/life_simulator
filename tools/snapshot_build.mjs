// npm run snapshot:build [-- --out <dir>]: the real game as ONE self-contained page, dist-snapshot/index.html, for the
// sprint day snapshot (node scripts/snapshot.mjs dist-snapshot/index.html freezes it; this script never does).
// The JS and CSS are inlined, and the few assets the game needs ride along as base64 (gzip for models and data) that
// src/snapshot_boot.js unpacks into blob: URLs, so the page runs from file:// with no network and passes the sprint
// site check (no third-party script, stylesheet or font). Only some people ship (SNAPSHOT.persons, phone copies) to
// keep the file small; the creator then offers only their hair, shoes and outfits.
import { build } from 'vite';
import { gzipSync } from 'node:zlib';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export const SNAPSHOT = {
  out: 'dist-snapshot',
  /** Packed people to embed (phone copies). Every default look must borrow only from these (limitPersons checks). */
  persons: ['clara', 'hattie', 'walter', 'jake', 'amos', 'henry', 'mae', 'silas'],
  /** Photo texture folders to embed (their s/ phone maps stand in for the full-size ones). */
  textures: ['red_brick_03'],
  /** The page's size cap in bytes. */
  maxBytes: 12_000_000,
  /** Gzipped before base64 (models and data; images are compressed already). */
  gzip: new Set(['.bin', '.gltf', '.json']),
  types: { '.gltf': 'model/gltf+json', '.json': 'application/json', '.bin': 'application/octet-stream', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png' },
};

// ------------------------------------------------------------------ the asset manifest
/** Which files under assets/ ship, and the requests they stand in for. -> { files: [key], alias: { key: key } } */
export function assetPlan(assetsDir, cfg = SNAPSHOT) {
  const files = [], alias = {};
  const ls = (rel) => readdirSync(join(assetsDir, rel)).filter((f) => statSync(join(assetsDir, rel, f)).isFile()).sort();
  const morphs = JSON.parse(readFileSync(join(assetsDir, 'people/morphs.gltf'), 'utf8'));
  files.push('people/morphs.gltf', ...morphs.buffers.map((b) => `people/${b.uri}`));
  for (const p of cfg.persons) {
    const dir = `people/${p}`, phone = JSON.parse(readFileSync(join(assetsDir, dir, `${p}.s.gltf`), 'utf8'));
    files.push(`people/${p}.json`, `${dir}/${p}.map.bin`, `${dir}/${p}.s.gltf`);
    for (const b of phone.buffers) files.push(`${dir}/${b.uri}`);
    for (const f of ls(`${dir}/s`)) { files.push(`${dir}/s/${f}`); alias[`${dir}/${f}`] = `${dir}/s/${f}`; }
    alias[`${dir}/${p}.gltf`] = `${dir}/${p}.s.gltf`;
  }
  for (const t of cfg.textures) for (const f of ls(`tex/${t}/s`)) { files.push(`tex/${t}/s/${f}`); alias[`tex/${t}/${f}`] = `tex/${t}/s/${f}`; }
  return { files: [...new Set(files)], alias };
}

/** The manifest snapshot_assets.js reads: every planned file as base64 (gzipped where it pays). */
export function assetManifest(assetsDir, cfg = SNAPSHOT) {
  const plan = assetPlan(assetsDir, cfg), files = {};
  for (const k of plan.files) {
    const ext = extname(k), raw = readFileSync(join(assetsDir, k)), gz = cfg.gzip.has(ext);
    files[k] = { type: cfg.types[ext] || 'application/octet-stream', ...(gz ? { gz: true } : {}), b64: (gz ? gzipSync(raw, { level: 9 }) : raw).toString('base64') };
  }
  return { files, alias: plan.alias };
}

// ------------------------------------------------------------------ the page
/** Text safe inside an inline <script>: no early end tag, no comment opener. */
export const scriptSafe = (js) => js.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');

/**
 * Fold a vite build's index.html and its files into one page. files: { 'assets/x.js': text }. manifest: the assets
 * (or null). Throws if the page references a file it cannot inline.
 */
export function inlinePage(html, files, manifest) {
  const take = (ref) => {
    const k = ref.replace(/^\.?\//, '');
    if (!(k in files)) throw new Error(`snapshot: ${ref} is not in the build`);
    const t = files[k]; delete files[k]; return t;
  };
  let out = html.replace(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g, (_, href) => {
    const css = take(href);
    if (/<\/style/i.test(css)) throw new Error('snapshot: the stylesheet contains </style');
    return `<style>\n${css}\n</style>`;
  });
  out = out.replace(/<script\b[^>]*type="module"[^>]*src="([^"]+)"[^>]*><\/script>/g, (_, src) => {
    const data = manifest ? `<script type="application/json" id="nb-assets">${JSON.stringify(manifest)}</script>\n` : '';
    return `${data}<script type="module">\n${scriptSafe(take(src))}\n</script>`;
  });
  // the install links and the boot card's icon point at public/ files a one-file page does not carry
  out = out.replace(/\s*<link\b[^>]*rel="(manifest|icon|apple-touch-icon)"[^>]*>/g, '').replace(/<img src="\.\/icons\/[^"]*" alt="">/g, '');
  const left = Object.keys(files);
  if (left.length) throw new Error(`snapshot: build files the page does not inline: ${left.join(', ')}`);
  return out;
}

/**
 * What would stop the page being one self-contained file: loads from anywhere (scripts, stylesheets, preloads,
 * fonts, imports, workers, images by URL), the public tag (snapshots are private unless J says so), and size.
 * -> [problem] (empty = fine).
 */
export function checkPage(html, cfg = SNAPSHOT) {
  const bad = [];
  const hit = (re, what) => { const m = html.match(re); if (m) bad.push(`${what}: ${m[0].slice(0, 120)}`); };
  hit(/<script\b[^>]*\bsrc\s*=/i, 'script with src');
  hit(/<link\b[^>]*\brel\s*=\s*["']?(stylesheet|preload|modulepreload|prefetch|preconnect|dns-prefetch|icon|manifest)/i, 'linked resource');
  hit(/<(img|iframe|source|video|audio|embed|object)\b[^>]*\b(src|data)\s*=\s*["']?(https?:)?\/\//i, 'remote media');
  hit(/@import\b/i, 'css @import');
  hit(/url\(\s*["']?(https?:)?\/\//i, 'css url to another origin');
  hit(/\bimport\s*\(\s*["'`](https?:)?\/\//, 'dynamic import from another origin');
  hit(/\bfrom\s*["'](https?:)?\/\//, 'module import from another origin');
  hit(/new\s+(Shared)?Worker\s*\(\s*["'`](https?:)?\/\//, 'worker from another origin');
  hit(/\bfetch\s*\(\s*["'`]https?:\/\//, 'fetch to another origin');
  hit(/sprint-public/, 'public tag');
  const n = Buffer.byteLength(html);
  if (n > cfg.maxBytes) bad.push(`size: ${n} bytes > ${cfg.maxBytes}`);
  return bad;
}

// ------------------------------------------------------------------ the build
export async function buildSnapshot({ out = join(ROOT, SNAPSHOT.out), quiet = false } = {}) {
  const tmp = mkdtempSync(join(tmpdir(), 'nb-snapshot-'));
  try {
    await build({ root: ROOT, configFile: join(ROOT, 'vite.snapshot.config.js'), logLevel: quiet ? 'error' : 'warn', build: { outDir: tmp, emptyOutDir: true } });
    const files = {};
    const walk = (rel) => { for (const f of readdirSync(join(tmp, rel))) { const r = rel ? `${rel}/${f}` : f; if (statSync(join(tmp, r)).isDirectory()) walk(r); else if (r !== 'index.html') files[r] = readFileSync(join(tmp, r), 'utf8'); } };
    walk('');
    const manifest = assetManifest(join(ROOT, 'public/assets'));
    const html = inlinePage(readFileSync(join(tmp, 'index.html'), 'utf8'), files, manifest);
    const bad = checkPage(html);
    if (bad.length) throw new Error(`snapshot: the page is not self-contained:\n  ${bad.join('\n  ')}`);
    if (existsSync(out)) rmSync(out, { recursive: true });
    mkdirSync(out, { recursive: true });
    const file = join(out, 'index.html');
    writeFileSync(file, html);
    const stamp = /"(v[0-9][^"]*-snapshot[^"]*)"/.exec(html)?.[1] ?? '';
    return { file, bytes: Buffer.byteLength(html), assets: Object.keys(manifest.files).length, stamp };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--out');
  const r = await buildSnapshot({ out: i > 0 ? resolve(process.argv[i + 1]) : undefined });
  console.log(`snapshot: ${r.file} (${(r.bytes / 1e6).toFixed(2)} MB, ${r.assets} assets, ${r.stamp})`);
}
