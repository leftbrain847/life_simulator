// Failure states and free will choosing the obviously right object.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixtureWorld } from '../src/sim/fixtures.js';
import { step, objectsOn, interactionsFor, enqueue, moodOf, SIM, itemOf } from '../src/sim/index.js';
import { chooseAction, scoreOptions } from '../vendor/world_builder/engine/household/autonomy.js';
import { startFire } from '../src/game/interactions.js';
import { isKind } from '../vendor/world_builder/engine/household/objects.js';

const objOf = (world, item) => objectsOn(world, 'lot_good').find((o) => o.item === item);
const fill = (nb, v = 95) => { for (const k of Object.keys(nb.needs)) nb.needs[k] = v; };

test('energy at zero: passes out on the floor, wakes up sore', async () => {
  const { world, who } = await fixtureWorld({ seed: 2, autonomy: false });
  const leo = who('Leo');
  step(world, 1);
  leo.needs.energy = 0.01;
  step(world, 1);
  assert.equal(leo.action?.base, 'pass_out');
  assert.equal(leo.action.anim, 'sleep');
  assert.ok(leo.moodlets.some((m) => m.id === 'passed_out'));
  assert.ok(world.events.some((e) => e.kind === 'passed_out' && e.who === leo.id));
  assert.equal(enqueue(world, leo.id, 'watch_tv', { kind: 'object', id: objOf(world, 'tv_basic').id }).ok, true);
  step(world, 5);
  assert.equal(leo.action?.base, 'pass_out', 'nobody can wake them with an order');
  step(world, SIM.failure.passOutMinutes + 5);
  assert.ok(leo.needs.energy > 20);
});

test('bladder at zero: an accident leaves a puddle and an embarrassed neighbor; mopping removes it', async () => {
  const { world, who } = await fixtureWorld({ seed: 2, autonomy: false });
  const maya = who('Maya');
  step(world, 1);
  maya.needs.bladder = 0.01;
  const hyg = maya.needs.hygiene;
  step(world, 1);
  const puddle = objectsOn(world, 'lot_good').find((o) => o.item === 'puddle');
  assert.ok(puddle, 'puddle object');
  assert.equal(itemOf(world, puddle).id, 'puddle');
  assert.ok(maya.needs.bladder > 95);
  assert.ok(maya.needs.hygiene < hyg - 30);
  assert.ok(maya.moodlets.some((m) => m.id === 'embarrassed'));
  const opts = interactionsFor(world, maya.id, { kind: 'object', id: puddle.id });
  assert.equal(opts[0].id, 'clean');
  enqueue(world, maya.id, 'clean', { kind: 'object', id: puddle.id });
  step(world, 30);
  assert.ok(!world.objects[puddle.id], 'mopped up');
});

test('starving: a warning event and a starving moodlet, no death', async () => {
  const { world, who } = await fixtureWorld({ seed: 2, autonomy: false });
  const leo = who('Leo');
  leo.needs.hunger = 3;
  step(world, 30);
  assert.ok(world.events.some((e) => e.kind === 'starving' && e.who === leo.id));
  assert.ok(leo.moodlets.some((m) => m.id === 'starving'));
  step(world, 600);
  assert.ok(!leo.deceased);
});

test('fire: cooking can start one; adults put it out, children panic; the stove then needs a repair', async () => {
  const { world, who } = await fixtureWorld({ seed: 4 });
  step(world, 2);
  const stove = objOf(world, 'stove_basic');
  startFire(world, who('Maya'), stove);
  assert.ok(stove.state.fire);
  assert.ok(world.events.some((e) => e.kind === 'fire'));
  step(world, 0.5);
  assert.ok(['extinguish'].includes(who('Maya').action?.base) || ['extinguish'].includes(who('Leo').action?.base));
  assert.equal(who('Iris').action?.base, 'panic');
  step(world, 30);
  assert.ok(!stove.state.fire, 'fire is out');
  assert.ok(stove.state.broken, 'stove is broken');
  const opts = interactionsFor(world, who('Maya').id, { kind: 'object', id: stove.id });
  assert.ok(opts.some((e) => e.id === 'repair' && !e.disabled));
  assert.ok(opts.find((e) => e.id === 'cook_meal').disabled);
});

test('fire chance: low cooking skill sometimes sets the stove alight', async () => {
  const saved = SIM.cooking.fireChancePerMinute;
  SIM.cooking.fireChancePerMinute = 1;
  try {
    const { world, who } = await fixtureWorld({ seed: 4, autonomy: false });
    const leo = who('Leo');
    leo.skills.cooking = 0;
    enqueue(world, leo.id, 'cook_meal', { kind: 'object', id: objOf(world, 'fridge_basic').id });
    step(world, 30);
    assert.ok(objOf(world, 'stove_basic').state.fire || objOf(world, 'stove_basic').state.broken);
  } finally { SIM.cooking.fireChancePerMinute = saved; }
});

test('broken things refuse to work until repaired', async () => {
  const { world, who } = await fixtureWorld({ seed: 4, autonomy: false });
  const leo = who('Leo');
  const shower = objOf(world, 'shower_stall');
  shower.state.broken = true;
  const r = enqueue(world, leo.id, 'take_shower', { kind: 'object', id: shower.id });
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'Broken');
  leo.skills.mechanical = 5;
  assert.ok(enqueue(world, leo.id, 'repair', { kind: 'object', id: shower.id }).ok);
  step(world, 90);
  assert.ok(!shower.state.broken);
  assert.ok(leo.skills.mechanical > 5);
});

