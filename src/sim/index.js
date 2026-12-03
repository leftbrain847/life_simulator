// The Sim API (see ARCHITECTURE.md): createWorld, addHousehold, step, interactionsFor, enqueue, cancel, save, load,
// plus read helpers for the UI. Pure and deterministic: all randomness comes from world.rng.
import { SIM, NEEDS, SKILLS, AGES, WEEKDAYS } from './config.js';
import {
  createWorld as _createWorld, addHousehold as _addHousehold, attachEnv, emit, fullName, itemOf, addObject, removeObject,
  moveObject, touchLot, objectsOn, presentOn, householdOf, membersOf, lotEntry, setDefaultCatalog, makeNeighbor, SIM_ITEMS,
} from './world.js';
import { clockOf, DAY } from './clock.js';
import { decayNeeds, needLabel } from './needs.js';
import { addMoodlet, expireMoodlets, syncNeedMoodlets, computeMood, moodOf } from './mood.js';
import { INTERACTIONS, labelOf } from './interactions.js';
import {
  enqueue as _enqueue, cancel as _cancel, queueOf, describe, beginOrder, tickAction, endAction, makeOrder, makeCtx, availability, splitId,
} from './actions.js';
import { chooseAction, noteAutoFail } from './autonomy.js';
import { workTick, billsTick, careerOf, joinCareer, quitCareer, lotValue, billsAmount, nextShift } from './careers.js';
import { dailyLife, pregnancyTick, babyTick, bornInto, lifeStageInfo, growUp, moveIn } from './life.js';
import { visitorTick, maybeWalkby, arrive as visitorArrive, sendHome } from './visitors.js';
import { relationshipOf, relationshipsOf, decayRelationships, friendCount, adjustRel, getRel } from './relationships.js';
import { rollWants, morningWants, checkAspiration, aspirationOf, buyReward } from './wants.js';
import { skillLevel, skillLabel } from './skills.js';
import { gridFor, nearestOpen } from './grid.js';
import { isKind } from './objects.js';
import { SOCIALS } from '../content/socials.js';
import { CAREERS, CAREER_IDS } from '../content/careers.js';

export { SIM, NEEDS, SKILLS, AGES, WEEKDAYS, SIM_ITEMS };
export { clockOf, moodOf, needLabel, queueOf, describe, careerOf, joinCareer, quitCareer, lotValue, billsAmount, nextShift };
export { relationshipOf, relationshipsOf, friendCount, householdOf, membersOf, aspirationOf, buyReward, skillLevel, skillLabel, lifeStageInfo };
export { addObject, removeObject, moveObject, touchLot, objectsOn, presentOn, itemOf, setDefaultCatalog, fullName, growUp, moveIn };

const T = SIM.tickMinutes;

// ---------------------------------------------------------------- creation

export function createWorld(opts = {}) { return _createWorld(opts); }

export function addHousehold(world, spec) {
  const hid = _addHousehold(world, spec);
  for (const id of world.households[hid].members) {
    const nb = world.neighbors[id];
    if (nb.age === 'baby') { nb.autonomy = false; }
    rollWants(world, nb);
    checkAspiration(world, nb);
  }
  return hid;
}

export function setActiveHousehold(world, hid) {
  if (world.households[hid]) world.active = hid;
}

export function setAutonomy(world, nid, on) {
  const nb = world.neighbors[nid];
  if (nb && nb.age !== 'baby') nb.autonomy = !!on;
}

// ---------------------------------------------------------------- stepping

export function step(world, dtMinutes) {
  if (!(dtMinutes > 0)) return 0;
  world.acc += dtMinutes;
  let n = 0;
  while (world.acc >= T - 1e-9 && n < 200000) {
    world.acc -= T;
    tick(world);
    n++;
  }
  return n;
}

// how far between the last tick and the next one, for render interpolation of nb.prev -> nb.pos
export const alphaOf = (world) => Math.max(0, Math.min(1, world.acc / T));

