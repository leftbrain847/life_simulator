// Headless playtest (dev aid): a premade household on the real sim, lot model and catalog for N game days, with the
// live loop's clock. Prints a timeline of what the household did, low needs, money, stuck or idle neighbors and
// player-facing events, so a person can read "how does a day feel" without a browser.
//   node tools/playtest.mjs [days=3] [seed=20261203] [household=0]
import * as sim from '../src/sim/index.js';
import { CATALOG } from '../src/content/catalog.js';
import * as lot from '../src/lot/index.js';
import { newGame } from '../src/app/game.js';
import { lotPathfinder } from '../src/app/nav.js';
import { createClock } from '../src/app/loop.js';

const days = +(process.argv[2] || 3), seed = +(process.argv[3] || 20261203), pick = +(process.argv[4] || 0);
lot.useGameCatalog(CATALOG);
const { world } = newGame({ sim, lotApi: lot, catalog: CATALOG, pathfinder: lotPathfinder(lot, sim), seed });
const hh = Object.values(world.households).filter((h) => h.lot)[pick];
sim.setActiveHousehold(world, hh.id);
const clock = createClock({ stepMinutes: sim.SIM.tickMinutes, maxSteps: 1e9, maxFrame: 1e9 });
const hhm = () => hh.members.map((id) => world.neighbors[id]);
const hm = (t) => { const c = sim.clockOf(t); return `D${c.day} ${String(c.hour).padStart(2, '0')}:${String(c.minute).padStart(2, '0')}`; };

let moodSum = 0, moodN = 0, unhappy = 0;
const mins = {};
const log = [], lows = {}, doing = {}, idle = {}, longest = {};
let lastAct = {}, seen = 0, t0 = Date.now();
const end = world.t + days * 1440;
while (world.t < end) {
  clock.advance(1, 3, (m) => sim.step(world, m)); // one real second at speed 3
  for (const n of hhm()) {
    const a = n.action?.label || n.action?.id || (n.away ? `(away: ${n.away.kind})` : '(idle)');
    if (a !== lastAct[n.id]?.a) {
      if (lastAct[n.id]) { const d = world.t - lastAct[n.id].t; const k = `${n.first}: ${lastAct[n.id].a}`; longest[k] = Math.max(longest[k] || 0, d); (doing[n.first] ||= {})[lastAct[n.id].a] = ((doing[n.first] ||= {})[lastAct[n.id].a] || 0) + d; }
      lastAct[n.id] = { a, t: world.t };
    }
    if (!n.away) { moodSum += n.mood; moodN++; if (n.mood < 0) unhappy++; }
    for (const [k, v] of Object.entries(n.needs)) mins[`${n.first}.${k}`] = Math.min(mins[`${n.first}.${k}`] ?? 100, v);
    if (a === '(idle)') idle[n.first] = (idle[n.first] || 0) + 3 / 60 * 60 / 60;
    for (const [k, v] of Object.entries(n.needs)) if (v < 15) { const key = `${n.first}.${k}`; if (!lows[key]) lows[key] = { first: hm(world.t), mins: 0 }; lows[key].mins += 3; }
  }
  for (const e of world.events.slice(seen)) log.push(`${hm(e.t)} [${e.kind}] ${e.text}`);
  seen = world.events.length;
}
const ms = Date.now() - t0;
console.log(`# ${hh.name} household, ${days} days, seed ${seed}: ${ms} ms of sim (${(ms / days / 1000).toFixed(2)} s per game day headless)`);
console.log(`funds ${hh.funds}, bills ${hh.bills}`);
console.log(`average mood ${Math.round(moodSum / moodN)} (unhappy ${Math.round(100 * unhappy / moodN)}% of the time), ${(log.length / days).toFixed(1)} events per day`);
console.log('lowest needs:', Object.entries(mins).filter(([, v]) => v < 35).sort((a, b) => a[1] - b[1]).slice(0, 10).map(([k, v]) => `${k} ${Math.round(v)}`).join(', ') || 'none under 35');
console.log('\n## events');
for (const l of log) console.log(l);
console.log('\n## time spent (game minutes) per neighbor, top 12');
for (const [who, m] of Object.entries(doing)) console.log(who, Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${k} ${Math.round(v)}`).join(' | '));
console.log('\n## needs under 15 (first time, game minutes spent there)');
for (const [k, v] of Object.entries(lows)) console.log(k, v.first, Math.round(v.mins));
console.log('\n## longest single stretches > 180 min');
for (const [k, v] of Object.entries(longest).filter(([, v]) => v > 180).sort((a, b) => b[1] - a[1])) console.log(k, Math.round(v));
console.log('\n## end state');
for (const n of hhm()) console.log(n.first, n.age, 'mood', Math.round(n.mood), 'needs', Object.entries(n.needs).map(([k, v]) => `${k}:${Math.round(v)}`).join(' '), 'career', n.career?.id || '-', 'skills', Object.entries(n.skills).filter(([, v]) => v >= 0.5).map(([k, v]) => `${k}:${v.toFixed(1)}`).join(' '));
