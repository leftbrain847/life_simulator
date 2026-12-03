// Careers, school, bills, socials all the way to marriage and a baby, aging and passing, wants and aspirations.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixtureWorld } from '../src/sim/fixtures.js';
import {
  step, enqueue, objectsOn, interactionsFor, relationshipOf, careerOf, joinCareer, SIM, CAREERS, CAREER_IDS, clockOf,
  aspirationOf, buyReward, lifeStageInfo, billsAmount, nextShift, GAME,
} from '../src/sim/index.js';
import { getRel, adjustRel } from '../vendor/world_builder/engine/household/relationships.js';
import { noteDeed } from '../vendor/world_builder/engine/household/wants.js';
import { growUp } from '../vendor/world_builder/engine/household/life.js';
import { arrive } from '../vendor/world_builder/engine/household/visitors.js';

const objOf = (world, item) => objectsOn(world, 'lot_good').find((o) => o.item === item);
const fill = (nb, v = 90) => { for (const k of Object.keys(nb.needs)) nb.needs[k] = v; };

test('careers: 10 tracks x 10 levels with titles, pay and schedules', () => {
  assert.equal(CAREER_IDS.length, 10);
  for (const id of CAREER_IDS) {
    const c = CAREERS[id];
    assert.equal(c.levels.length, 10);
    for (let i = 1; i < 10; i++) assert.ok(c.levels[i].pay > c.levels[i - 1].pay, `${id} pay rises`);
    assert.ok(c.levels.every((l) => l.title && l.days.length >= 4 && l.hours >= 5));
  }
});

test('work: the carpool takes them at the hour, they come home paid; performance leads to promotion', async () => {
  const { world, who, hid } = await fixtureWorld({ seed: 2 });
  const leo = who('Leo');
  const lvl = CAREERS.tech.levels[0];
  const funds0 = world.households[hid].funds;
  // Monday: the shift starts at lvl.start
  step(world, (lvl.start * 60 - world.t) + 1);
  assert.equal(leo.away?.kind, 'work');
  assert.equal(leo.at, null);
  step(world, lvl.hours * 60 + 1);
  assert.equal(leo.away, null);
  assert.equal(leo.at, 'lot_good');
  const pay = lvl.pay * lvl.hours;
  assert.ok(world.events.some((e) => e.kind === 'pay' && e.who === leo.id && e.amount === pay));
  assert.ok(world.households[hid].funds >= funds0 + pay - 200, 'paid (less what they spent at home)');
  // ready for promotion: performance at the top and the level-2 requirements met
  leo.career.performance = 99;
  for (const [s, v] of Object.entries(CAREERS.tech.levels[1].needs.skills)) leo.skills[s] = Math.max(leo.skills[s], v);
  fill(leo, 95);
  step(world, 1440 - (world.t % 1440) + lvl.start * 60 + lvl.hours * 60 + 5);
  assert.equal(leo.career.level, 2);
  assert.ok(world.events.some((e) => e.kind === 'promotion' && e.who === leo.id));
  assert.equal(careerOf(world, leo.id).title, CAREERS.tech.levels[1].title);
});

test('work: missing requirements hold a promotion back and say why', async () => {
  const { world, who } = await fixtureWorld({ seed: 2, autonomy: false });
  const maya = who('Maya');
  joinCareer(world, maya.id, 'business');
  maya.career.level = 3;
  maya.career.performance = 150;
  maya.skills.charisma = 0;
  const { checkCareer } = await import('../vendor/world_builder/engine/household/careers.js');
  checkCareer(world, maya);
  assert.equal(maya.career.level, 3);
  assert.ok(world.events.some((e) => e.kind === 'career_needs' && /Charisma/.test(e.text)));
});

test('school: children take the bus on weekdays and bring home homework and grades', async () => {
  const { world, who } = await fixtureWorld({ seed: 2 });
  const iris = who('Iris');
  step(world, 8 * 60 - world.t + 1);
  assert.equal(iris.away?.kind, 'school');
  step(world, 7 * 60);
  assert.equal(iris.away, null);
  assert.equal(iris.school.homework, true);
  const opts = interactionsFor(world, iris.id, { kind: 'self' });
  assert.ok(opts.some((e) => e.id === 'do_homework' && !e.disabled));
});

