import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CATALOG, CATALOG_LIST, CATEGORIES, BUYABLE, itemById, itemsIn, rotatedFootprint, footprintTiles, placeTransform,
  localToLot, lotToLocal, spotsAt, sellValue, objectElevation, simpleCanPlace, backEdge,
} from '../src/content/catalog.js';

const NEEDS = ['hunger', 'energy', 'bladder', 'hygiene', 'fun', 'social', 'comfort', 'room'];
const INTERACTIONS = new Set(('grab_snack cook_meal have_quick_meal prep_food wash_hands wash_dishes use_toilet take_shower ' +
  'take_bath sleep nap relax_in_bed sit watch_tv play_games browse_web work_from_home read_book listen_music dance ' +
  'work_out paint play_instrument practice_speech play_chess put_baby_to_sleep play_with_toys eat empty_trash clean ' +
  'repair call_friend order_pizza invite_over').split(' '));
const REQUIRED = ('seating: chair_dining, chair_desk, chair_lounge, sofa_2, sofa_3, loveseat, stool_bar, bench_outdoor ' +
  'surfaces: table_dining_4, table_dining_6, table_coffee, table_end, desk, counter_kitchen, counter_island, nightstand, dresser ' +
  'beds: bed_single, bed_double, crib appliances: fridge_basic, fridge_deluxe, stove_basic, stove_deluxe, dishwasher, microwave, trash_can ' +
  'plumbing: toilet_basic, sink_kitchen, sink_bathroom, shower_stall, bathtub electronics: tv_basic, tv_flat, computer_desktop, stereo, game_console, phone_wall ' +
  'decor: plant_floor, plant_small, rug_rect, rug_round, painting, mirror_wall, bookshelf, lamp_floor, lamp_table, ceiling_light, wall_light, clock_wall, vase ' +
  'hobbies: easel, guitar, piano, chess_table, treadmill, exercise_machine, toy_box ' +
  'build: door_basic, door_glass, door_double, window_basic, window_tall, window_wide, stairs_straight')
  .split(/[\s,]+/).filter((w) => w && !w.endsWith(':'));
const CATS = new Set(CATEGORIES.map((c) => c.id));
const HEX = /^#[0-9a-f]{6}$/i;
const REACH = 1.0; // a spot may be at most this far outside the footprint

test('catalog: every id the brief lists exists, ids are unique and keyed', () => {
  for (const id of REQUIRED) assert.ok(CATALOG[id], `missing ${id}`);
  assert.equal(new Set(CATALOG_LIST.map((i) => i.id)).size, CATALOG_LIST.length);
  assert.ok(CATALOG_LIST.length >= 85, `only ${CATALOG_LIST.length} items`);
  for (const i of CATALOG_LIST) assert.equal(itemById(i.id), i);
  assert.equal(itemById('nope'), null);
});

test('catalog: every item has the CatalogItem shape', () => {
  for (const i of CATALOG_LIST) {
    const m = `${i.id}: `;
    assert.match(i.id, /^[a-z0-9_]+$/, m + 'id');
    assert.ok(typeof i.name === 'string' && i.name.length >= 4, m + 'name');
    assert.ok(CATS.has(i.category), m + 'category ' + i.category);
    assert.ok(Array.isArray(i.room), m + 'room');
    assert.ok(Number.isInteger(i.price) && i.price > 0, m + 'price');
    assert.ok(Array.isArray(i.footprint) && i.footprint.length === 2 && i.footprint.every((n) => Number.isInteger(n) && n >= 1 && n <= 4), m + 'footprint');
    assert.ok(i.height > 0 && i.height <= 3, m + 'height');
    for (const [k, v] of Object.entries(i.ads)) { assert.ok(NEEDS.includes(k), m + 'ad ' + k); assert.ok(v >= -30 && v <= 100, m + 'ad value'); }
    assert.ok(i.comfort >= 0 && i.comfort <= 10 && i.environment >= 0 && i.environment <= 10, m + 'comfort/environment');
    assert.ok(Array.isArray(i.interactions), m + 'interactions');
    assert.equal(i.mesh, i.id, m + 'mesh recipe id');
    assert.ok(i.colors.length >= 1 && i.colors.every((c) => HEX.test(c)), m + 'colors');
    for (const f of ['wallMounted', 'onSurface', 'ceiling', 'isSurface', 'isSeat', 'blocksWalk', 'breaks']) assert.equal(typeof i[f], 'boolean', m + f);
    assert.ok(Array.isArray(i.tags) && i.tags.length > 0, m + 'tags');
    assert.ok(i.description.length > 10, m + 'description');
    assert.ok([1, 2, 3].includes(i.tier), m + 'tier');
    if (i.isSurface) assert.ok(i.surfaceHeight > 0 && i.surfaceHeight <= i.height + 0.3, m + 'surfaceHeight');
    if (i.isSeat) assert.ok(i.seatHeight > 0.2 && i.seatHeight < 0.9, m + 'seatHeight');
    if (i.wallMounted) assert.ok(i.mountHeight > 0.3 && i.mountHeight < 2.6 && !i.blocksWalk, m + 'mountHeight');
    if (i.onSurface || i.ceiling) assert.ok(!i.blocksWalk && !i.wallMounted, m + 'layer flags');
    if (i.light) assert.ok(i.light.intensity > 0 && i.light.distance > 0, m + 'light');
    if (i.category === 'build' && !i.id.startsWith('stairs')) assert.ok(i.opening && i.opening.width > 0 && i.opening.height > 0, m + 'opening');
    assert.ok(Object.isFrozen(i), m + 'frozen');
  }
});