function activeLots(world) {
  const hh = world.households[world.active];
  if (hh?.lot) return [hh.lot];
  // no active household: simulate every household lot
  return Object.values(world.households).filter((h) => h.lot && !h.ended).map((h) => h.lot);
}

function tick(world) {
  const prevT = world.t;
  world.t += T;
  world.tick++;
  const lots = activeLots(world);
  const activeHH = new Set(Object.values(world.households).filter((h) => h.lot && lots.includes(h.lot)).map((h) => h.id));
  processPending(world, prevT);
  const minuteCrossed = Math.floor(prevT) !== Math.floor(world.t);
  for (const nb of Object.values(world.neighbors)) {
    if (nb.deceased) continue;
    const mine = activeHH.has(nb.household);
    if (nb.away) { if (mine) workTick(world, nb, prevT); continue; }
    if (!nb.at || !lots.includes(nb.at)) continue;
    if (nb.needsPlacement) placeNeighbor(world, nb);
    decayNeeds(world, nb, T);
    if (nb.age === 'baby') {
      babyTick(world, nb);
      runActions(world, nb);
    } else {
      failures(world, nb);
      if (mine) { workTick(world, nb, prevT); pregnancyTick(world, nb); }
      if (nb.visit) visitorTick(world, nb);
      runActions(world, nb);
    }
    if (minuteCrossed) {
      expireMoodlets(world, nb);
      if (Math.floor(world.t) % SIM.mood.needMoodletEvery === 0) syncNeedMoodlets(world, nb);
      nb.mood = computeMood(nb);
    }
  }
  const prevH = Math.floor(prevT / 60), h = Math.floor(world.t / 60);
  if (prevH !== h) hourly(world, lots, activeHH);
  if (Math.floor(prevT / DAY) !== Math.floor(world.t / DAY)) daily(world, activeHH);
}

function runActions(world, nb) {
  let guard = 0;
  while (!nb.action && nb.queue.length && guard++ < 4) {
    const order = nb.queue.shift();
    if (!beginOrder(world, nb, order) && order.by === 'auto') noteAutoFail(world, nb, order);
  }
  if (!nb.action && !nb.queue.length && world.t >= nb.thinkAt && nb.age !== 'baby' && (nb.autonomy || nb.visit || nb.npc)) {
    const order = chooseAction(world, nb);
    if (order && !beginOrder(world, nb, order)) { noteAutoFail(world, nb, order); nb.thinkAt = world.t + 0.5; }
    else if (!order) nb.thinkAt = world.t + SIM.autonomy.thinkEveryMinutes;
  }
  if (nb.action) tickAction(world, nb, T);
}

function failures(world, nb) {
  const F = SIM.failure;
  if (nb.needs.energy <= 0 && !nb.action?.sleeping) {
    if (nb.action) endAction(world, nb, 'passed out');
    if (nb.holding) nb.holding = null;
    beginOrder(world, nb, makeOrder(world, nb, 'pass_out', { kind: 'self' }, 'auto'));
    addMoodlet(world, nb, 'passed_out');
    emit(world, 'passed_out', nb.id, `${fullName(nb)} passed out from exhaustion!`);
  }
  if (nb.needs.bladder <= 0) {
    if (nb.action && nb.action.base !== 'pass_out') endAction(world, nb, 'accident');
    nb.needs.bladder = 100;
    nb.needs.hygiene = Math.max(0, nb.needs.hygiene - F.accidentHygieneLoss);
    const x = Math.floor(nb.pos.x), z = Math.floor(nb.pos.z);
    if (!objectsOn(world, nb.at).some((o) => o.item === 'puddle' && o.x === x && o.z === z)) {
      addObject(world, { item: 'puddle', lot: nb.at, x, z, level: nb.pos.level || 0 });
    }
    addMoodlet(world, nb, 'embarrassed');
    emit(world, 'accident', nb.id, `${fullName(nb)} could not hold it and had an accident.`);
  }
  if (nb.needs.hunger < F.starvingBelow) {
    if (!nb.lastWarn.hunger) {
      nb.lastWarn.hunger = world.t;
      emit(world, 'starving', nb.id, `${fullName(nb)} is starving! Get them something to eat.`);
    }
  } else if (nb.needs.hunger > 30) nb.lastWarn.hunger = 0;
}