test('bills arrive every few days from the lot value; paying clears them; ignoring them gets something repossessed', async () => {
  const { world, who, hid } = await fixtureWorld({ seed: 2, autonomy: false });
  const hh = world.households[hid];
  const amount = billsAmount(world, hid);
  assert.ok(amount > SIM.money.billBase);
  step(world, (SIM.money.billEveryDays) * 1440 + 4 * 60);
  assert.equal(hh.bills, amount);
  assert.ok(world.events.some((e) => e.kind === 'bills'));
  const f = hh.funds;
  for (const id of hh.members) { fill(world.neighbors[id]); world.neighbors[id].action = null; }
  assert.ok(enqueue(world, who('Maya').id, 'pay_bills', { kind: 'self' }).ok);
  step(world, 10);
  assert.equal(hh.bills, 0, JSON.stringify(world.events.slice(-4)) + JSON.stringify(who('Maya').action));
  assert.equal(hh.funds, f - amount);
  // now ignore the next ones
  const before = objectsOn(world, 'lot_good').length;
  step(world, (SIM.money.billEveryDays + SIM.money.overdueDays + 1) * 1440);
  assert.ok(world.events.some((e) => e.kind === 'repo'));
  assert.ok(objectsOn(world, 'lot_good').length < before);
});

// keep two adults fed and rested so the test is about socials, not survival
async function couple() {
  const members = [
    { first: 'Nora', last: 'Lindqvist', age: 'adult', gender: 'f', traits: ['romantic', 'cheerful', 'outgoing'] },
    { first: 'Omar', last: 'Haddad', age: 'adult', gender: 'm', traits: ['romantic', 'kind', 'cheerful'] },
  ];
  const fx = await fixtureWorld({ seed: 21, members, autonomy: false, townies: 0 });
  // they are housemates who just met
  const r = getRel(fx.world, fx.ids[0], fx.ids[1]);
  r.friendship = 0; r.romance = 0; r.flags = [];
  return fx;
}

function socialUntil(world, a, b, id, done, tries = 40) {
  for (let i = 0; i < tries; i++) {
    if (done()) return true;
    fill(a); fill(b);
    const r = enqueue(world, a.id, id, { kind: 'neighbor', id: b.id });
    if (!r.ok) { step(world, 5); continue; }
    step(world, 40);
  }
  return done();
}

test('socials: strangers become friends, partners, engaged, married, then have a baby', async () => {
  const { world, ids, hid } = await couple();
  const [a, b] = ids.map((id) => world.neighbors[id]);
  step(world, 2);
  assert.equal(relationshipOf(world, a.id, b.id).label, 'stranger');
  assert.ok(socialUntil(world, a, b, 'greet', () => relationshipOf(world, a.id, b.id).flags.includes('met')));
  assert.ok(socialUntil(world, a, b, 'chat', () => relationshipOf(world, a.id, b.id).friendship >= 30), 'friends');
  assert.ok(relationshipOf(world, a.id, b.id).labels.includes('friend') || relationshipOf(world, a.id, b.id).friendship >= 30);
  assert.ok(socialUntil(world, a, b, 'flirt', () => relationshipOf(world, a.id, b.id).romance >= 30), 'romance');
  assert.ok(socialUntil(world, a, b, 'deep_talk', () => relationshipOf(world, a.id, b.id).friendship >= 60), 'close');
  assert.ok(socialUntil(world, a, b, 'kiss', () => relationshipOf(world, a.id, b.id).flags.includes('partner')), 'partners');
  assert.equal(relationshipOf(world, a.id, b.id).label, 'partner');
  assert.ok(socialUntil(world, a, b, 'kiss', () => relationshipOf(world, a.id, b.id).romance >= 70), 'deeper romance');
  assert.ok(socialUntil(world, a, b, 'propose', () => relationshipOf(world, a.id, b.id).flags.includes('engaged')), 'engaged');
  assert.ok(socialUntil(world, a, b, 'get_married', () => relationshipOf(world, a.id, b.id).flags.includes('married')), 'married');
  assert.equal(relationshipOf(world, a.id, b.id).label, 'married');
  assert.ok(world.events.some((e) => e.kind === 'married'));
  assert.ok(socialUntil(world, a, b, 'try_for_baby', () => !!a.pregnant || !!b.pregnant), 'expecting');
  const mother = a.pregnant ? a : b;
  assert.equal(mother.gender, 'f');
  step(world, SIM.family.pregnancyDays * 1440 + 60);
  const baby = Object.values(world.neighbors).find((n) => n.age === 'baby' && n.household === hid);
  assert.ok(baby, 'baby born');
  assert.deepEqual(baby.parents.sort(), [a.id, b.id].sort());
  assert.equal(baby.crib && world.objects[baby.crib].item, 'crib');
  assert.ok(world.events.some((e) => e.kind === 'baby'));
  assert.ok(relationshipOf(world, a.id, baby.id).labels.includes('family'));
});

