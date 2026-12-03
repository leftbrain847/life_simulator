// Core sim: determinism, save/load, clock, menus, the queue, paths and rooms.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixtureWorld, FIXTURE_CATALOG } from '../src/sim/fixtures.js';
import { createWorld, step, save, load, clockOf, interactionsFor, enqueue, cancel, queueOf, objectsOn, moodOf, needLabel, relationshipOf, householdOf, alphaOf, SIM } from '../src/sim/index.js';
import { findPathGrid } from '../vendor/world_builder/engine/household/path.js';
import { gridFor, pathBetween, roomAt, spotPoint } from '../vendor/world_builder/engine/household/grid.js';
import { rand } from '../vendor/world_builder/engine/household/rng.js';

const objOf = (world, item) => objectsOn(world, 'lot_good').find((o) => o.item === item);

test('clock: day 1 is a Monday, hours and weekdays roll', () => {
  const c = clockOf(6 * 60 + 30);
  assert.equal(c.day, 1); assert.equal(c.hour, 6); assert.equal(c.minute, 30); assert.equal(c.weekdayName, 'Monday');
  assert.equal(clockOf(1440 * 5 + 60).weekdayName, 'Saturday');
  assert.ok(clockOf(1440 * 5).weekend);
  assert.equal(clockOf(13 * 60).text, '13:00');
});

test('rng: seeded and reproducible', () => {
  const a = createWorld({ seed: 42, catalog: FIXTURE_CATALOG }), b = createWorld({ seed: 42, catalog: FIXTURE_CATALOG });
  const xs = [rand(a), rand(a), rand(a)], ys = [rand(b), rand(b), rand(b)];
  assert.deepEqual(xs, ys);
  assert.ok(xs.every((x) => x >= 0 && x < 1));
});

async function scripted(seed, chunk = 7) {
  const { world, who } = await fixtureWorld({ seed });
  const maya = who('Maya');
  const orders = [[60, 'watch_tv', 'tv_basic'], [300, 'take_shower', 'shower_stall'], [900, 'read_book', 'bookshelf']];
  let t = 0;
  for (const [at, id, item] of orders) {
    while (t < at) { step(world, chunk); t += chunk; }
    enqueue(world, maya.id, id, { kind: 'object', id: objOf(world, item).id });
  }
  while (t < 1440 * 2) { step(world, chunk); t += chunk; }
  return world;
}

test('determinism: same seed and same orders give the same world', async () => {
  const a = await scripted(5), b = await scripted(5);
  assert.equal(save(a), save(b));
  const c = await scripted(6);
  assert.notEqual(save(a), save(c));
});

test('determinism holds whatever the frame size the caller steps with', async () => {
  const a = await scripted(9, 4), b = await scripted(9, 1);
  assert.equal(a.t, b.t);
  assert.equal(JSON.stringify(a.neighbors), JSON.stringify(b.neighbors));
});

test('save/load round-trips and replays identically', async () => {
  const { world } = await fixtureWorld({ seed: 3 });
  step(world, 1440);
  const s = save(world);
  const copy = load(s);
  assert.equal(save(copy), s);
  step(world, 720); step(copy, 720);
  assert.equal(save(copy), save(world));
  assert.equal(JSON.parse(s).version, 2);
  assert.throws(() => load('{"nope":1}'), /save/);
  // a version 1 save kept the rng as a bare number: it loads and replays the same stream
  const v1 = JSON.parse(save(world));
  v1.version = 1; v1.rng = v1.rng.s;
  const old = load(JSON.stringify(v1));
  step(old, 120); step(world, 120);
  assert.equal(save(old), save(world));
});

