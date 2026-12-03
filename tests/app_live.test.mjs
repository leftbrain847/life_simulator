// Live-mode glue: street layout, fixed-step clock, interpolation, saves, new game and moving in, daylight.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { streetPlan, toStreet, fromStreet, streetInActive, lotInActive } from '../src/app/hood.js';
import { createClock, snapshotPositions, interpolated } from '../src/app/loop.js';
import { createSaves, memoryStorage, loadSettings, saveSettings } from '../src/app/saves.js';
import { newGame, occupants, lotsForSale, moveInNew, onLot, spend, refund, planOf, saveMeta, objectsOn } from '../src/app/game.js';
import { skyAt, lightDir, nightOf, hourOf, mixHex } from '../src/app/daylight.js';
import * as sim from '../src/app/_stubs/sim.js';
import * as lotApi from '../src/app/_stubs/lot.js';
import { LIVE } from '../src/app/config.js';

const close = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);

test('street: lots alternate sides, fronts face the road, no overlaps on a side', () => {
  const lots = [{ id: 'a', w: 20, d: 16 }, { id: 'b', w: 22, d: 18 }, { id: 'c', w: 18, d: 14 }, { id: 'd', w: 20, d: 16 }];
  const p = streetPlan(lots);
  assert.equal(p.a.side, 'north'); assert.equal(p.b.side, 'south'); assert.equal(p.c.side, 'north');
  // the front edge (lot z = d) of every lot sits at the same distance from the road centre
  const half = LIVE.street.road / 2 + LIVE.street.sidewalk + LIVE.street.verge;
  for (const l of lots) { const f = toStreet(p[l.id], { x: l.w / 2, z: l.d }); close(Math.abs(f.z), half); }
  // north lots don't overlap
  assert.ok(p.a.x + 20 <= p.c.x);
});

test('street: to/from street round-trips and the active lot lands at the origin', () => {
  const p = streetPlan([{ id: 'a', w: 20, d: 16 }, { id: 'b', w: 22, d: 18 }]);
  for (const id of ['a', 'b']) {
    const q = { x: 3.5, z: 7.25 }, s = toStreet(p[id], q), back = fromStreet(p[id], s);
    close(back.x, q.x, 1e-9); close(back.z, q.z, 1e-9);
    // drawing the street in the active lot's frame: the lot's own corner (0,0) is at the scene origin
    const g = streetInActive(p[id]), c = toStreet(p[id], { x: 0, z: 0 });
    const r = Math.abs(g.rotY) < 1e-6 ? { x: c.x, z: c.z } : { x: -c.x, z: -c.z };
    close(r.x + g.x, 0, 1e-9); close(r.z + g.z, 0, 1e-9);
  }
  // the other lot, seen from b, is across the road (negative z means... beyond b's front edge, which faces -z in street)
  const o = lotInActive(p.b, p.a);
  assert.ok(o.z > 18, 'a lies past the front of b');
  close(Math.abs(o.rot), Math.PI);
});

test('clock: fixed steps at each speed, leftover becomes alpha, paused does nothing', () => {
  const c = createClock({ speeds: [0, 1, 3, 12], stepMinutes: 0.5, maxSteps: 100, maxFrame: 1 });
  let steps = 0, before = 0;
  let r = c.advance(1, 1, () => steps++, () => before++);
  assert.equal(r.steps, 2); assert.equal(steps, 2); assert.equal(before, 2); close(r.alpha, 0);
  r = c.advance(0.25, 1, () => steps++); assert.equal(r.steps, 0); close(r.alpha, 0.5);
  r = c.advance(1, 2, () => steps++); assert.equal(r.steps, 6); close(r.alpha, 0.5);
  r = c.advance(5, 0, () => steps++); assert.equal(r.steps, 0); assert.equal(r.alpha, 1);
});

test('clock: a long frame is capped and never runs away', () => {
  const c = createClock({ speeds: [0, 1, 3, 1000], stepMinutes: 0.5, maxSteps: 50, maxFrame: 0.25 });
  const r = c.advance(10, 3, () => {});
  assert.equal(r.steps, 50); assert.ok(c.pending <= 0.5);
});

