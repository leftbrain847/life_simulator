// Flow screenshots (dev aid): new household via the creator, move in, buy mode, build mode, a neighbor pie, tabs.
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright');
const url = process.argv[2] || 'http://localhost:5175/', out = process.argv[3] || '/home/user/work/shots/live';
const [W, H, touch, name] = (process.argv[4] || '1440,900,0,desk').split(',');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: touch === '1' ? 2 : 1, hasTouch: touch === '1', isMobile: touch === '1' });
const page = await ctx.newPage();
const logs = []; page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); }); page.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));
const step = async (f) => { try { await f(); } catch (e) { logs.push('STEP ' + e.message.split('\n')[0]); } };
const shot = (n) => page.screenshot({ path: `${out}/${name}_flow_${n}.png` });
await page.goto(url); await page.waitForTimeout(600);
await page.click('[data-a=new]'); await page.waitForTimeout(400);
await page.click('[data-a=create]'); await page.waitForTimeout(400); await shot('1_creator');
await page.click('[data-a=add]'); await page.click('[data-a=done]'); await page.waitForTimeout(400); await shot('2_choose');
await page.click('[data-a=movein]'); await page.waitForTimeout(2500); await page.evaluate(() => { window.__nb.G.world.t = 10 * 60; }); await page.waitForTimeout(1500); await shot('3_movedin');
// pie on the other member
const pt = await page.evaluate(() => { const G = window.__nb.G, v = G.view; const m = G.world.households[G.app.active.household].members; const n = G.world.neighbors[m[1]]; const p = v.camera.position.clone().set(n.pos.x, 1, n.pos.z).project(v.camera); const r = v.canvas.getBoundingClientRect(); return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height }; });
await page.mouse.click(pt.x, pt.y); await page.waitForTimeout(700); await shot('4_pie_neighbor');
if (await page.$('.nb-pie-item')) { await page.click('.nb-pie-item >> nth=2'); await page.waitForTimeout(500); }
await shot('5_queued');
for (const t of ["mood", "skills", "career", "friends", "goals"]) { await step(async () => { await page.evaluate((t) => document.querySelector(`[data-tab=${t}]`).click(), t); await page.waitForTimeout(250); await shot(`6_tab_${t}`); }); }
await page.evaluate(() => document.querySelector('[data-mode=buy]').click()); await page.waitForTimeout(800); await shot('7_buy');
await page.evaluate(() => document.querySelector('[data-mode=build]').click()); await page.waitForTimeout(800); await shot('8_build');
await page.evaluate(() => document.querySelector('[data-mode=live]').click()); await page.waitForTimeout(800);
await page.evaluate(() => { document.querySelector('[data-a=walls]').click(); document.querySelector('[data-a=walls]').click(); }); await page.waitForTimeout(700); await shot('9_walls_down');
console.log(logs.join('\n'));
await browser.close();
