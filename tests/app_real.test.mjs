// Live-mode glue against the real sim and catalog (src/sim, src/content): new game, moving in, buy-mode edits written
// back through the sim, object looks, the HUD's queue and career readers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/index.js';
import { CATALOG } from '../src/content/catalog.js';
import * as lotApi from '../src/app/_stubs/lot.js';
import { newGame, moveInNew, onLot, objectsOn, syncLotObjects, whereIs, addObjectTo } from '../src/app/game.js';
import { visualState, visualKey, inUse, fixtureShown } from '../src/app/objview.js';
import { queueItems, careerInfo } from '../src/ui/format.js';
import { createClock } from '../src/app/loop.js';
import { LIVE } from '../src/app/config.js';

const fresh = () => newGame({ sim, lotApi, catalog: CATALOG, seed: 7 });

test('real sim: a new game has the street, premade households, furniture through addObject, nobody active', () => {
  const { world, app } = fresh();
  assert.equal(world.active, null);
  assert.ok(app.street.length >= 4);
  const hh = Object.values(world.households).filter((h) => h.lot);
  assert.equal(hh.length, 2);
  for (const h of hh) assert.ok(objectsOn(world, h.lot).length > 0, 'the premade homes are furnished');
  for (const id of hh[0].members) assert.equal(whereIs(world.neighbors[id]), hh[0].lot);
  assert.ok(world.layoutRev[hh[0].lot] > 0, 'lots were touched so the sim rebuilds its caches');
});

test('real sim: moving in makes the household active, and a day runs with them on their lot', () => {
  const { world, app } = fresh();
  const free = app.street.find((id) => !Object.values(world.households).some((h) => h.lot === id) && objectsOn(world, id).length);
  const r = moveInNew(world, app, sim, { name: 'Tester', members: [{ first: 'Ada', age: 'adult' }, { first: 'Bo', age: 'adult' }] }, free);
  assert.ok(r.ok, r.reason);
  assert.equal(world.active, r.householdId);
  const ids = world.households[r.householdId].members;
  assert.deepEqual(onLot(world, free).sort(), [...ids].sort());
  const clock = createClock({ stepMinutes: sim.SIM.tickMinutes, maxSteps: 1e6, maxFrame: 1e6 });
  const t0 = world.t;
  clock.advance(60, 1, (m) => sim.step(world, m)); // 60 game minutes at speed 1
  assert.ok(Math.abs(world.t - t0 - 60) < 1e-6, `clock ran ${world.t - t0} minutes`);
  assert.ok(world.acc < 1e-6, 'one clock step per sim tick leaves nothing pending in the sim');
});

test('buy edits: added, moved and sold objects go through the sim; ids the sim keeps', () => {
  const { world } = fresh();
  const lot = Object.values(world.households).find((h) => h.lot).lot;
  const list = objectsOn(world, lot).map((o) => ({ ...o }));
  const gone = list.pop();
  list[0] = { ...list[0], x: list[0].x + 1, rot: (list[0].rot + 1) % 4 };
  list.push({ id: 'o_new_1', item: 'plant_small', lot, x: 1, z: 1, level: 0, rot: 0, color: 0, state: {} });
  const r = syncLotObjects(world, sim, lot, list);
  assert.deepEqual(r.removed, [gone.id]);
  assert.deepEqual(r.moved, [list[0].id]);
  assert.deepEqual(r.added, ['o_new_1']);
  assert.equal(world.objects[gone.id], undefined);
  assert.equal(world.objects[list[0].id].x, list[0].x);
  assert.equal(world.objects.o_new_1.lot, lot);
  // nothing changed: nothing happens
  assert.deepEqual(syncLotObjects(world, sim, lot, objectsOn(world, lot).map((o) => ({ ...o }))), { added: [], removed: [], moved: [] });
  // the older stand-in path
  const w2 = { objects: {}, nextId: 1 };
  assert.equal(addObjectTo(w2, {}, { item: 'x', lot: 'L', x: 0, z: 0 }), 'o1');
});

test('object looks: lamps at night, screens, taps and stoves in use, dirt, fire, broken, beds', () => {
  const lamp = CATALOG.lamp_floor, tv = CATALOG.tv_basic, shower = CATALOG.shower_stall, stove = CATALOG.stove_basic, bed = CATALOG.bed_single;
  const used = { state: { users: { a: 'n1' } } }, idle = { state: {} };
  assert.equal(visualState(idle, lamp, { night: 0 }).on, false);
  assert.equal(visualState(idle, lamp, { night: LIVE.objects.lampsOnAt }).on, true);
  assert.equal(visualState(idle, tv).on, false);
  assert.equal(visualState(used, tv).on, true);
  assert.equal(visualState(used, shower).water, true);
  assert.deepEqual([visualState(used, stove).cooking, visualState(used, stove).on], [true, true]);
  assert.equal(visualState(used, bed).unmade, true);
  assert.equal(visualState({ state: { dirt: LIVE.objects.dirtyAt + 1 } }, tv).dirty, true);
  assert.equal(visualState({ state: { dishes: 1 } }, CATALOG.table_dining_4).dirty, true);
  assert.equal(visualState({ state: { fire: true, broken: true } }, stove).fire, true);
  assert.equal(inUse({ state: { users: {} } }), false);
  assert.equal(visualKey(visualState(idle, tv)), '');
  assert.equal(visualKey(visualState(used, stove)), 'on,cooking');
});

