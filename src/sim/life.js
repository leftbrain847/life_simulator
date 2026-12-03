// Life: birthdays and life stages, pregnancy and babies, moving in, and (gently) passing away.
import { SIM, AGES } from './config.js';
import { DAY } from './clock.js';
import { rand, chance } from './rng.js';
import { emit, fullName, makeNeighbor, presentOn, itemOf, objectsOn, traitsOf } from './world.js';
import { addMoodlet, removeMoodlet, hasMoodlet } from './mood.js';
import { getRel, setFlag, adjustRel, relationshipsOf, partnerOf } from './relationships.js';
import { isKind } from './objects.js';
import { spotsOf, spotPoint, nearestOpen, spotFacing } from './grid.js';
import { retire } from './careers.js';
import { endAction } from './actions.js';
import { rollWants } from './wants.js';
import { TRAIT_IDS, traitsCompatible } from '../content/traits.js';
import { babySleep } from './interactions.js';

const NEXT = { baby: 'child', child: 'teen', teen: 'adult', adult: 'elder' };
const STAGE_NAME = { baby: 'baby', child: 'child', teen: 'teenager', adult: 'adult', elder: 'elder' };

export function lifeStageInfo(nb) {
  const len = SIM.life.stageDays[nb.age];
  return { age: nb.age, label: STAGE_NAME[nb.age], day: nb.ageDays, of: len, next: NEXT[nb.age] || null, daysLeft: Math.max(0, len - nb.ageDays) };
}

// at midnight, for each member of the active household
export function dailyLife(world, nb) {
  if (nb.deceased) return;
  if (!SIM.life.aging) return;
  nb.ageDays++;
  const len = SIM.life.stageDays[nb.age];
  if (nb.age !== 'elder' && nb.ageDays >= len) return growUp(world, nb);
  if (nb.age === 'elder' && SIM.life.passingAway && nb.ageDays >= len && chance(world, SIM.life.passChancePerDay)) passAway(world, nb);
}

export function growUp(world, nb) {
  const from = nb.age;
  const to = NEXT[from];
  if (!to) return;
  nb.age = to;
  nb.ageDays = 0;
  if (nb.action) endAction(world, nb, 'birthday');
  addMoodlet(world, nb, 'birthday');
  if (from === 'baby') {
    nb.autonomy = true;
    nb.needs.bladder = 80;
    nb.school = { perf: 20, homework: false, homeworkDone: false, grade: 'B' };
    // step out of the crib
    nb.pos = { ...nb.pos, ...nearestOpen(world, nb.at || nb.lot, 0, nb.pos) };
    nb.crib = null;
    while (nb.traits.length < 2) addRandomTrait(world, nb);
    rollWants(world, nb);
  }
  if (to === 'teen') { while (nb.traits.length < 3) addRandomTrait(world, nb); }
  if (to === 'adult') nb.school = null;
  if (to === 'elder') retire(world, nb);
  emit(world, 'birthday', nb.id, `Happy birthday! ${fullName(nb)} grew up into ${to === 'adult' || to === 'elder' ? 'an' : 'a'} ${STAGE_NAME[to]}.`, { age: to });
}

function addRandomTrait(world, nb) {
  for (let i = 0; i < 30; i++) {
    const t = TRAIT_IDS[Math.floor(rand(world) * TRAIT_IDS.length)];
    if (!nb.traits.includes(t) && traitsCompatible([...nb.traits, t])) { nb.traits.push(t); return; }
  }
}

export function passAway(world, nb) {
  if (nb.action) endAction(world, nb, 'passed');
  nb.deceased = { t: world.t, age: nb.age };
  const hh = world.households[nb.household];
  if (hh) hh.members = hh.members.filter((m) => m !== nb.id);
  nb.at = null;
  nb.queue = [];
  emit(world, 'passed', nb.id, `${fullName(nb)} passed away peacefully, after a long and full life.`, { household: nb.household });
  // the people who loved them grieve
  for (const r of relationshipsOf(world, nb.id)) {
    const o = world.neighbors[r.other];
    if (!o || o.deceased) continue;
    if (o.household === nb.household || r.friendship >= 50 || r.flags.includes('partner')) {
      addMoodlet(world, o, 'grieving', { minutes: SIM.life.grievingDays * DAY });
    }
  }
}

// ---------------------------------------------------------------- moving in

export function moveIn(world, nid, hid) {
  const nb = world.neighbors[nid];
  const to = world.households[hid];
  if (!nb || !to || nb.household === hid) return false;
  const from = world.households[nb.household];
  if (from) {
    from.members = from.members.filter((m) => m !== nid);
    if (!from.townies && !from.members.length) {
      to.funds += from.funds;
      emit(world, 'household', null, `The ${from.name} household moved in with the ${to.name}s, bringing $${from.funds}.`);
      from.funds = 0;
      from.ended = true;
    }
  }
  nb.household = hid;
  nb.lot = to.lot;
  nb.visit = null;
  nb.npc = false;
  to.members.push(nid);
  if (!nb.wants.length) rollWants(world, nb);
  emit(world, 'moved_in', nid, `${fullName(nb)} moved in with the ${to.name} household.`, { household: hid });
  return true;
}

// ---------------------------------------------------------------- babies

