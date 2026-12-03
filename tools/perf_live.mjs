// Phone performance and load numbers (dev aid): node tools/perf_live.mjs [url] [phone|desktop]
// Opens the game as a phone (iPhone user agent, so the PHONE budget profile is on), starts a new game, plays the first
// furnished starter household, waits for its Neighbors to be built and prints: load timings, bytes fetched by kind,
// draw calls and triangles per frame (scene alone and with post), GPU objects and an estimate of texture memory.
// Best against a production build: `npx vite build && npx vite preview --port 5176`, then the 5176 url.
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright');
const url = process.argv[2] || 'http://localhost:5176/';
const kind = process.argv[3] || 'phone';
const PHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext(kind === 'phone'
  ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, userAgent: PHONE_UA }
  : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const t0 = Date.now();
await page.goto(url);
await page.waitForSelector('[data-a=new]', { timeout: 60000 });
const tTitle = Date.now() - t0;
await page.click('[data-a=new]');
await page.waitForSelector('g.nb-lot', { timeout: 60000 });
const home = await page.evaluate(() => { const w = (window.__nb || window.__nbPerf).G.world; return Object.values(w.households).find((h) => h.lot)?.lot; });
await page.click(`g.nb-lot[data-lot="${home}"]`); await page.waitForTimeout(200);
const t1 = Date.now();
await page.click('[data-a=play]');
await page.waitForFunction(() => { const G = (window.__nb || window.__nbPerf).G; return G.view && G.running; }, null, { timeout: 120000 });
const tLive = Date.now() - t1;
// every household member drawn as a real figure (skinned meshes), or give up after 90 s
await page.waitForFunction(() => {
  const G = (window.__nb || window.__nbPerf).G, hh = G.world.households[G.app.active.household];
  let n = 0; G.view.scene.traverse((o) => { if (o.name === 'neighbor') n++; });
  return n >= hh.members.filter((id) => !G.world.neighbors[id].away).length;
}, null, { timeout: 90000, polling: 500 }).catch(() => {});
const tPeople = Date.now() - t1;
await page.evaluate(() => { const G = (window.__nb || window.__nbPerf).G; G.world.t = 12 * 60; G.world.speed = 0; });
await page.waitForTimeout(1500);
const r = await page.evaluate(() => {
  const G = (window.__nb || window.__nbPerf).G, v = G.view, R = v.renderer, info = R.info;
  info.autoReset = false;
  info.reset(); R.render(v.scene, v.camera); const scene = { calls: info.render.calls, triangles: info.render.triangles };
  R.shadowMap.enabled = false; info.reset(); R.render(v.scene, v.camera); const noShadows = { calls: info.render.calls, triangles: info.render.triangles }; R.shadowMap.enabled = true;
  info.reset(); v.render(); const full = { calls: info.render.calls, triangles: info.render.triangles };
  info.autoReset = true;
  // texture memory estimate: every texture a material or the scene holds, RGBA8 with mips (x 4/3)
  const seen = new Set(); let tex = 0, texN = 0, people = 0;
  const add = (t, who) => { if (!t?.isTexture || seen.has(t)) return; seen.add(t); const im = t.image; const w = im?.width || 0, h = im?.height || 0; const b = w * h * 4 * (t.generateMipmaps !== false ? 4 / 3 : 1) * (t.isCubeTexture ? 6 : 1); tex += b; texN++; if (who) people += b; };
  const keys = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap', 'envMap'];
  let meshes = 0, skinned = 0, tris = 0;
  v.scene.traverse((o) => {
    if (!o.isMesh) return; meshes++; if (o.isSkinnedMesh) skinned++;
    let p = o, isPerson = false; while (p) { if (p.name === 'neighbor') { isPerson = true; break; } p = p.parent; }
    for (const m of [].concat(o.material || [])) for (const k of keys) add(m[k], isPerson);
  });
  add(v.scene.environment); add(v.scene.background);
  const shadow = v.scene.children.filter((o) => o.isLight && o.castShadow && o.shadow?.map).reduce((s, l) => s + l.shadow.mapSize.x * l.shadow.mapSize.y * 4, 0);
  const dpr = R.getPixelRatio(), c = v.canvas; const fb = c.width * c.height * 4;
  const res = performance.getEntriesByType('resource').reduce((a, e) => { const k = /\.js$/.test(e.name) ? 'js' : /\.css$/.test(e.name) ? 'css' : /people\//.test(e.name) ? 'people' : /\.(webp|png|jpg|hdr|ktx2)$/.test(e.name) ? 'images' : 'other'; a[k] = (a[k] || 0) + (e.encodedBodySize || e.transferSize || 0); return a; }, {});
  // where the draws come from: per top-level group (and the lot root's children), visible meshes, triangles, shadow casters
  const groups = {};
  const triOf = (o) => { const g = o.geometry; const n = g.index ? g.index.count : g.attributes.position?.count || 0; const draw = Math.min(n, g.drawRange?.count ?? Infinity); return Math.round(draw / 3) * (o.isInstancedMesh ? o.count : 1); };
  const visible = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  for (const top of v.scene.children) {
    const parts = top.children.length > 1 && top.children.length < 12 && !top.isMesh ? top.children.map((c) => [`${top.name || top.type}/${c.name || c.type}`, c]) : [[top.name || top.type, top]];
    for (const [name, root] of parts) root.traverse((o) => { if (!o.isMesh || !visible(o)) return; const g = (groups[name] ||= { meshes: 0, tris: 0, casters: 0 }); g.meshes++; g.tris += triOf(o); if (o.castShadow) g.casters++; });
  }
  return { groups, device: v.device, dpr, canvas: [c.width, c.height], scene, noShadows, full, programs: info.programs?.length, geometries: info.memory.geometries, textures: info.memory.textures, meshes, skinned, texMB: +(tex / 1048576).toFixed(1), peopleTexMB: +(people / 1048576).toFixed(1), texCount: texN, shadowMB: +(shadow / 1048576).toFixed(1), framebufferMB: +(fb / 1048576).toFixed(1), fetchedKB: Object.fromEntries(Object.entries(res).map(([k, b]) => [k, Math.round(b / 1024)])) };
});
// frame time over 3 s with the sim at speed 1 (software GL here: compare runs, not absolute fps)
const fps = await page.evaluate(() => new Promise((ok) => { const G = (window.__nb || window.__nbPerf).G; G.world.speed = 1; let n = 0; const s = performance.now(); const f = () => { n++; if (performance.now() - s < 3000) requestAnimationFrame(f); else ok(+(n / ((performance.now() - s) / 1000)).toFixed(1)); }; requestAnimationFrame(f); }));
console.log(JSON.stringify({ kind, msToTitle: tTitle, msToLive: tLive, msToPeople: tPeople, ...r, fpsSoftwareGL: fps, errors: errors.slice(0, 5) }, null, 1));
await browser.close();