test('HUD readers: the real queue (labels, cancellable) and a job from careerOf', () => {
  const { world, app } = fresh();
  const free = app.street.find((id) => !Object.values(world.households).some((h) => h.lot === id) && objectsOn(world, id).length);
  const { householdId } = moveInNew(world, app, sim, { name: 'Q', members: [{ first: 'Cy', age: 'adult' }] }, free);
  const nid = world.households[householdId].members[0];
  sim.setAutonomy(world, nid, false);
  const fridge = objectsOn(world, free).find((o) => sim.itemOf(world, o)?.tags?.includes('fridge'));
  const opts = fridge ? sim.interactionsFor(world, nid, { kind: 'object', id: fridge.id }) : [];
  if (opts.length) sim.enqueue(world, nid, opts[0].id, { kind: 'object', id: fridge.id });
  const L = world.lots[free];
  sim.enqueue(world, nid, 'go_here', { kind: 'ground', x: L.w - 2, z: 2, level: 0 });
  sim.step(world, sim.SIM.tickMinutes);
  const q = queueItems(world, world.neighbors[nid], sim);
  assert.ok(q.length >= 1);
  assert.equal(q[0].current, true);
  for (const it of q) assert.ok(typeof it.label === 'string' && it.label.length);
  // the stand-in shape still reads
  assert.deepEqual(queueItems({}, { action: { interaction: 'eat', label: 'Eat', progress: 0.5 }, queue: [{ interaction: 'nap' }] }).map((x) => [x.label, x.current, x.progress]), [['Eat', true, 0.5], ['Nap', false, 0]]);
  // careers: weekday 0 is Monday; pay is a shift's pay
  const c = careerInfo({ title: 'Intern', track: 'Business', level: 1, pay: 15, hours: 8, start: 9, days: [0, 1, 2, 3, 4], dailyPay: 120, performance: 20 });
  assert.deepEqual([c.from, c.to, c.days, c.pay], [9, 17, 'Mon Tue Wed Thu Fri', 120]);
  assert.deepEqual([careerInfo({ title: 'X', hours: [8, 16], pay: 50 }).from, careerInfo({ title: 'X', hours: [8, 16], pay: 50 }).to], [8, 16]);
  assert.equal(careerInfo(null), null);
});

test('stand-in starter homes: the real sim can walk from the street into (nearly) every open tile', async () => {
  const G = await import('../vendor/world_builder/engine/household/grid.js');
  const { world } = fresh();
  for (const h of lotApi.starterHomes()) {
    const L = world.lots[h.id], g = G.gridFor(world, L.id, 0);
    const seen = new Set(['0,0']), q = [[0, 0]];
    while (q.length) {
      const [x, z] = q.shift();
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + dx, Z = z + dz;
        if (X < 0 || Z < 0 || X >= L.w || Z >= L.d || seen.has(`${X},${Z}`) || !g.passable(X, Z) || !g.canStep(x, z, X, Z)) continue;
        seen.add(`${X},${Z}`); q.push([X, Z]);
      }
    }
    let open = 0, cut = 0;
    for (let z = 0; z < L.d; z++) for (let x = 0; x < L.w; x++) if (g.passable(x, z)) { open++; if (!seen.has(`${x},${z}`)) cut++; }
    assert.ok(cut / open < 0.01, `${L.id}: ${cut} of ${open} tiles cut off`);
  }
});