function hourly(world, lots, activeHH) {
  const h = Math.floor((world.t % DAY) / 60);
  for (const hid of activeHH) {
    const hh = world.households[hid];
    billsTick(world, hh);
    for (const id of hh.members) {
      const nb = world.neighbors[id];
      if (!nb || nb.deceased) continue;
      if (h === 6) morningWants(world, nb);
      else if (nb.wants.length < SIM.wants.slots && world.t >= (nb.wantRefillAt || 0)) rollWants(world, nb);
      checkAspiration(world, nb);
      if (nb.recent) for (const k of Object.keys(nb.recent)) { nb.recent[k] *= SIM.autonomy.boredomDecayPerHour; if (nb.recent[k] < 1) delete nb.recent[k]; }
      if (h === 9 && nb.retired?.pension) world.households[hid].funds += nb.retired.pension;
    }
  }
  for (const lot of lots) maybeWalkby(world, lot);
}

function daily(world, activeHH) {
  for (const hid of activeHH) {
    for (const id of [...world.households[hid].members]) dailyLife(world, world.neighbors[id]);
  }
  decayRelationships(world);
}

function processPending(world) {
  if (!world.pending.length) return;
  const due = world.pending.filter((p) => p.at <= world.t);
  if (!due.length) return;
  world.pending = world.pending.filter((p) => p.at > world.t);
  for (const p of due) {
    if (p.kind === 'pizza') deliverPizza(world, p);
    else if (p.kind === 'repair') {
      let n = 0;
      for (const o of objectsOn(world, p.lot)) if (o.state?.broken) { o.state.broken = false; n++; }
      if (n) emit(world, 'repaired', p.by, `The repair service fixed ${n} thing${n > 1 ? 's' : ''}.`);
    } else if (p.kind === 'visit') visitorArrive(world, p.who, p.lot, p.stay, p.inviter);
    else if (p.kind === 'adoption') {
      const parents = (p.parents || []).map((id) => world.neighbors[id]).filter(Boolean);
      bornInto(world, p.household, p.parents, parents[0]?.last);
    }
  }
}

function deliverPizza(world, p) {
  const entry = lotEntry(world, p.lot);
  const surfaces = objectsOn(world, p.lot).map((o) => ({ o, item: itemOf(world, o) }))
    .filter(({ o, item }) => item && (isKind(item, 'dining_table') || isKind(item, 'counter') || isKind(item, 'table')) && !o.state.fire);
  surfaces.sort((a, b) => (isKind(b.item, 'dining_table') - isKind(a.item, 'dining_table')) || (Math.hypot(a.o.x - entry.x, a.o.z - entry.z) - Math.hypot(b.o.x - entry.x, b.o.z - entry.z)));
  const s = surfaces[0];
  if (!s) { emit(world, 'pizza', p.by, 'The pizza arrived but there was nowhere to put it.'); return; }
  const prev = s.o.state.meal;
  s.o.state.meal = { servings: (prev?.servings || 0) + SIM.cooking.pizzaServings, quality: 0.78, t: world.t, by: null, name: 'Pizza' };
  emit(world, 'pizza', p.by, 'The pizza is here!', { obj: s.o.id });
}