test('interpolation: between steps, but not across a jump', () => {
  const nb = { n1: { id: 'n1', pos: { x: 2, z: 0, level: 0 }, facing: Math.PI / 2 }, n2: { id: 'n2', pos: { x: 50, z: 0, level: 0 }, facing: 0 } };
  const prev = { n1: { x: 0, z: 0, level: 0, facing: 0 }, n2: { x: 0, z: 0, level: 0, facing: 0 } };
  const out = interpolated(nb, ['n1', 'n2'], prev, 0.5);
  close(out.n1.pos.x, 1); close(out.n1.facing, Math.PI / 4);
  assert.equal(out.n2, nb.n2, 'teleports are drawn where they are');
  assert.equal(nb.n1.pos.x, 2, 'the sim world is not touched');
  assert.deepEqual(snapshotPositions(nb, ['n1']), { n1: { x: 2, z: 0, level: 0, h: 0, facing: Math.PI / 2 } });
});

test('saves: write, read, list newest first, ignore junk, unknown slot throws', () => {
  const store = memoryStorage(), s = createSaves(store);
  assert.equal(s.latest(), null);
  s.write('slot1', { world: 'W1', app: { a: 1 }, meta: { name: 'One', savedAt: 10 } });
  s.write('auto', { world: 'W2', app: {}, meta: { name: 'Auto', savedAt: 20 } });
  assert.equal(s.read('slot1').world, 'W1');
  assert.equal(s.latest().slot, 'auto');
  store.setItem(LIVE.saves.prefix + 'slot2', '{not json');
  assert.equal(s.read('slot2'), null);
  assert.throws(() => s.write('nope', { world: '', app: {}, meta: {} }));
  s.remove('auto'); assert.equal(s.latest().slot, 'slot1');
  const full = { getItem: () => null, setItem: () => { throw new Error('quota'); }, removeItem() {} };
  assert.equal(createSaves(full).write('slot1', { world: '', app: {}, meta: {} }), false);
});

test('settings: defaults filled in, stored ones win', () => {
  const store = memoryStorage();
  assert.deepEqual(loadSettings(store, { a: 1, b: 2 }), { a: 1, b: 2 });
  saveSettings(store, { b: 3 });
  assert.deepEqual(loadSettings(store, { a: 1, b: 2 }), { a: 1, b: 3 });
});

test('new game: a street of homes and empty lots, premade households moved in, rest for sale', () => {
  const { world, app } = newGame({ sim, lotApi, seed: 7 });
  assert.equal(app.street.length, 6);
  const occ = occupants(world);
  assert.equal(Object.keys(occ).length, 2);
  const sale = lotsForSale(world, app);
  assert.equal(sale.length, 4);
  assert.ok(sale.some((l) => l.furnished) && sale.some((l) => !l.furnished));
  assert.ok(objectsOn(world, app.street[0]).length > 5, 'starter homes come furnished');
  for (const id of onLot(world, app.street[0])) assert.equal(world.neighbors[id].lot, app.street[0]);
  assert.equal(Object.keys(planOf(world, app)).length, 6);
  // same seed, same start
  assert.equal(sim.save(newGame({ sim, lotApi, seed: 7 }).world), sim.save(world));
});

test('moving in: pays for the lot, refuses taken lots and empty households', () => {
  const { world, app } = newGame({ sim, lotApi });
  const free = lotsForSale(world, app, 20000).find((l) => l.affordable && !l.furnished);
  const taken = Object.keys(occupants(world))[0];
  assert.equal(moveInNew(world, app, sim, { name: 'X', members: [{ first: 'A' }] }, taken).ok, false);
  assert.equal(moveInNew(world, app, sim, { name: 'X', members: [] }, free.id).ok, false);
  const r = moveInNew(world, app, sim, { name: 'Rivera', members: [{ first: 'Ana', last: 'Rivera' }] }, free.id, 20000);
  assert.ok(r.ok);
  assert.equal(world.households[r.householdId].funds, 20000 - free.price);
  assert.deepEqual(app.active, { household: r.householdId, lot: free.id });
  const pricey = lotsForSale(world, app, 100).find((l) => !l.affordable);
  assert.equal(moveInNew(world, app, sim, { name: 'Y', members: [{ first: 'B' }] }, pricey.id, 100).ok, false);
  assert.match(saveMeta(world, app, 5).name, /Rivera/);
});

test('money: spend refuses overdrafts, refund adds', () => {
  const { world } = newGame({ sim, lotApi });
  const hid = Object.keys(world.households)[0], f = world.households[hid].funds;
  assert.equal(spend(world, hid, f + 1), false); assert.equal(world.households[hid].funds, f);
  assert.equal(spend(world, hid, 100), true); assert.equal(world.households[hid].funds, f - 100);
  refund(world, hid, 40); assert.equal(world.households[hid].funds, f - 60);
  assert.equal(spend(world, hid, -5), false);
});