test('events carry plain parameters; the words come from the text table', async () => {
  const { world, who } = await fixtureWorld({ seed: 5, autonomy: false });
  const { emit } = await import('../vendor/world_builder/engine/household/world.js');
  const { GAME } = await import('../vendor/world_builder/engine/household/game.js');
  const leo = who('Leo');
  const ev = emit(world, 'promotion', leo.id, { level: 2, title: 'Junior Dev', pay: 30, bonus: 240 });
  assert.equal(ev.title, 'Junior Dev');
  assert.match(ev.text, /Leo .* was promoted to Junior Dev! Now \$30\/hour, plus a \$240 bonus\./);
  assert.equal(emit(world, 'unknown_kind', leo.id, {}).text, 'unknown_kind');
  // a parameter named like an event field never replaces the sentence
  const w = emit(world, 'want', leo.id, { points: 100, goal: 'Watch TV', text: 'oops' });
  assert.match(w.text, /^Leo .*: "Watch TV" done! \+100 points$/);
  // couples who start out together already had their first kiss
  const maya = who('Maya');
  {
    const { getRel, hasFlag } = await import('../vendor/world_builder/engine/household/relationships.js');
    assert.ok(hasFlag(getRel(world, maya.id, leo.id), 'kissed'));
  }
  // another text table (the game's texts are swappable)
  const texts = GAME.texts;
  GAME.texts = { ...texts, EVENT_TEXT: { promotion: (p, h) => `${h.first(p.who)} -> ${p.title}` } };
  try {
    assert.equal(emit(world, 'promotion', leo.id, { title: 'Lead' }).text, 'Leo -> Lead');
  } finally { GAME.texts = texts; }
});

test('needs decay over time and the UI helpers read them', async () => {
  const { world, who } = await fixtureWorld({ seed: 1, autonomy: false });
  const leo = who('Leo');
  const before = { ...leo.needs };
  step(world, 60);
  assert.ok(leo.needs.hunger < before.hunger);
  assert.ok(leo.needs.bladder < before.bladder);
  assert.equal(needLabel('bladder'), 'Bladder');
  const m = moodOf(world, leo.id);
  assert.ok(typeof m.value === 'number' && m.label);
  assert.equal(householdOf(world, leo.id).name, 'Okafor');
  assert.ok(relationshipOf(world, leo.id, who('Maya').id).labels.includes('married'));
});

test('interactionsFor lists object, social, self and ground options with reasons', async () => {
  const { world, who } = await fixtureWorld({ seed: 1, autonomy: false });
  const maya = who('Maya'), iris = who('Iris');
  const fridge = interactionsFor(world, maya.id, { kind: 'object', id: objOf(world, 'fridge_basic').id }).map((e) => e.id);
  assert.deepEqual(fridge, ['grab_snack', 'have_quick_meal', 'cook_meal']);
  const stove = interactionsFor(world, iris.id, { kind: 'object', id: objOf(world, 'stove_basic').id });
  assert.ok(stove.length === 0 || stove.every((e) => e.disabled), 'a child can not cook');
  const socials = interactionsFor(world, maya.id, { kind: 'neighbor', id: iris.id }).map((e) => e.id);
  assert.ok(socials.includes('chat') && socials.includes('hug'));
  assert.ok(!socials.includes('flirt'), 'no romance with a child');
  const self = interactionsFor(world, maya.id, { kind: 'self' }).map((e) => e.id);
  assert.ok(self.includes('order_pizza'));
  const comp = interactionsFor(world, maya.id, { kind: 'object', id: objOf(world, 'computer_desktop').id });
  assert.ok(comp.some((e) => e.id === 'find_job:culinary'));
  assert.ok(comp.find((e) => e.id === 'work_from_home').disabled, 'needs a job');
  assert.deepEqual(interactionsFor(world, maya.id, { kind: 'ground', x: 10, z: 14 }).map((e) => e.id), ['go_here']);
});

test('queue: player orders run in order, can be cancelled, and take over from free will', async () => {
  const { world, who } = await fixtureWorld({ seed: 1 });
  const maya = who('Maya');
  step(world, 5);
  const tv = objOf(world, 'tv_basic').id, shelf = objOf(world, 'bookshelf').id;
  assert.ok(enqueue(world, maya.id, 'watch_tv', { kind: 'object', id: tv }).ok);
  assert.ok(enqueue(world, maya.id, 'read_book', { kind: 'object', id: shelf }).ok);
  assert.equal(enqueue(world, maya.id, 'nonsense', { kind: 'self' }).ok, false);
  step(world, 1);
  const q = queueOf(world, maya.id);
  assert.equal(q[0].id, 'watch_tv');
  assert.ok(q[0].current);
  assert.equal(q[1].id, 'read_book');
  assert.ok(cancel(world, maya.id, 1));
  assert.equal(queueOf(world, maya.id).length, 1);
  step(world, 15);
  assert.equal(maya.action?.base, 'watch_tv');
  assert.equal(maya.action.phase, 'do');
  assert.ok(cancel(world, maya.id, 0));
  assert.equal(maya.action, null);
});