function placeNeighbor(world, nb) {
  nb.needsPlacement = false;
  const g = gridFor(world, nb.at, 0);
  const entry = lotEntry(world, nb.at);
  const taken = (x, z) => presentOn(world, nb.at).some((o) => o.id !== nb.id && !o.needsPlacement && Math.floor(o.pos.x) === x && Math.floor(o.pos.z) === z);
  let best = null;
  for (let z = 0; z < g.d; z++) for (let x = 0; x < g.w; x++) {
    const r = g.rooms[g.room[z * g.w + x]];
    if (!g.passable(x, z) || r.outdoor || taken(x, z)) continue;
    const d = Math.hypot(x + 0.5 - entry.x, z + 0.5 - entry.z);
    if (!best || d < best.d) best = { x: x + 0.5, z: z + 0.5, d };
  }
  const p = best || nearestOpen(world, nb.at, 0, entry, taken);
  if (nb.age === 'baby') { nb.pos = { x: p.x, z: p.z, level: 0 }; bornPlace(world, nb); }
  else nb.pos = { x: p.x, z: p.z, level: 0 };
  nb.prev = { x: nb.pos.x, z: nb.pos.z };
}

function bornPlace(world, nb) {
  // a baby in a starting household goes to a crib if there is one
  const crib = objectsOn(world, nb.at).find((o) => isKind(itemOf(world, o), 'crib') && !Object.values(world.neighbors).some((n) => n.crib === o.id));
  if (crib) {
    const item = itemOf(world, crib);
    nb.crib = crib.id;
    nb.pos = { x: crib.x + (crib.rot % 2 ? item.footprint[1] : item.footprint[0]) / 2, z: crib.z + (crib.rot % 2 ? item.footprint[0] : item.footprint[1]) / 2, level: 0 };
  }
}

// ---------------------------------------------------------------- menus

const HIDE_REASONS = new Set(['Not appropriate', 'Not a guest', 'Already know each other', 'Nothing to apologize for', 'No need', 'Already live together', 'Only for babies', 'Too young']);

function entry(world, nb, id, target, def, arg = null) {
  const order = { id: arg != null ? `${def.id}:${arg}` : def.id, base: def.id, arg, target, by: 'player' };
  const ctx = makeCtx(world, nb, order);
  const reason = availability(def, ctx);
  const out = { id: order.id, label: labelOf(def, ctx), category: def.category };
  if (reason) out.disabled = reason;
  if (def.id === 'grab_snack') out.cost = SIM.cooking.snackCost;
  if (def.id === 'order_pizza') out.cost = SIM.cooking.pizzaCost;
  if (def.id === 'call_repair') out.cost = SIM.objects.repairCost;
  if (def.id === 'cook_meal' || def.id === 'prep_food') out.cost = SIM.cooking.mealCostPerServing * Math.max(2, presentOn(world, nb.at).filter((n) => n.household === nb.household).length);
  if (def.id === 'pay_bills') out.cost = world.households[nb.household]?.bills || 0;
  return out;
}

function withVariants(world, nb, def, target) {
  if (!def.variants) return [entry(world, nb, def.id, target, def)];
  const ctx = makeCtx(world, nb, { id: def.id, base: def.id, target, by: 'player' });
  const vs = def.variants(ctx);
  if (!vs.length) return [entry(world, nb, def.id, target, def)];
  return vs.map((v) => entry(world, nb, def.id, target, def, v));
}

