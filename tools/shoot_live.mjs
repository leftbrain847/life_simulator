// Screenshots of the live game at phone and desktop sizes (dev aid): node tools/shoot_live.mjs [url] [outdir]
// Needs `npx vite --port 5175` running. Drives: title -> new game -> neighborhood -> play a household -> live HUD.
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright');
const url = process.argv[2] || 'http://localhost:5175/';
const out = process.argv[3] || '/home/user/work/shots/live';
const only = process.argv[4] || '';
const sizes = [['phone', 390, 844, true], ['landscape', 844, 390, true], ['desktop', 1440, 900, false]].filter((s) => !only || only.split(',').includes(s[0]));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const [name, w, h, touch] of sizes) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: touch ? 2 : 1, hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage();
  const logs = []; page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.text()); }); page.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));
  await page.goto(url); await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/${name}_1_title.png` });
  await page.click('[data-a=new]'); await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/${name}_2_hood.png` });
  // a lot someone lives on (the first lots may be for sale)
  const home = await page.evaluate(() => { const w = window.__nb.G.world; return Object.values(w.households).find((h) => h.lot)?.lot; });
  await page.click(`g.nb-lot[data-lot="${home}"]`); await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/${name}_3_hood_info.png` });
  await page.click('[data-a=play]'); await page.waitForTimeout(1500); await page.evaluate(() => { window.__nb.G.world.t = 12 * 60 + 10; }); await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}/${name}_4_live.png` });
  if (touch) { await page.click('.nb-sheet-head'); await page.waitForTimeout(500); await page.screenshot({ path: `${out}/${name}_5_sheet.png` }); await page.click('.nb-sheet-head'); await page.waitForTimeout(300); }
  // open a pie on an object
  const pt = await page.evaluate(() => { const G = window.__nb.G; const v = G.view; const o = Object.values(G.world.objects).find((o) => o.lot === G.app.active.lot && o.item.startsWith('fridge')); if (!o) return null; const THREE_V = v.camera.position.clone(); const p = THREE_V.set(o.x + 0.5, 1, o.z + 0.5).project(v.camera); const r = v.canvas.getBoundingClientRect(); return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height }; });
  if (pt) { await page.mouse.click(pt.x, pt.y); await page.waitForTimeout(600); await page.screenshot({ path: `${out}/${name}_6_pie.png` }); if (await page.$('.nb-pie')) await page.keyboard.press('Escape'); }
  // night
  await page.evaluate(() => { window.__nb.G.world.t = 22 * 60; }); await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/${name}_7_night.png` });
  await page.evaluate(() => { window.__nb.G.world.t = 19 * 60 + 20; }); await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/${name}_8_golden.png` });
  await page.click('[data-a=options]'); await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/${name}_9_options.png` });
  console.log(name, logs.slice(0, 12).join('\n'));
  await ctx.close();
}
await browser.close();