test('catalog: every interaction id is canonical, and things with interactions can be reached', () => {
  for (const i of CATALOG_LIST) {
    for (const x of i.interactions) assert.ok(INTERACTIONS.has(x), `${i.id}: ${x} is not canonical`);
    if (i.interactions.length) assert.ok(i.spots.length > 0, `${i.id} has interactions but no spot`);
  }
  // spot coverage by family
  const has = (id, x) => assert.ok(CATALOG[id].interactions.includes(x), `${id} lacks ${x}`);
  has('fridge_basic', 'grab_snack'); has('stove_basic', 'cook_meal'); has('toilet_basic', 'use_toilet'); has('bed_single', 'sleep');
  has('shower_stall', 'take_shower'); has('bathtub', 'take_bath'); has('tv_basic', 'watch_tv'); has('computer_desktop', 'work_from_home');
  has('table_dining_4', 'eat'); has('sofa_3', 'nap'); has('phone_wall', 'order_pizza'); has('crib', 'put_baby_to_sleep');
});

test('catalog: every spot is well formed and within reach of the footprint', () => {
  for (const i of CATALOG_LIST) {
    const [w, d] = i.footprint, ids = new Set();
    for (const s of i.spots) {
      const m = `${i.id}.${s.id}: `;
      assert.ok(!ids.has(s.id), m + 'duplicate id'); ids.add(s.id);
      assert.ok(['stand', 'sit', 'lie'].includes(s.kind), m + 'kind');
      assert.ok([0, 1, 2, 3].includes(s.face), m + 'face');
      assert.ok(s.x >= -REACH && s.x <= w + REACH && s.z >= -REACH && s.z <= d + REACH + 2.5 * (i.family === 'tv' || i.family === 'game_console'), m + `outside reach (${s.x}, ${s.z})`);
      if (s.kind !== 'stand' && !s.uses) assert.ok(s.y > 0, m + 'sit/lie height');
      // a stand spot outside the footprint faces it
      if (s.kind === 'stand' && (s.z > d || s.z < 0 || s.x < 0 || s.x > w) && i.family !== 'tv' && i.family !== 'game_console' && i.family !== 'stairs' && !s.id.startsWith('dance')) {
        const toward = s.z > d ? 2 : s.z < 0 ? 0 : s.x < 0 ? 1 : 3;
        assert.equal(s.face, toward, m + 'should face the object');
      }
    }
  }
  // seats: a sofa has one seat per tile, beds one lie spot per sleeper
  assert.equal(CATALOG.sofa_3.spots.filter((s) => s.kind === 'sit').length, 3);
  assert.equal(CATALOG.bed_double.spots.filter((s) => s.kind === 'lie').length, 2);
  assert.equal(CATALOG.table_dining_6.spots.filter((s) => s.uses === 'chair').length, 6);
});

test('catalog: prices and ads rise with tier inside a family', () => {
  const fams = {};
  for (const i of BUYABLE) (fams[i.family] ||= []).push(i);
  let checked = 0;
  for (const [f, list] of Object.entries(fams)) {
    const low = list.filter((i) => i.tier === 1), high = list.filter((i) => i.tier === 3);
    for (const a of low) for (const b of high) {
      checked++;
      assert.ok(b.price > a.price * 1.5, `${f}: ${b.id} should cost well above ${a.id}`);
      assert.ok(b.environment >= a.environment, `${f}: ${b.id} environment`);
      for (const [k, v] of Object.entries(a.ads)) if (v > 0) assert.ok((b.ads[k] || 0) >= v, `${f}: ${b.id} should advertise ${k} >= ${a.id}`);
    }
  }
  assert.ok(checked >= 10, 'enough families have budget and deluxe tiers');
  // need-givers advertise their need
  assert.ok(CATALOG.fridge_basic.ads.hunger >= 30 && CATALOG.bed_double.ads.energy >= 50 && CATALOG.toilet_basic.ads.bladder >= 50);
  // sanity bands
  for (const i of CATALOG_LIST) assert.ok(i.price >= 20 && i.price <= 5000, `${i.id} price band`);
});

test('catalog: categories have labels and icons, every buy category has items', () => {
  for (const c of CATEGORIES) { assert.ok(c.label && c.icon); assert.ok(itemsIn(c.id).length > 0, c.id); }
  const s = itemsIn('appliances'); assert.ok(s.findIndex((i) => i.id === 'fridge_basic') < s.findIndex((i) => i.id === 'fridge_deluxe'));
});

