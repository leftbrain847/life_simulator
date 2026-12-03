// STUB (live agent): a tiny stand-in for the sim agent's src/sim/index.js, so live mode runs before the merge. It
// follows the Sim API in ARCHITECTURE.md (createWorld, addHousehold, step, interactionsFor, enqueue, cancel, save,
// load) with fake needs, straight-line walking, a crude free will, a 9-5 job and a few moodlets. Deterministic: all
// randomness comes from the world's seed. The real sim replaces it through src/app/modules.js.
import { CATALOG_BY_ID } from './catalog.js';

export const NEEDS = ['hunger', 'energy', 'bladder', 'hygiene', 'fun', 'social', 'comfort', 'room'];
const DECAY = { hunger: 0.06, energy: 0.04, bladder: 0.09, hygiene: 0.04, fun: 0.07, social: 0.05, comfort: 0.05, room: 0.01 }; // per game minute
const WALK = 2.4; // m per game minute
const GAIN = {
  grab_snack: ['hunger', 1.2, 15, 'eat'], cook_meal: ['hunger', 1.6, 45, 'cook'], have_quick_meal: ['hunger', 1.4, 25, 'eat'],
  use_toilet: ['bladder', 8, 8, 'toilet'], take_shower: ['hygiene', 3, 25, 'shower'], wash_hands: ['hygiene', 2, 4, 'clean'],
  wash_dishes: ['room', 1, 15, 'clean'], sleep: ['energy', 0.22, 420, 'sleep'], nap: ['energy', 0.4, 60, 'sleep'],
  relax_in_bed: ['comfort', 1, 30, 'sleep'], sit: ['comfort', 1.5, 30, 'sit'], watch_tv: ['fun', 1.2, 60, 'watch_tv'],
  play_games: ['fun', 1.5, 60, 'computer'], browse_web: ['fun', 1, 45, 'computer'], read_book: ['fun', 0.9, 60, 'read'],
  listen_music: ['fun', 1, 40, 'dance'], dance: ['fun', 1.4, 30, 'dance'], paint: ['fun', 1, 60, 'paint'],
  prep_food: ['hunger', 0.4, 10, 'cook'], empty_trash: ['room', 2, 5, 'clean'], eat: ['hunger', 2, 20, 'eat'],
  go_here: [null, 0, 0, 'walk'],
};
const SOCIAL = { greet: ['wave', 6, 3], chat: ['talk', 10, 25], joke: ['laugh', 12, 15], compliment: ['talk', 8, 10], deep_talk: ['talk', 14, 40], hug: ['hug', 10, 6], flirt: ['talk', 6, 10], tickle: ['laugh', 10, 8], dance_together: ['dance', 12, 30], argue: ['argue', -15, 15], say_goodbye: ['wave', 2, 2] };
const NAMES = (id) => id.split('_').map((w, i) => (i ? w : w[0].toUpperCase() + w.slice(1))).join(' ');

