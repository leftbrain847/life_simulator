#!/usr/bin/env node
// Headless run of a household for pacing checks: prints a daily diary, need minima, moods and events.
//   node tools/probe.mjs <seed> <days> [--home good|poor] [--members 2|3] [--no-autonomy] [--quiet] [--json]
// A household on full autonomy in the good home should survive and be mostly happy; the poor home should struggle.
import { createWorld, addHousehold, step, clockOf, NEEDS, describe, membersOf, careerOf } from '../src/sim/index.js';
import { FIXTURE_CATALOG, goodHome, poorHome, FIXTURE_FAMILY } from '../src/sim/fixtures.js';

const args = process.argv.slice(2);
const flag = (name, dflt) => { const i = args.indexOf(`--${name}`); return i >= 0 ? (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true) : dflt; };
const pos = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--') && ['home', 'members'].includes(args[i - 1].slice(2))));
const seed = pos[0] ?? 1;
const days = Number(pos[1] ?? 7);
const homeKind = flag('home', 'good');
const nMembers = Number(flag('members', 3));
const autonomy = !flag('no-autonomy', false);
const quiet = !!flag('quiet', false);
const asJson = !!flag('json', false);

export function runProbe({ seed = 1, days = 7, home = 'good', members = 3, autonomy = true, log = () => {} } = {}) {
  const world = createWorld({ seed, catalog: FIXTURE_CATALOG });
  const lot = home === 'poor' ? poorHome() : goodHome();
  const fam = FIXTURE_FAMILY.slice(0, members).map((m) => ({ ...m, autonomy }));
  const hid = addHousehold(world, { name: 'Okafor', funds: home === 'poor' ? 1500 : 12000, members: fam, lot });
  const ids = [...world.households[hid].members];
  const total = { failures: { passed_out: 0, accident: 0, starving: 0, fire: 0 }, moodSum: 0, samples: 0, happySamples: 0, days: [] };
  const SAMPLE = 10;
  let lastEvent = 0;
  for (let d = 0; d < days; d++) {
    const day = { day: clockOf(world.t).day, weekday: clockOf(world.t).weekdayName, who: {}, events: [] };
    for (const id of ids) day.who[id] = { min: Object.fromEntries(NEEDS.map((n) => [n, 100])), mood: 0, n: 0, doing: {} };
    for (let m = 0; m < 1440; m += SAMPLE) {
      step(world, SAMPLE);
      for (const id of [...world.households[hid].members]) {
        const nb = world.neighbors[id];
        if (!day.who[id]) day.who[id] = { min: Object.fromEntries(NEEDS.map((n) => [n, 100])), mood: 0, n: 0, doing: {} };
        const w = day.who[id];
        if (nb.away) { w.doing[nb.away.kind] = (w.doing[nb.away.kind] || 0) + SAMPLE; continue; }
        for (const n of NEEDS) w.min[n] = Math.min(w.min[n], nb.needs[n]);
        w.mood += nb.mood; w.n++;
        total.moodSum += nb.mood; total.samples++;
        if (nb.mood >= 12) total.happySamples++;
        const what = nb.action ? nb.action.base : 'idle';
        w.doing[what] = (w.doing[what] || 0) + SAMPLE;
      }
    }
    for (const e of world.events.filter((e) => e.n > lastEvent)) {
      if (e.kind in total.failures) total.failures[e.kind]++;
      day.events.push(`${clockOf(e.t).text} ${e.text}`);
    }
    lastEvent = world.eventSeq;
    day.funds = world.households[hid].funds;
    total.days.push(day);
    log(day, world);
  }
  total.avgMood = Math.round(total.moodSum / Math.max(1, total.samples));
  total.happyShare = Math.round((100 * total.happySamples) / Math.max(1, total.samples));
  total.funds = world.households[hid].funds;
  total.members = membersOf(world, hid).map((nb) => ({
    name: `${nb.first} ${nb.last}`, age: nb.age, mood: nb.mood, skills: Object.fromEntries(Object.entries(nb.skills).filter(([, v]) => v >= 1).map(([k, v]) => [k, Math.floor(v)])),
    career: careerOf(world, nb.id)?.title || null, points: nb.points, doing: describe(world, nb.id),
  }));
  total.world = world;
  return total;
}

const pad = (s, n) => String(s).padEnd(n);
function printDay(day, world) {
  console.log(`\n=== Day ${day.day} (${day.weekday})  funds $${day.funds}`);
  for (const [id, w] of Object.entries(day.who)) {
    const nb = world.neighbors[id];
    const mins = NEEDS.map((n) => `${n.slice(0, 3)} ${String(Math.round(w.min[n])).padStart(3)}`).join(' ');
    const top = Object.entries(w.doing).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} ${(v / 60).toFixed(1)}h`).join(', ');
    console.log(`  ${pad(nb.first, 7)} ${pad(nb.age, 6)} mood ${String(Math.round(w.mood / Math.max(1, w.n))).padStart(4)}  min: ${mins}`);
    console.log(`          ${top}`);
  }
  if (!quiet) for (const e of day.events) console.log(`    · ${e}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const res = runProbe({ seed, days, home: homeKind, members: nMembers, autonomy, log: asJson ? () => {} : printDay });
  const summary = { seed, days, home: homeKind, avgMood: res.avgMood, happyShare: res.happyShare, failures: res.failures, funds: res.funds, members: res.members };
  if (asJson) console.log(JSON.stringify(summary, null, 2));
  else {
    console.log(`\n--- ${homeKind} home, seed ${seed}, ${days} days: average mood ${res.avgMood}, happy ${res.happyShare}% of the time, funds $${res.funds}`);
    console.log(`    failures: ${Object.entries(res.failures).map(([k, v]) => `${k} ${v}`).join(', ')}`);
    for (const m of res.members) console.log(`    ${m.name} (${m.age}) mood ${m.mood}, ${m.career || 'no job'}, ${m.points} pts, skills ${JSON.stringify(m.skills)}`);
  }
}