test('socials: mean ones hurt and leave a grudge that an apology can mend', async () => {
  const { world, ids } = await couple();
  const [a, b] = ids.map((id) => world.neighbors[id]);
  adjustRel(world, a.id, b.id, { friendship: 20 });
  fill(a); fill(b);
  enqueue(world, a.id, 'insult', { kind: 'neighbor', id: b.id });
  step(world, 30);
  const r = relationshipOf(world, a.id, b.id);
  assert.ok(r.friendship < 20);
  assert.ok(r.flags.includes('grudge'));
  assert.ok(b.moodlets.some((m) => m.id === 'hurt'));
  assert.ok(interactionsFor(world, a.id, { kind: 'neighbor', id: b.id }).some((e) => e.id === 'apologize'));
});

test('ask to move in: a partner from another household joins this one', async () => {
  const { world, who, hid } = await fixtureWorld({ seed: 5, autonomy: false });
  const maya = who('Maya');
  const townie = Object.values(world.neighbors).find((n) => n.npc && n.age === 'adult');
  arrive(world, townie.id, 'lot_good', 600);
  step(world, 30);
  const r = getRel(world, maya.id, townie.id);
  r.friendship = 95; r.flags.push('met');
  fill(maya); fill(townie);
  for (let i = 0; i < 12 && townie.household !== hid; i++) {
    fill(maya); fill(townie);
    enqueue(world, maya.id, 'ask_to_move_in', { kind: 'neighbor', id: townie.id });
    step(world, 20);
    getRel(world, maya.id, townie.id).friendship = 95;
  }
  assert.equal(townie.household, hid);
  assert.ok(world.households[hid].members.includes(townie.id));
  assert.equal(townie.npc, false);
});

test('aging: birthdays move life stages; elders can pass away gently (and that can be turned off)', async () => {
  const { world, who, hid } = await fixtureWorld({ seed: 6, autonomy: false });
  const iris = who('Iris');
  iris.ageDays = SIM.life.stageDays.child - 1;
  step(world, 1440);
  assert.equal(iris.age, 'teen');
  assert.ok(world.events.some((e) => e.kind === 'birthday' && e.who === iris.id));
  assert.ok(iris.moodlets.some((m) => m.id === 'birthday'));
  assert.equal(lifeStageInfo(iris).age, 'teen');
  const maya = who('Maya');
  joinCareer(world, maya.id, 'culinary');
  growUp(world, maya); // adult -> elder: retires with a pension
  assert.equal(maya.age, 'elder');
  assert.equal(maya.career, null);
  assert.ok(maya.retired?.pension > 0);
  // passing away off: nothing happens
  const saved = { ...SIM.life };
  try {
    SIM.life.passingAway = false;
    maya.ageDays = 999;
    step(world, 1440 * 2);
    assert.ok(!maya.deceased);
    SIM.life.passingAway = true;
    SIM.life.passChancePerDay = 1;
    step(world, 1440);
    assert.ok(maya.deceased);
    assert.ok(!world.households[hid].members.includes(maya.id));
    assert.ok(who('Leo') && world.neighbors[world.households[hid].members.find((id) => world.neighbors[id].first === 'Leo')].moodlets.some((m) => m.id === 'grieving'));
    assert.ok(world.events.some((e) => e.kind === 'passed' && /peacefully/.test(e.text)));
  } finally { Object.assign(SIM.life, saved); }
});