test('real lot: the street builds from the lot model with the real catalog, and the sim walks its nav', async () => {
  const lot = await import('../src/lot/index.js');
  const { lotPathfinder, toCells } = await import('../src/app/nav.js');
  // the lot reads the real catalog's layer flags (ceiling, isSurface) itself
  lot.useGameCatalog(CATALOG);
  assert.equal(lot.layerOf(lot.itemOf('ceiling_light')), 'ceiling');
  assert.equal(lot.isSurface(lot.itemOf('table_dining_4')), true);
  const pathfinder = lotPathfinder(lot, sim);
  const { world, app } = newGame({ sim, lotApi: lot, catalog: CATALOG, pathfinder, seed: 3 });
  assert.equal(app.street.length, lot.starterHomes().length + lot.emptyLots().length);
  // the cheapest furnished home is left for the player and is affordable with the start funds
  const forSale = app.street.filter((id) => !Object.values(world.households).some((h) => h.lot === id) && objectsOn(world, id).length);
  assert.ok(forSale.length >= 1);
  assert.ok(world.lots[forSale[0]].price <= LIVE.start.funds, `${world.lots[forSale[0]].price} > ${LIVE.start.funds}`);
  const r = moveInNew(world, app, sim, { name: 'Walker', members: [{ first: 'Ida', age: 'adult' }] }, forSale[0]);
  assert.ok(r.ok, r.reason);
  for (let i = 0; i < 6 * 60 * 4; i++) sim.step(world, sim.SIM.tickMinutes); // six hours
  assert.equal(world.events.filter((e) => /get there/i.test(e.text || '')).length, 0, 'nobody got stuck');
  const L = world.lots[forSale[0]];
  const cells = pathfinder(world, L.id, 0, { x: 1, z: L.d - 1 }, { x: L.w - 2, z: L.d - 1 });
  assert.ok(cells && cells.length > 0);
  assert.deepEqual(cells[cells.length - 1], { x: L.w - 2, z: L.d - 1, level: 0 });
  // waypoints to cells: floored, no repeats, no start
  assert.deepEqual(toCells([{ x: 1.5, z: 1.5 }, { x: 1.7, z: 1.2 }, { x: 3.2, z: 1.5 }, { x: 3.9, z: 1.1 }], { x: 1, z: 1 }), [{ x: 3, z: 1, level: 0 }]);
});

test('ceiling fixtures show only with the walls up (cut away they would read as discs on the floor)', () => {
  const light = CATALOG.ceiling_light;
  assert.equal(light.ceiling, true);
  assert.equal(fixtureShown(light, 'up'), true);
  assert.equal(fixtureShown(light, 'cutaway'), false);
  assert.equal(fixtureShown(light, 'down'), false);
  assert.equal(fixtureShown(CATALOG.lamp_floor, 'down'), true);
  assert.equal(fixtureShown(null, 'down'), true);
});

test('two storeys (8 Juniper Drive): a Neighbor downstairs at bedtime climbs the stairs to an upstairs bed', async () => {
  const lot = await import('../src/lot/index.js');
  const { lotPathfinder } = await import('../src/app/nav.js');
  lot.useGameCatalog(CATALOG);
  const { world } = newGame({ sim, lotApi: lot, catalog: CATALOG, pathfinder: lotPathfinder(lot, sim), seed: 5 });
  const hh = Object.values(world.households).find((h) => h.lot && world.lots[h.lot].levels.length > 1);
  assert.ok(hh, 'a premade household lives in a two-storey home');
  const beds = objectsOn(world, hh.lot).filter((o) => /^bed_/.test(o.item));
  assert.ok(beds.length && beds.every((o) => o.level === 1), 'every bed is upstairs');
  sim.setActiveHousehold(world, hh.id);
  sim.step(world, (23 * 60 - (world.t % 1440) + 1440) % 1440);
  const nb = world.neighbors[hh.members.find((id) => world.neighbors[id].age !== 'baby')];
  const L = world.lots[hh.lot];
  nb.action = null; nb.queue = []; nb.path = []; nb.thinkAt = 0;
  nb.pos = { x: L.entry?.x ?? L.w / 2, z: (L.entry?.z ?? L.d - 1) - 1, level: 0 };
  for (const k of Object.keys(nb.needs)) nb.needs[k] = 90;
  nb.needs.energy = 10;
  let rose = false;
  for (let i = 0; i < 4 * 60 * 4 && !(nb.action?.base === 'sleep' && nb.action.phase === 'do'); i++) {
    sim.step(world, sim.SIM.tickMinutes);
    if (nb.pos.rise > 0 && nb.pos.rise < 1) rose = true;
  }
  assert.equal(nb.action?.base, 'sleep');
  assert.equal(nb.action.phase, 'do');
  assert.equal(nb.pos.level, 1);
  assert.ok(rose, 'they went up the flight, not through the ceiling');
});

test('premade elders without a job start retired and stay out of work (Opal and Hugo Bellamy)', async () => {
  const lot = await import('../src/lot/index.js');
  const { lotPathfinder } = await import('../src/app/nav.js');
  lot.useGameCatalog(CATALOG);
  const { world } = newGame({ sim, lotApi: lot, catalog: CATALOG, pathfinder: lotPathfinder(lot, sim), seed: 7 });
  const elders = Object.values(world.neighbors).filter((n) => n.age === 'elder' && !n.npc);
  assert.ok(elders.length >= 2);
  for (const n of elders) { assert.ok(n.retired?.pension > 0, `${n.first} retired`); assert.equal(n.career, null); }
  sim.setActiveHousehold(world, elders.find((n) => n.first === 'Opal').household);
  for (let i = 0; i < 2 * 1440 / sim.SIM.tickMinutes; i++) sim.step(world, sim.SIM.tickMinutes);
  for (const n of elders) assert.equal(n.career, null, `${n.first} took a job`);
});