export function conceive(world, a, b) {
  const carrier = a.gender === 'f' ? a : b.gender === 'f' ? b : null;
  const due = world.t + SIM.family.pregnancyDays * DAY;
  if (carrier) {
    carrier.pregnant = { since: world.t, due, partner: carrier === a ? b.id : a.id };
    addMoodlet(world, carrier, 'expecting', { minutes: SIM.family.pregnancyDays * DAY });
    emit(world, 'pregnant', carrier.id, `${fullName(carrier)} is expecting a baby!`, { with: carrier.pregnant.partner });
  } else {
    // no one can carry: a baby joins by adoption after the same wait
    world.pending.push({ at: due, kind: 'adoption', household: a.household, parents: [a.id, b.id] });
    for (const x of [a, b]) addMoodlet(world, x, 'expecting', { minutes: SIM.family.pregnancyDays * DAY });
    emit(world, 'pregnant', a.id, `${a.first} and ${b.first} are adopting a baby! The baby arrives in ${SIM.family.pregnancyDays} days.`, { with: b.id });
  }
}

// each tick for pregnant neighbors
export function pregnancyTick(world, nb) {
  if (!nb.pregnant || world.t < nb.pregnant.due) return;
  const partner = world.neighbors[nb.pregnant.partner];
  nb.pregnant = null;
  removeMoodlet(nb, 'expecting');
  bornInto(world, nb.household, [nb.id, partner?.id].filter(Boolean), nb.last);
}

export function bornInto(world, hid, parentIds, last) {
  const hh = world.households[hid];
  if (!hh || hh.members.length >= SIM.social.householdMax) return null;
  const parents = parentIds.map((id) => world.neighbors[id]).filter(Boolean);
  // inherit one trait from a parent, maybe
  const inherited = parents.flatMap((p) => p.traits);
  const traits = [];
  if (inherited.length && chance(world, 0.7)) traits.push(inherited[Math.floor(rand(world) * inherited.length)]);
  const baby = makeNeighbor(world, { age: 'baby', last: last || parents[0]?.last, traits, parents: parentIds, needs: { hunger: 70, energy: 70, bladder: 100, hygiene: 90, fun: 70, social: 70, comfort: 80, room: 60 } }, hid);
  baby.autonomy = false;
  hh.members.push(baby.id);
  baby.lot = hh.lot;
  baby.at = hh.lot;
  for (const id of hh.members) {
    if (id === baby.id) continue;
    const r = getRel(world, id, baby.id);
    setFlag(r, 'met'); setFlag(r, 'family');
    r.friendship = parentIds.includes(id) ? 50 : 30;
    const m = world.neighbors[id];
    if (m && !m.deceased) addMoodlet(world, m, 'new_baby');
  }
  placeBaby(world, baby, parents[0]);
  emit(world, 'baby', baby.id, `Welcome, baby ${baby.first} ${baby.last}! ${parents.map((p) => p.first).join(' and ')} have a new ${baby.gender === 'f' ? 'daughter' : baby.gender === 'm' ? 'son' : 'child'}.`, { parents: parentIds });
  for (const p of parents) p.stats.babies = (p.stats.babies || 0) + 1;
  return baby.id;
}

export function placeBaby(world, baby, near) {
  const lotId = baby.at || baby.lot;
  if (!lotId || !world.lots[lotId]) return;
  const taken = new Set(Object.values(world.neighbors).filter((n) => n.age === 'baby' && n.crib && !n.deceased && n.id !== baby.id).map((n) => n.crib));
  const crib = objectsOn(world, lotId).find((o) => isKind(itemOf(world, o), 'crib') && !taken.has(o.id));
  if (crib) {
    const item = itemOf(world, crib);
    const spot = spotsOf(item).find((s) => s.x > 0 && s.z > 0 && s.x < item.footprint[0] && s.z < item.footprint[1]) || { x: item.footprint[0] / 2, z: item.footprint[1] / 2 };
    const p = spotPoint(crib, item, spot);
    baby.crib = crib.id;
    baby.pos = { x: p.x, z: p.z, level: crib.level || 0 };
    baby.facing = spotFacing(crib, item, spot);
  } else {
    baby.crib = null;
    const p = nearestOpen(world, lotId, 0, near?.pos || { x: 1, z: 1 });
    baby.pos = { x: p.x, z: p.z, level: 0 };
    emit(world, 'crib', baby.id, `Baby ${baby.first} needs a crib.`);
  }
  baby.prev = { x: baby.pos.x, z: baby.pos.z };
}

// babies do not move: they sleep when tired, cry when a need is low; adults come to help
export function babyTick(world, baby) {
  if (!baby.crib || !world.objects[baby.crib]) {
    if (baby.crib) placeBaby(world, baby, null);
  }
  const low = ['hunger', 'hygiene', 'fun', 'social', 'energy'].filter((n) => baby.needs[n] < SIM.family.babyCareLowBelow);
  if (baby.action?.base === 'baby_sleep') return;
  if (baby.needs.energy < 22 && baby.crib) { babySleep(world, baby); return; }
  if (low.length && (!baby.action || baby.action.base !== 'baby_cry') && !baby.queue.length) {
    baby.queue.push({ uid: world.nextId++, id: 'baby_cry', base: 'baby_cry', target: { kind: 'self' }, by: 'auto' });
    if (!baby.lastWarn.cry || world.t - baby.lastWarn.cry > 240) {
      baby.lastWarn.cry = world.t;
      emit(world, 'baby_needs', baby.id, `Baby ${baby.first} is crying: ${low.join(', ')}.`, { needs: low });
    }
  }
  const crying = baby.action?.base === 'baby_cry';
  for (const o of presentOn(world, baby.at)) {
    if (o.household !== baby.household || o.id === baby.id) continue;
    if (crying) addMoodlet(world, o, 'baby_crying', { minutes: 15 });
  }
}

export { AGES, partnerOf, traitsOf, adjustRel, hasMoodlet };