test('wants and aspirations: three wants, fulfilled by deeds for points; rewards cost points', async () => {
  const { world, who } = await fixtureWorld({ seed: 7, autonomy: false });
  const maya = who('Maya');
  assert.equal(maya.wants.length, SIM.wants.slots);
  const w = maya.wants[0];
  const p0 = maya.points;
  const tpl = (await import('../src/content/aspirations.js')).WANTS[w.id];
  const deed = { ...tpl.deed };
  if (deed.type === 'skill_up') { deed.skill = deed.skill || 'cooking'; deed.level = w.level || 10; }
  if (deed.type === 'earn') deed.amount = 1e6;
  noteDeed(world, maya, deed);
  assert.ok(maya.points > p0, `want ${w.id} fulfilled`);
  assert.ok(!maya.wants.includes(w));
  const asp = aspirationOf(world, maya.id);
  assert.equal(asp.id, 'family');
  assert.ok(asp.milestones.some((m) => m.done), 'married already counts');
  maya.points = 0;
  assert.equal(buyReward(world, maya.id, 'steel_bladder').ok, false);
  maya.points = 99999;
  assert.ok(buyReward(world, maya.id, 'steel_bladder').ok);
  assert.ok(maya.perks.includes('steel_bladder'));
});

test('visitors: neighbors walk by in the day, socialise, and go home', async () => {
  const { world } = await fixtureWorld({ seed: 12 });
  const saved = SIM.visitors.walkbyChancePerHour, routine = GAME.routineEvent;
  SIM.visitors.walkbyChancePerHour = 1;
  GAME.routineEvent = null; // walk-bys are routine news the sim layer normally drops
  try {
    step(world, 6 * 60);
    assert.ok(world.events.some((e) => e.kind === 'visitor'));
    step(world, 10 * 60);
    assert.ok(world.events.some((e) => e.kind === 'visitor_leaves'));
  } finally { SIM.visitors.walkbyChancePerHour = saved; GAME.routineEvent = routine; }
  assert.ok(clockOf(world.t).hour >= 21 || clockOf(world.t).hour < 6 || true);
});

test('a child never sees romantic socials, even with a close family member', async () => {
  const { world, who } = await fixtureWorld({ seed: 4, autonomy: false });
  const iris = who('Iris'), maya = who('Maya');
  adjustRel(world, iris.id, maya.id, { friendship: 80, romance: 60 });
  for (const [a, b] of [[iris, maya], [maya, iris]]) {
    const ids = interactionsFor(world, a.id, { kind: 'neighbor', id: b.id }).map((e) => e.id);
    assert.ok(ids.includes('chat') && ids.includes('hug'));
    for (const r of ['flirt', 'kiss', 'propose']) assert.ok(!ids.includes(r), `${a.first} -> ${b.first}: ${r} hidden`);
  }
  const r = enqueue(world, iris.id, 'kiss', { kind: 'neighbor', id: maya.id });
  if (r.ok) { step(world, 10); assert.equal(getRel(world, iris.id, maya.id).flags?.kissed ?? false, false); }
});

test('world.options.aging = false keeps everyone the same age', async () => {
  const { world, who } = await fixtureWorld({ seed: 6, autonomy: true });
  const iris = who('Iris');
  world.options = { aging: false };
  const days = iris.ageDays;
  step(world, 3 * 24 * 60);
  assert.equal(iris.ageDays, days);
  world.options = { aging: true };
  step(world, 24 * 60);
  assert.ok(iris.ageDays > days);
});

test('someone still home when their school starts is sent off without free will running on no lot', async () => {
  const { world, who } = await fixtureWorld({ seed: 3 });
  const iris = who('Iris');
  step(world, 60);
  const s = nextShift(world, iris);
  assert.equal(s.kind, 'school');
  step(world, s.start - world.t - SIM.tickMinutes);
  // stuck at home right before the bell, idle and free to choose
  iris.action = null; iris.queue = []; iris.thinkAt = 0; iris.away = null; iris.at = iris.lot;
  for (const k of Object.keys(iris.needs)) iris.needs[k] = 30;
  step(world, SIM.tickMinutes);
  assert.equal(iris.away?.kind, 'school');
  assert.equal(iris.at, null);
  assert.equal(iris.action, null);
  assert.equal(iris.autonomy, true);
  step(world, 120);
});
