// The one-file snapshot page (npm run snapshot:build): one self-contained file, no loads from anywhere, the assets it
// embeds stand in for every path the game asks for, and the people it ships cover every default look.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildSnapshot, assetPlan, inlinePage, checkPage, scriptSafe, SNAPSHOT } from '../tools/snapshot_build.mjs';
import { assetKey, resolveKey, embeddedPersons } from '../src/app/snapshot_assets.js';

const ASSETS = new URL('../public/assets', import.meta.url).pathname;

test('snapshot: the builder writes ONE self-contained page with no external URLs', { timeout: 180000 }, async () => {
  const out = mkdtempSync(join(tmpdir(), 'nb-snap-test-'));
  try {
    const r = await buildSnapshot({ out, quiet: true });
    assert.deepEqual(readdirSync(out), ['index.html']);
    const html = readFileSync(r.file, 'utf8');
    assert.deepEqual(checkPage(html), []);
    assert.ok(r.bytes < SNAPSHOT.maxBytes, `${r.bytes} bytes`);
    assert.equal((html.match(/<script\b/g) || []).length, 2, 'the asset data and one module');
    assert.ok(!/<link\b/i.test(html), 'no linked files');
    assert.ok(!/\b(src|href)\s*=\s*["']?(https?:)?\/\//i.test(html), 'no URL attributes');
    assert.match(html, /<title>Neighborhood<\/title>/);
    assert.match(r.stamp, /^v\d+\.\d+\.\d+(\.\d+)?-snapshot/, 'a visible build stamp');
    assert.ok(!html.includes('sprint-public'), 'private unless J says so');
  } finally { rmSync(out, { recursive: true, force: true }); }
});

test('snapshot: checkPage flags every way a page could load from elsewhere', () => {
  const cases = [
    '<script src="x.js"></script>', '<link rel="stylesheet" href="a.css">', '<link rel=modulepreload href="/m.js">',
    '<style>@import "a.css";</style>', '<style>@font-face{src:url(https://f.example/a.woff2)}</style>',
    '<img src="https://x.example/a.png">', '<script type="module">import a from "https://cdn.example/a.js"</script>',
    '<script>import("//cdn.example/a.js")</script>', '<script>new Worker("https://x.example/w.js")</script>',
    '<meta name="sprint-public">',
  ];
  for (const c of cases) assert.ok(checkPage(`<html>${c}</html>`).length, c);
  assert.deepEqual(checkPage('<html><style>a{color:red}</style><script type="module">const u="https://example.com/docs";</script></html>'), []);
  assert.match(checkPage('x'.repeat(30), { maxBytes: 10 })[0], /size/);
});

test('snapshot: inlinePage folds the build in and refuses anything it cannot inline', () => {
  const html = '<head><script type="module" crossorigin src="./assets/i.js"></script><link rel="stylesheet" crossorigin href="./assets/i.css"></head>';
  const out = inlinePage(html, { 'assets/i.js': 'a("</script>")', 'assets/i.css': 'b{}' }, { files: {}, alias: {} });
  assert.match(out, /<script type="application\/json" id="nb-assets">\{"files":\{\},"alias":\{\}\}<\/script>/);
  assert.match(out, /<style>\nb\{\}\n<\/style>/);
  assert.ok(out.includes('a("<\\/script>")'));
  assert.throws(() => inlinePage(html, { 'assets/i.js': '', 'assets/i.css': '', 'assets/font.woff2': '' }, null), /does not inline/);
  assert.throws(() => inlinePage(html, { 'assets/i.css': '' }, null), /not in the build/);
  assert.equal(scriptSafe('<!-- </SCRIPT'), '<\\!-- <\\/SCRIPT');
});

test('snapshot: asset keys and aliases send every request the game makes to an embedded file', () => {
  const plan = assetPlan(ASSETS), files = Object.fromEntries(plan.files.map((k) => [k, {}])), m = { files, alias: plan.alias };
  assert.equal(assetKey('./assets/people/walter/walter.gltf'), 'people/walter/walter.gltf');
  assert.equal(assetKey('file:///x/assets/people/walter/s/normal_1.webp?v=1'), 'people/walter/s/normal_1.webp');
  assert.equal(assetKey('blob:null/abc'), null);
  const asked = ['people/morphs.gltf', 'people/morphs.bin'];
  for (const p of SNAPSHOT.persons) {
    asked.push(`people/${p}.json`, `people/${p}/${p}.map.bin`, `people/${p}/${p}.gltf`, `people/${p}/${p}.s.gltf`, `people/${p}/${p}.bin`);
    for (const f of readdirSync(join(ASSETS, 'people', p, 's'))) asked.push(`people/${p}/${f}`, `people/${p}/s/${f}`);
  }
  for (const t of SNAPSHOT.textures) for (const f of ['diff.jpg', 'nor.jpg', 'arm.jpg']) asked.push(`tex/${t}/${f}`);
  for (const k of asked) assert.ok(resolveKey(m, assetKey(`./assets/${k}`)), k);
  assert.equal(resolveKey(m, 'people/lin/lin.gltf'), null);
  assert.deepEqual(embeddedPersons(m), [...SNAPSHOT.persons].sort());
});

test('snapshot: the embedded people cover every default look (nothing falls back to a missing model)', async () => {
  // limitPersons edits spec.js's tables in place: run it in a fresh module instance
  const spec = await import(`../src/render/people/spec.js?snapshot-test=${Date.now()}`);
  assert.deepEqual(spec.limitPersons(SNAPSHOT.persons), []);
  const kept = new Set(SNAPSHOT.persons);
  for (const h of Object.values(spec.HAIR)) assert.ok(h.from == null || kept.has(h.from));
  for (const s of Object.values(spec.SHOES)) assert.ok(kept.has(s.from));
  for (const o of Object.values(spec.OUTFITS)) assert.ok(kept.has(o.suit) && (o.shirt == null || kept.has(o.shirt)));
  for (const f of spec.FRAMES) for (const seed of [1, 2, 3, 4, 5]) {
    let s = seed; const rng = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const look = spec.randomLook(rng, { frame: f });
    for (const k of spec.OUTFIT_KINDS) for (const p of spec.personsFor(spec.toSpec(look, { outfit: k }))) assert.ok(kept.has(p), `${p} for ${k}`);
  }
  assert.ok(spec.limitPersons(['walter']).length > 0, 'a set that misses the defaults is reported');
});