// what the actor can do with a target: [{ id, label, cost?, disabled?, category }]
export function interactionsFor(world, actorId, target) {
  const nb = world.neighbors[actorId];
  if (!nb || !target || nb.deceased || nb.age === 'baby') return [];
  const out = [];
  if (target.kind === 'object') {
    const obj = world.objects[target.id];
    const item = obj && itemOf(world, obj);
    if (!item) return [];
    const ids = [...(item.interactions || [])];
    for (const id of ['grab_plate', 'clean', 'repair', 'extinguish']) if (INTERACTIONS[id].applies(obj, world) && !ids.includes(id)) ids.unshift(id);
    if (obj.state?.fire) ids.splice(0, ids.length, 'extinguish');
    for (const id of ids) {
      const def = INTERACTIONS[id];
      if (!def || def.hidden) continue;
      if (id === 'eat') { out.push(entry(world, nb, id, { kind: 'self' }, def)); continue; }
      if (id === 'find_job' || id === 'read_book') out.push(...withVariants(world, nb, def, target));
      else out.push(entry(world, nb, id, target, def));
    }
    if (item.interactions?.includes('work_from_home') || isKind(item, 'computer')) {
      if (!ids.includes('find_job')) out.push(...withVariants(world, nb, INTERACTIONS.find_job, target));
    }
    return out.filter((e) => !(e.disabled && HIDE_REASONS.has(e.disabled)));
  }
  if (target.kind === 'neighbor' && target.id !== actorId) {
    const other = world.neighbors[target.id];
    if (!other) return [];
    if (other.age === 'baby') {
      for (const id of ['feed_baby', 'change_diaper', 'play_with_baby']) out.push(entry(world, nb, id, target, INTERACTIONS[id]));
    } else {
      for (const id of Object.keys(SOCIALS)) out.push(entry(world, nb, id, target, INTERACTIONS[id]));
    }
    return out.filter((e) => !(e.disabled && HIDE_REASONS.has(e.disabled)));
  }
  if (target.kind === 'ground') return [entry(world, nb, 'go_here', target, INTERACTIONS.go_here)];
  // self / phone
  for (const def of Object.values(INTERACTIONS)) {
    if (def.hidden || !def.on) continue;
    const ons = String(def.on).split('|');
    if (!ons.includes('self') && def.on !== 'any') continue;
    if (def.id === 'eat' && nb.holding?.kind !== 'meal') continue;
    out.push(...withVariants(world, nb, def, { kind: 'self' }));
  }
  return out.filter((e) => !(e.disabled && HIDE_REASONS.has(e.disabled)));
}

export function enqueue(world, actorId, interactionId, target, opts) { return _enqueue(world, actorId, interactionId, target, opts); }
export function cancel(world, actorId, index) { return _cancel(world, actorId, index); }

// ---------------------------------------------------------------- save / load

export function save(world) {
  return JSON.stringify(world);
}

export function load(str, opts = {}) {
  const world = typeof str === 'string' ? JSON.parse(str) : JSON.parse(JSON.stringify(str));
  if (!world || typeof world !== 'object' || world.version == null) throw new Error('Not a Neighborhood save');
  migrate(world);
  attachEnv(world, opts);
  return world;
}

function migrate(world) {
  if (world.version > SIM.version) throw new Error(`Save is from a newer version (${world.version})`);
  // version 1 is current; future migrations go here
  world.version = SIM.version;
  world.pending = world.pending || [];
  world.layoutRev = world.layoutRev || {};
}

// ---------------------------------------------------------------- read helpers for the UI

export function neighborView(world, nid) {
  const nb = world.neighbors[nid];
  if (!nb) return null;
  return {
    id: nb.id, name: fullName(nb), first: nb.first, age: nb.age, life: lifeStageInfo(nb), traits: nb.traits, aspiration: nb.aspiration,
    needs: Object.fromEntries(NEEDS.map((n) => [n, Math.round(nb.needs[n])])),
    mood: moodOf(world, nid), skills: Object.fromEntries(SKILLS.map((s) => [s, Math.round(nb.skills[s] * 100) / 100])),
    career: careerOf(world, nid), school: nb.school ? { grade: nb.school.grade, homework: nb.school.homework && !nb.school.homeworkDone } : null,
    doing: describe(world, nid), queue: queueOf(world, nid), away: nb.away, holding: nb.holding, pregnant: !!nb.pregnant,
    wants: nb.wants.map((w) => ({ id: w.id, text: w.text, points: w.points })), points: nb.points,
  };
}

export { CAREERS, CAREER_IDS, SOCIALS, splitId, adjustRel, getRel, makeNeighbor, sendHome, visitorArrive as arriveVisitor };
