// Browser check of the new-household path (dev aid): title -> New game -> New household -> creator Move in -> the
// neighborhood opens a home with "Move in here" -> live -> 1 in-game hour at speed 3, at phone and desktop sizes.
// Waits for each state instead of fixed sleeps (a creator still loading keeps Move in blocked), and fails loudly.
//   npx vite --port 5172 &  node tools/check_movein.mjs [url=http://localhost:5172/] [outdir]
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright');
const url = process.argv[2] || 'http://localhost:5172/', out = process.argv[3] || '';
const sizes = [['phone', 390, 844, true], ['desktop', 1440, 900, false]];
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0;
for (const [name, w, h, touch] of sizes) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 });
  const p = await ctx.newPage(); p.setDefaultTimeout(120000);
  const errs = []; p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text().slice(0, 200)));
  const step = async (what, f) => { try { await f(); } catch (e) { errs.push(`STEP ${what}: ${e.message.split('\n')[0]}`); if (out) await p.screenshot({ path: `${out}/movein_${name}_fail.png` }); throw e; } };
  try {
    await p.goto(url);
    await step('title', () => p.click('[data-a=new]'));
    await step('hood', () => p.click('.nb-hood-bar [data-a=create]'));
    await step('creator ready', () => p.waitForSelector('.cn-done:not(.blocked)'));
    await step('creator Move in', () => p.click('.cn-done'));
    await step('Move in here', () => p.waitForSelector('[data-a=movein]:not([disabled])'));
    if (out) await p.screenshot({ path: `${out}/movein_${name}_choose.png` });
    await step('move in', () => p.click('[data-a=movein]:not([disabled])'));
    await step('live', () => p.waitForFunction(() => window.__nb?.G.running));
    const t0 = await p.evaluate(() => window.__nb.G.world.t), s = Date.now();
    await step('speed 3', () => p.click('[data-speed="3"]'));
    await step('one hour', () => p.waitForFunction((t0) => window.__nb.G.world.t >= t0 + 60, t0, { timeout: 240000 }));
    if (out) await p.screenshot({ path: `${out}/movein_${name}_hour.png` });
    console.log(`${name}: moved in, 1 game hour in ${((Date.now() - s) / 1000).toFixed(1)} s`);
  } catch { failed++; }
  console.log(`${name}: ${errs.length ? errs.join('\n  ') : 'no console errors'}`);
  if (errs.length) failed++;
  await ctx.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