test('daylight: noon bright, midnight dark, dusk in between; the sun rises east and sets west', () => {
  assert.equal(nightOf(13), 0); assert.equal(nightOf(1), 1);
  assert.ok(nightOf(20) > 0 && nightOf(20) < 1);
  assert.ok(skyAt(13).sunI > skyAt(19.5).sunI && skyAt(19.5).sunI > skyAt(23).sunI);
  const am = lightDir(8).dir, pm = lightDir(18).dir, noon = lightDir(12.85).dir;
  assert.ok(am[0] > 0 && pm[0] < 0, 'east in the morning, west in the evening');
  assert.ok(noon[1] > am[1] && noon[1] > pm[1], 'highest round midday');
  assert.equal(lightDir(2).sunUp, 0);
  close(hourOf(25 * 60), 1); assert.equal(mixHex('#000000', '#ffffff', 0.5), '#808080');
});

test('stub sim: runs a day deterministically with free will', () => {
  const run = () => { const { world } = newGame({ sim, lotApi, seed: 3 }); for (let i = 0; i < 2880; i++) sim.step(world, 0.5); return world; };
  const a = run(), b = run();
  assert.equal(sim.save(a), sim.save(b));
  assert.ok(a.t >= 6 * 60 + 1440);
  assert.ok(a.events.length > 0);
});

test('away: nothing for short breaks or when paused, slower than live, capped', async () => {
  const { awayMinutes } = await import('../src/app/loop.js');
  const A = { minSeconds: 30, rate: 0.25, maxMinutes: 180 };
  assert.equal(awayMinutes(10, 3, A), 0); assert.equal(awayMinutes(600, 0, A), 0);
  assert.equal(awayMinutes(100, 3, A), 75); assert.equal(awayMinutes(1e6, 12, A), 180);
});

test('coach: steps follow what the player did, dismiss ends it', async () => {
  const { coachState, COACH_STEPS } = await import('../src/app/coach.js');
  assert.equal(coachState({}).next.id, 'order');
  assert.equal(coachState({ ordered: true }).next.id, 'needs'); assert.equal(coachState({ needs: true }).index, 1);
  const all = Object.fromEntries(['ordered', 'needs', 'speed', 'social', 'buy'].map((k) => [k, true]));
  assert.equal(coachState(all).finished, true); assert.equal(coachState(all).done, COACH_STEPS.length);
  assert.equal(coachState({ dismissed: true }).finished, true);
});

test('daylight: golden light peaks near sunrise and sunset, none at noon or midnight', async () => {
  const { goldenOf } = await import('../src/app/daylight.js');
  assert.ok(goldenOf(LIVE.sun.sunrise + 0.8) > 0.99);
  assert.ok(goldenOf(LIVE.sun.sunset - 0.8) > 0.99);
  assert.equal(goldenOf(12.5), 0);
  assert.equal(goldenOf(0), 0);
});

test('mergeStatic: meshes sharing a material become one draw with the same triangles and bounds', async () => {
  const THREE = await import('three');
  const { mergeStatic } = await import('../src/render/scene.js');
  const root = new THREE.Group(), a = new THREE.MeshStandardMaterial(), b = new THREE.MeshStandardMaterial();
  const sub = new THREE.Group(); sub.position.set(5, 0, 0); sub.rotation.y = 1; root.add(sub);
  for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), a); m.position.set(i * 2, 0, 0); m.castShadow = true; sub.add(m); }
  const odd = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), b); root.add(odd);
  const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), a, 4); root.add(inst);
  root.updateMatrixWorld(true);
  const before = new THREE.Box3().setFromObject(root);
  assert.equal(mergeStatic(root), 2);
  const meshes = []; root.traverse((o) => { if (o.isMesh) meshes.push(o); });
  assert.equal(meshes.length, 3, 'one merged, the lone box, the instanced one');
  const merged = meshes.find((o) => o.name === 'merged');
  assert.equal(merged.material, a); assert.equal(merged.castShadow, true);
  assert.equal(merged.geometry.index.count, 3 * 36);
  const after = new THREE.Box3().setFromObject(root);
  assert.ok(after.min.distanceTo(before.min) < 1e-5 && after.max.distanceTo(before.max) < 1e-5, 'same place');
});