function rand(w) { // mulberry32 on world.rng
  let t = (w.rng = (w.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const ev = (w, kind, who, text) => { w.events.push({ t: w.t, kind, who, text }); if (w.events.length > 200) w.events.splice(0, w.events.length - 200); };
const relKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);

export function createWorld({ seed = 1 } = {}) {
  return { version: 1, seed, rng: seed >>> 0, t: 6 * 60, speed: 1, households: {}, neighbors: {}, lots: {}, objects: {}, rels: {}, events: [], nextId: 1, options: { autonomy: true, aging: true } };
}

export function addHousehold(world, { name, funds = 20000, members = [], lot }) {
  const hid = `h${world.nextId++}`;
  const lotId = typeof lot === 'string' ? lot : lot?.id || null;
  if (lot && typeof lot === 'object' && !world.lots[lot.id]) world.lots[lot.id] = lot;
  const ids = [];
  const L = lotId ? world.lots[lotId] : null;
  members.forEach((m, i) => {
    const id = `n${world.nextId++}`;
    ids.push(id);
    world.neighbors[id] = {
      id, first: m.first || 'Pat', last: m.last || name, age: m.age || 'adult', ageDays: 0, gender: m.gender || 'x',
      traits: m.traits || ['cheerful'], aspiration: m.aspiration || 'family', lifetimeWish: null, look: m.look || {},
      needs: Object.fromEntries(NEEDS.map((k) => [k, 55 + Math.floor(rand(world) * 40)])), mood: 0, moodlets: [],
      skills: { cooking: Math.floor(rand(world) * 4), mechanical: 0, charisma: 1, body: Math.floor(rand(world) * 3), logic: 1, creativity: 2, cleaning: 0 },
      career: m.age === 'child' ? null : (i === 0 ? { id: 'tech', level: 2, performance: 35, title: 'Junior Developer', hours: [9, 17], days: [1, 2, 3, 4, 5], pay: 320 } : null),
      household: hid, lot: lotId, pos: { x: (L ? L.w / 2 : 8) + i * 0.8, z: (L ? L.d - 3 : 8), level: 0 }, facing: 0, path: [], action: null, queue: [],
      autonomy: true, away: null,
      wants: [{ id: 'w_cook', label: 'Cook a meal', points: 150 }, { id: 'w_chat', label: 'Chat with someone', points: 100 }, { id: 'w_paint', label: 'Paint a picture', points: 200 }],
      rewardPoints: 0,
    };
  });
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) world.rels[relKey(ids[i], ids[j])] = { a: ids[i] < ids[j] ? ids[i] : ids[j], b: ids[i] < ids[j] ? ids[j] : ids[i], friendship: 60, romance: i === 0 && j === 1 ? 55 : 0, flags: i === 0 && j === 1 ? ['married'] : ['family'] };
  world.households[hid] = { id: hid, name, funds, lot: lotId, members: ids, bills: 0 };
  return hid;
}

export function moveIn(world, hid, lotId) { // not in the Sim API: the stub's way to move a household (app tries it if present)
  const h = world.households[hid]; h.lot = lotId; const L = world.lots[lotId];
  h.members.forEach((id, i) => { const n = world.neighbors[id]; n.lot = lotId; n.pos = { x: L.w / 2 + i * 0.8, z: L.d - 2, level: 0 }; n.action = null; n.queue = []; });
}

const objectsOn = (world, lotId) => Object.values(world.objects).filter((o) => o.lot === lotId);
function spotOf(o) {
  const it = CATALOG_BY_ID[o.item]; const fw = it?.footprint?.[0] || 1, fd = it?.footprint?.[1] || 1;
  const [w, d] = o.rot % 2 ? [fd, fw] : [fw, fd];
  const cx = o.x + w / 2, cz = o.z + d / 2;
  const dir = [[0, 1], [1, 0], [0, -1], [-1, 0]][o.rot % 4];
  return { x: cx + dir[0] * (d / 2 + 0.45), z: cz + dir[1] * (d / 2 + 0.45), face: Math.atan2(-dir[0], -dir[1]) };
}

export function interactionsFor(world, actorId, target) {
  const n = world.neighbors[actorId]; if (!n) return [];
  if (target.kind === 'object') {
    const o = world.objects[target.id]; const it = o && CATALOG_BY_ID[o.item]; if (!it) return [];
    const list = it.interactions.map((id) => ({ id, label: NAMES(id) }));
    if (o.state?.dirty) list.push({ id: 'clean', label: 'Clean' });
    if (id0(it) === 'computer' && !n.career) list.push({ id: 'find_job', label: 'Find a Job' });
    return list;
  }
  if (target.kind === 'neighbor') {
    if (target.id === actorId) return [{ id: 'think', label: 'Daydream' }];
    const r = world.rels[relKey(actorId, target.id)];
    return Object.keys(SOCIAL).map((id) => ({ id, label: NAMES(id), disabled: id === 'dance_together' && (!r || r.friendship < 40) ? 'Needs better friends' : undefined }));
  }
  return [{ id: 'go_here', label: 'Go Here' }];
}
const id0 = (it) => it.tags?.[0];

export function enqueue(world, actorId, interaction, target) {
  const n = world.neighbors[actorId]; if (!n || n.queue.length >= 6) return false;
  const label = (interactionsFor(world, actorId, target).find((i) => i.id === interaction) || {}).label || NAMES(interaction);
  n.queue.push({ interaction, target, label, anim: (GAIN[interaction] || SOCIAL[interaction] || [null, 0, 0, 'idle'])[3] || SOCIAL[interaction]?.[0] || 'idle', byPlayer: true });
  return true;
}
export function cancel(world, actorId, index) {
  const n = world.neighbors[actorId]; if (!n) return;
  if (index === 0 && n.action) { n.action = null; return; }
  n.queue.splice(n.action ? index - 1 : index, 1);
}

function start(world, n, q) {
  let dest = null, face = n.facing;
  if (q.target.kind === 'object') { const o = world.objects[q.target.id]; if (!o) return; const s = spotOf(o); dest = s; face = s.face; }
  else if (q.target.kind === 'neighbor') { const m = world.neighbors[q.target.id]; if (!m) return; const a = Math.atan2(n.pos.x - m.pos.x, n.pos.z - m.pos.z); dest = { x: m.pos.x + Math.sin(a) * 0.9, z: m.pos.z + Math.cos(a) * 0.9 }; face = a + Math.PI; }
  else dest = { x: q.target.x, z: q.target.z };
  n.action = { ...q, phase: 'walk', progress: 0, dest, face, anim: 'walk' };
}

export function step(world, dt) {
  world.t += dt;
  const hour = (world.t / 60) % 24, day = Math.floor(world.t / 1440);
  for (const n of Object.values(world.neighbors)) {
    if (!n.lot) continue;
    if (n.away) { if (world.t >= n.away.until) { n.away = null; const h = world.households[n.household]; h.funds += n.career.pay; n.career.performance = Math.min(100, n.career.performance + 6); ev(world, 'money', n.id, `${n.first} is home from work and earned $${n.career.pay}.`); n.pos = { x: world.lots[n.lot].w / 2, z: world.lots[n.lot].d - 1, level: 0 }; } else continue; }
    for (const k of NEEDS) n.needs[k] = Math.max(0, n.needs[k] - DECAY[k] * dt * (n.action?.anim === 'sleep' && k === 'energy' ? 0 : 1));
    const c = n.career;
    if (c && c.days.includes(day % 7 || 7) && hour >= c.hours[0] - 1 && hour < c.hours[0] - 1 + dt / 60) {
      n.action = null; n.queue = []; n.away = { kind: 'work', until: day * 1440 + c.hours[1] * 60 };
      ev(world, 'career', n.id, `${n.first} left for work.`); continue;
    }
    if (!n.action && n.queue.length) start(world, n, n.queue.shift());
    if (!n.action && n.autonomy && world.options?.autonomy !== false) autonomy(world, n);
    const a = n.action; if (!a) continue;
    if (a.phase === 'walk') {
      const dx = a.dest.x - n.pos.x, dz = a.dest.z - n.pos.z, d = Math.hypot(dx, dz), s = WALK * dt;
      if (d > 0.01) n.facing = Math.atan2(dx, dz);
      if (d <= s) { n.pos.x = a.dest.x; n.pos.z = a.dest.z; a.phase = 'do'; n.facing = a.face; const g = GAIN[a.interaction]; a.anim = g ? g[3] : (SOCIAL[a.interaction]?.[0] || 'idle'); if (a.interaction === 'go_here') n.action = null; }
      else { n.pos.x += dx / d * s; n.pos.z += dz / d * s; }
      continue;
    }
    const g = GAIN[a.interaction], so = SOCIAL[a.interaction];
    const dur = g ? g[2] : so ? so[2] : 10;
    a.progress = Math.min(1, a.progress + dt / dur);
    if (g && g[0]) n.needs[g[0]] = Math.min(100, n.needs[g[0]] + g[1] * dt);
    if (so) { n.needs.social = Math.min(100, n.needs.social + 1.4 * dt); n.needs.fun = Math.min(100, n.needs.fun + 0.3 * dt); }
    if (a.progress >= 1) {
      if (so && a.target.kind === 'neighbor') { const k = relKey(n.id, a.target.id); const r = world.rels[k] || (world.rels[k] = { a: n.id < a.target.id ? n.id : a.target.id, b: n.id < a.target.id ? a.target.id : n.id, friendship: 0, romance: 0, flags: [] }); r.friendship = Math.max(-100, Math.min(100, r.friendship + so[1])); }
      if (a.interaction === 'cook_meal') { n.skills.cooking = Math.min(10, n.skills.cooking + 0.25); addMoodlet(n, { id: 'good_meal', label: 'Tasty Meal', amount: 10, until: world.t + 240 }); }
      if (a.interaction === 'take_shower') addMoodlet(n, { id: 'fresh', label: 'Squeaky Clean', amount: 8, until: world.t + 180 });
      if (a.interaction === 'sleep') addMoodlet(n, { id: 'well_rested', label: 'Well Rested', amount: 12, until: world.t + 480 });
      if (a.interaction === 'paint') { n.skills.creativity = Math.min(10, n.skills.creativity + 0.5); const w = n.wants.find((x) => x.id === 'w_paint'); if (w) { n.rewardPoints += w.points; n.wants = n.wants.filter((x) => x !== w); ev(world, 'want', n.id, `${n.first} fulfilled a want: ${w.label} (+${w.points}).`); } }
      n.action = null;
    }
  }
  for (const n of Object.values(world.neighbors)) {
    n.moodlets = n.moodlets.filter((m) => m.until > world.t);
    for (const k of NEEDS) if (n.needs[k] < 15 && !n.moodlets.some((m) => m.id === `low_${k}`)) { addMoodlet(n, { id: `low_${k}`, label: { hunger: 'Starving', energy: 'Exhausted', bladder: 'Desperate', hygiene: 'Grimy', fun: 'Bored Stiff', social: 'Lonely', comfort: 'Achy', room: 'Messy Place' }[k], amount: -15, until: world.t + 60 }); if (n.lot) ev(world, 'need', n.id, `${n.first} is ${k === 'hunger' ? 'starving' : 'struggling'}: ${k} is very low.`); }
    const avg = NEEDS.reduce((s, k) => s + n.needs[k], 0) / NEEDS.length;
    n.mood = Math.max(-100, Math.min(100, Math.round((avg - 50) * 1.6 + n.moodlets.reduce((s, m) => s + m.amount, 0))));
  }
  if (Math.floor((world.t - dt) / 1440) !== day) for (const h of Object.values(world.households)) { if (!h.lot) continue; h.bills += 180; ev(world, 'bills', null, `Bills of $180 arrived for the ${h.name} household.`); }
}
function addMoodlet(n, m) { n.moodlets = n.moodlets.filter((x) => x.id !== m.id); n.moodlets.push(m); }

function autonomy(world, n) {
  const low = NEEDS.filter((k) => k !== 'room').sort((a, b) => n.needs[a] - n.needs[b])[0];
  if (n.needs[low] > 70) { if (rand(world) < 0.02) { const L = world.lots[n.lot]; start(world, n, { interaction: 'go_here', target: { kind: 'ground', x: 2 + rand(world) * (L.w - 4), z: 2 + rand(world) * (L.d - 4) } }); n.action.auto = true; } return; }
  if (low === 'social') {
    const other = Object.values(world.neighbors).find((m) => m.id !== n.id && m.lot === n.lot && !m.away);
    if (other) { start(world, n, { interaction: 'chat', label: 'Chat', target: { kind: 'neighbor', id: other.id } }); if (n.action) n.action.auto = true; }
    return;
  }
  let best = null, bs = 0;
  for (const o of objectsOn(world, n.lot)) {
    const it = CATALOG_BY_ID[o.item]; if (!it?.ads?.[low]) continue;
    const s = it.ads[low] / (1 + Math.hypot(o.x - n.pos.x, o.z - n.pos.z) * 0.05) + rand(world) * 5;
    if (s > bs) { bs = s; best = o; }
  }
  if (!best) return;
  const it = CATALOG_BY_ID[best.item];
  const inter = it.interactions.find((i) => GAIN[i]?.[0] === low) || it.interactions[0];
  start(world, n, { interaction: inter, label: NAMES(inter), target: { kind: 'object', id: best.id } });
  if (n.action) n.action.auto = true;
}

export function placeObject(world, obj) { const id = obj.id || `o${world.nextId++}`; world.objects[id] = { ...obj, id }; return id; }
export function save(world) { return JSON.stringify(world); }
export function load(s) { return JSON.parse(s); }