test('walking: neighbors walk along paths to spots and face the object', async () => {
  const { world, who } = await fixtureWorld({ seed: 1, autonomy: false });
  const maya = who('Maya');
  step(world, 1);
  const toilet = objOf(world, 'toilet_basic');
  enqueue(world, maya.id, 'use_toilet', { kind: 'object', id: toilet.id });
  step(world, 0.5);
  assert.equal(maya.action.phase, 'walk');
  assert.equal(maya.action.anim, 'walk');
  let guard = 0;
  while (maya.action?.phase === 'walk' && guard++ < 200) step(world, 0.25);
  assert.equal(maya.action.phase, 'do');
  assert.equal(maya.action.anim, 'toilet');
  const spot = spotPoint(toilet, FIXTURE_CATALOG.find((i) => i.id === 'toilet_basic'), { x: 0.5, z: 0.45 });
  assert.ok(Math.hypot(maya.pos.x - spot.x, maya.pos.z - spot.z) < 0.01);
});

test('paths: A* goes around walls and through doors; rooms split at walls', async () => {
  const { world } = await fixtureWorld({ seed: 1 });
  const p = pathBetween(world, 'lot_good', 0, { x: 10.5, z: 15.5 }, { x: 3.5, z: 3.5 });
  assert.ok(p && p.length > 2, 'reaches the bathroom through two doors');
  const g = gridFor(world, 'lot_good', 0);
  assert.notEqual(roomAt(world, 'lot_good', 0, 3.5, 3.5).id, roomAt(world, 'lot_good', 0, 9.5, 10.5).id);
  assert.ok(roomAt(world, 'lot_good', 0, 0.5, 0.5).outdoor);
  // a sealed box is unreachable
  const box = { w: 5, d: 5, passable: (x, z) => !(x === 2 && z === 2) && !(Math.abs(x - 2) === 1 || Math.abs(z - 2) === 1) || (x === 2 && z === 2) };
  assert.equal(findPathGrid({ ...box, passable: (x, z) => (x === 2 && z === 2) || !(Math.abs(x - 2) <= 1 && Math.abs(z - 2) <= 1) }, { x: 0, z: 0 }, { x: 2, z: 2 }, { allowGoal: false }), null);
  assert.ok(g.w === 20 && g.d === 16);
});

test('after every tick prev is where the tick began, so a renderer can blend between ticks', async () => {
  const { world, who } = await fixtureWorld({ seed: 3 });
  const leo = who('Leo');
  step(world, SIM.tickMinutes); // the first tick places everyone (a jump: prev = pos, nothing to blend)
  let moved = 0;
  for (let i = 0; i < 400; i++) {
    const before = { x: leo.pos.x, z: leo.pos.z };
    step(world, SIM.tickMinutes);
    assert.deepEqual(leo.prev, before);
    if (leo.pos.x !== before.x || leo.pos.z !== before.z) moved++;
  }
  assert.ok(moved > 10, 'Leo walked somewhere');
  step(world, SIM.tickMinutes * 2.5); // whole ticks run, the half stays in world.acc
  assert.ok(Math.abs(world.acc - SIM.tickMinutes * 0.5) < 1e-6);
  assert.ok(alphaOf(world) > 0.49 && alphaOf(world) < 0.51);
});

test('one big step is the same as many single ticks (the sim layer runs the engine tick by tick)', async () => {
  const a = (await fixtureWorld({ seed: 9 })).world, b = (await fixtureWorld({ seed: 9 })).world;
  assert.equal(step(a, 180), 180 / SIM.tickMinutes);
  for (let i = 0; i < 180 / SIM.tickMinutes; i++) step(b, SIM.tickMinutes);
  assert.equal(save(a), save(b));
});