async function pickFor(setup) {
  const { world, who } = await fixtureWorld({ seed: 8 });
  step(world, 1);
  const leo = who('Leo');
  fill(leo, 92);
  setup(leo, world);
  const counts = {};
  for (let i = 0; i < 12; i++) {
    const o = chooseAction(world, leo);
    const item = o.target.kind === 'object' ? itemOf(world, world.objects[o.target.id]) : null;
    const key = `${o.base}${item ? '@' + item.id : ''}`;
    counts[key] = (counts[key] || 0) + 1;
  }
  return { counts, top: scoreOptions(world, leo.id)[0] };
}

test('free will: hungry -> food, bursting -> toilet, dirty -> wash, tired at night -> bed, bored -> fun', async () => {
  const hungry = await pickFor((nb) => { nb.needs.hunger = 8; });
  assert.ok(Object.keys(hungry.counts).every((k) => /grab_snack|have_quick_meal|cook_meal|prep_food|grab_plate|order_pizza/.test(k)), JSON.stringify(hungry.counts));
  const bladder = await pickFor((nb) => { nb.needs.bladder = 6; });
  assert.deepEqual(Object.keys(bladder.counts), ['use_toilet@toilet_basic']);
  const dirty = await pickFor((nb) => { nb.needs.hygiene = 5; });
  assert.ok(Object.keys(dirty.counts).every((k) => /take_shower|take_bath/.test(k)), JSON.stringify(dirty.counts));
  const tired = await pickFor((nb, world) => { nb.needs.energy = 8; world.t = 1440 + 23 * 60; });
  assert.ok(Object.keys(tired.counts).every((k) => /sleep@bed/.test(k)), JSON.stringify(tired.counts));
  const bored = await pickFor((nb) => { nb.needs.fun = 5; });
  assert.ok(Object.keys(bored.counts).every((k) => /watch_tv|play_games|dance|listen_music|play_chess|read_book|play_instrument|paint|browse_web|joke|tickle|dance_together|work_out|practice_speech/.test(k)), JSON.stringify(bored.counts));
});

test('free will: a full, happy neighbor does not cook again when food is waiting', async () => {
  const { world, who } = await fixtureWorld({ seed: 8 });
  step(world, 1);
  const maya = who('Maya');
  fill(maya, 60);
  objOf(world, 'counter_kitchen').state.meal = { servings: 3, quality: 0.8, t: world.t, by: null, name: 'Stew' };
  const opts = scoreOptions(world, maya.id);
  const cook = opts.find((o) => o.id === 'cook_meal');
  const plate = opts.find((o) => o.id === 'grab_plate');
  assert.ok(plate, 'sees the plate');
  assert.ok(!cook || cook.score < plate.score);
});

test('mood: moodlets and needs move it; a full household in a good home is happy', async () => {
  const { world, who } = await fixtureWorld({ seed: 11 });
  step(world, 1440 * 2);
  for (const n of ['Maya', 'Leo', 'Iris']) assert.ok(who(n).mood > -10, `${n} ${who(n).mood}`);
  const m = moodOf(world, who('Maya').id);
  assert.ok(m.moodlets.every((x) => x.label && typeof x.amount === 'number'));
});

test('babies: cared for by adults on free will', async () => {
  const members = [
    { first: 'Ana', last: 'Reyes', age: 'adult', gender: 'f', traits: ['family_oriented', 'kind', 'neat'], partner: 1 },
    { first: 'Ben', last: 'Reyes', age: 'adult', gender: 'm', traits: ['family_oriented', 'cheerful', 'active'] },
    { first: 'Pip', last: 'Reyes', age: 'baby', gender: 'm', traits: ['goofball'] },
  ];
  const { world, who } = await fixtureWorld({ seed: 3, members });
  step(world, 1);
  const pip = who('Pip');
  assert.equal(world.objects[pip.crib].item, 'crib');
  pip.needs.hunger = 10;
  step(world, 90);
  assert.ok(pip.needs.hunger > 40, `baby fed (${pip.needs.hunger})`);
  assert.ok(isKind(itemOf(world, world.objects[pip.crib]), 'crib'));
});

test('nights: between 1 and 5 am people sleep; only a toilet trip, a quick bite or a broken toilet gets them up', async () => {
  for (const seed of [1, 2, 3]) {
    const { world, who } = await fixtureWorld({ seed });
    const fam = ['Maya', 'Leo', 'Iris'].map(who);
    const OK = new Set(['sleep', 'use_toilet', 'wash_hands', 'grab_snack', 'have_quick_meal', 'grab_plate', 'eat', 'pass_out', 'repair', 'call_repair', 'clean']);
    const odd = {};
    for (let m = 0; m < 4 * 1440; m++) {
      step(world, 1);
      const h = Math.floor(world.t / 60) % 24;
      if (h < 1 || h >= 5) continue;
      for (const nb of fam) {
        const a = nb.action?.base;
        if (nb.away || !a || OK.has(a)) continue;
        odd[`${nb.first} ${a}`] = (odd[`${nb.first} ${a}`] || 0) + 1;
      }
    }
    assert.deepEqual(odd, {}, `seed ${seed}: awake at night doing ${JSON.stringify(odd)}`);
  }
});