test('placement: rotation maps the footprint onto the right tiles', () => {
  const sofa = CATALOG.sofa_3; // 3 x 1
  assert.deepEqual(rotatedFootprint(sofa, 1), [1, 3]);
  assert.deepEqual(footprintTiles(sofa, 2, 5, 1), [[2, 5], [2, 6], [2, 7]]);
  for (let r = 0; r < 4; r++) {
    const [w, d] = rotatedFootprint(sofa, r);
    // the four local corners land exactly on the rotated footprint's rectangle
    const pts = [[0, 0], [3, 0], [0, 1], [3, 1]].map(([a, b]) => localToLot(sofa, 2, 5, r, a, b));
    const xs = pts.map((p) => p.x), zs = pts.map((p) => p.z);
    assert.equal(Math.min(...xs), 2); assert.equal(Math.max(...xs), 2 + w);
    assert.equal(Math.min(...zs), 5); assert.equal(Math.max(...zs), 5 + d);
    const back = lotToLocal(sofa, 2, 5, r, pts[3].x, pts[3].z);
    assert.ok(Math.abs(back.x - 3) < 1e-9 && Math.abs(back.z - 1) < 1e-9);
  }
  assert.ok(Math.abs(placeTransform(sofa, 0, 0, 2).ry - Math.PI) < 1e-9);
});

test('placement: spots follow the object and keep facing it', () => {
  const f = CATALOG.fridge_basic;
  const dirs = [[0, 1], [1, 0], [0, -1], [-1, 0]]; // face -> (dx, dz)
  for (let r = 0; r < 4; r++) {
    const [s] = spotsAt(f, { x: 4, z: 4, rot: r });
    const [dx, dz] = dirs[s.face];
    // stepping from the spot in its face direction moves towards the fridge tile's centre
    const before = Math.hypot(s.x - 4.5, s.z - 4.5), after = Math.hypot(s.x + dx * 0.1 - 4.5, s.z + dz * 0.1 - 4.5);
    assert.ok(after < before, `rot ${r}`);
    assert.ok(before > 0.5 && before < 1.2);
  }
});

test('placement: simple check handles bounds, overlap, layers, surfaces and walls', () => {
  const lot = { w: 6, d: 6, levels: [{ walls: [{ id: 'w1', x0: 0, z0: 0, x1: 6, z1: 0 }] }] };
  const objs = { o1: { id: 'o1', item: 'counter_kitchen', x: 1, z: 0, rot: 0, level: 0 }, o2: { id: 'o2', item: 'rug_rect', x: 2, z: 2, rot: 0, level: 0 } };
  const C = CATALOG;
  assert.equal(simpleCanPlace(lot, objs, C.sofa_3, 4, 0, 0).ok, false); // runs off the east edge
  assert.equal(simpleCanPlace(lot, objs, C.fridge_basic, 1, 0, 0).ok, false); // on the counter
  assert.equal(simpleCanPlace(lot, objs, C.fridge_basic, 1, 0, 0, 0, { ignoreId: 'o1' }).ok, true); // moving it
  assert.equal(simpleCanPlace(lot, objs, C.sofa_3, 2, 2, 0).ok, true); // a sofa on a rug is fine
  assert.equal(simpleCanPlace(lot, objs, C.rug_round, 2, 3, 0).ok, false); // rugs do not overlap
  assert.equal(simpleCanPlace(lot, objs, C.microwave, 1, 0, 0).ok, true); // on the counter
  assert.equal(simpleCanPlace(lot, objs, C.microwave, 3, 3, 0).ok, false); // on the floor
  assert.equal(simpleCanPlace(lot, objs, C.painting, 3, 0, 0).ok, true); // wall behind (north)
  assert.equal(simpleCanPlace(lot, objs, C.painting, 3, 3, 0).ok, false); // no wall
  assert.equal(simpleCanPlace(lot, objs, C.painting, 1, 0, 0).ok, true); // above the counter: another layer
  assert.equal(simpleCanPlace(lot, objs, C.ceiling_light, 1, 0, 0).ok, true);
  assert.deepEqual(backEdge(C.painting, 3, 0, 0), { x0: 3, z0: 0, x1: 4, z1: 0 });
});

test('placement: onSurface items stand on the surface, sell value depreciates', () => {
  const objs = [{ id: 'o1', item: 'counter_kitchen', x: 1, z: 0, rot: 0 }];
  assert.equal(objectElevation(CATALOG.microwave, { id: 'm', x: 1, z: 0, rot: 0 }, objs), 0.92);
  assert.equal(objectElevation(CATALOG.microwave, { id: 'm', x: 2, z: 0, rot: 0 }, objs), 0);
  assert.equal(objectElevation(CATALOG.sofa_2, { id: 's', x: 1, z: 0, rot: 0 }, objs), 0);
  const it = CATALOG.sofa_3, inst = { id: 'o9', x: 0, z: 0, state: { boughtAt: 0 } };
  assert.equal(sellValue(it, inst, { sessionIds: new Set(['o9']) }), it.price);
  const fresh = sellValue(it, inst, { now: 0 }), old = sellValue(it, inst, { now: 1440 * 10 }), ancient = sellValue(it, inst, { now: 1440 * 1000 });
  assert.ok(fresh < it.price && old < fresh && ancient === Math.round(it.price * 0.4));
});
