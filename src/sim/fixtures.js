// A small catalog and two furnished homes for tests and tools/probe.mjs. The real catalog lives in
// src/content/catalog.js (furniture agent); these use the same canonical ids and shape, so the sim runs on either.

const front = { id: 'front', x: 0.5, z: 1.45 };
const on = (id = 'seat', x = 0.5, z = 0.5, face = 0) => ({ id, x, z, face });

export const FIXTURE_CATALOG = [
  { id: 'fridge_basic', name: 'Fridge', category: 'appliances', price: 600, footprint: [1, 1], ads: { hunger: 40 }, comfort: 0, environment: 0, interactions: ['grab_snack', 'have_quick_meal', 'cook_meal'], spots: [front], tags: ['fridge'] },
  { id: 'fridge_deluxe', name: 'Deluxe Fridge', category: 'appliances', price: 1500, footprint: [1, 1], ads: { hunger: 52 }, comfort: 0, environment: 1, interactions: ['grab_snack', 'have_quick_meal', 'cook_meal'], spots: [front], tags: ['fridge'] },
  { id: 'stove_basic', name: 'Stove', category: 'appliances', price: 400, footprint: [1, 1], ads: { hunger: 40 }, comfort: 0, environment: 0, interactions: ['cook_meal'], spots: [front], tags: ['stove'] },
  { id: 'counter_kitchen', name: 'Counter', category: 'surfaces', price: 150, footprint: [1, 1], ads: { hunger: 30 }, comfort: 0, environment: 1, interactions: ['prep_food'], spots: [front], tags: ['counter'] },
  { id: 'sink_kitchen', name: 'Kitchen Sink', category: 'plumbing', price: 250, footprint: [1, 1], ads: { hygiene: 10 }, comfort: 0, environment: 0, interactions: ['wash_hands', 'wash_dishes'], spots: [front], tags: ['sink'] },
  { id: 'trash_can', name: 'Trash Can', category: 'appliances', price: 40, footprint: [1, 1], ads: {}, comfort: 0, environment: 0, interactions: ['empty_trash'], spots: [front], tags: ['trash_can'] },
  { id: 'table_dining_4', name: 'Dining Table', category: 'surfaces', price: 300, footprint: [2, 1], ads: {}, comfort: 0, environment: 2, interactions: ['eat'], spots: [{ id: 'n1', x: 0.5, z: -0.45 }, { id: 'n2', x: 1.5, z: -0.45 }, { id: 's1', x: 0.5, z: 1.45 }, { id: 's2', x: 1.5, z: 1.45 }], tags: ['dining_table'] },
  { id: 'chair_dining', name: 'Dining Chair', category: 'seating', price: 80, footprint: [1, 1], ads: { comfort: 15 }, comfort: 3, environment: 0.5, interactions: ['sit'], spots: [on()], tags: ['chair'] },
  { id: 'chair_desk', name: 'Desk Chair', category: 'seating', price: 120, footprint: [1, 1], ads: { comfort: 18 }, comfort: 4, environment: 0, interactions: ['sit'], spots: [on()], tags: ['chair'] },
  { id: 'sofa_3', name: 'Sofa', category: 'seating', price: 700, footprint: [3, 1], ads: { comfort: 30, energy: 10 }, comfort: 7, environment: 2, interactions: ['sit', 'nap'], spots: [on('s1', 0.5), on('s2', 1.5), on('s3', 2.5)], tags: ['sofa'] },
  { id: 'tv_basic', name: 'TV', category: 'electronics', price: 500, footprint: [1, 1], ads: { fun: 30 }, comfort: 0, environment: 1, interactions: ['watch_tv'], spots: [front], tags: ['tv'] },
  { id: 'bookshelf', name: 'Bookshelf', category: 'decor', price: 300, footprint: [1, 1], ads: { fun: 20 }, comfort: 0, environment: 2, interactions: ['read_book'], spots: [front], tags: ['bookshelf'] },
  { id: 'stereo', name: 'Stereo', category: 'electronics', price: 350, footprint: [1, 1], ads: { fun: 25 }, comfort: 0, environment: 1, interactions: ['listen_music', 'dance'], spots: [front], tags: ['stereo'] },
  { id: 'desk', name: 'Desk', category: 'surfaces', price: 200, footprint: [1, 1], ads: {}, comfort: 0, environment: 1, interactions: [], spots: [front], tags: ['desk'] },
  { id: 'computer_desktop', name: 'Computer', category: 'electronics', price: 1000, footprint: [1, 1], onSurface: true, ads: { fun: 35 }, comfort: 0, environment: 0, interactions: ['play_games', 'browse_web', 'work_from_home'], spots: [front], tags: ['computer'] },
  { id: 'toilet_basic', name: 'Toilet', category: 'plumbing', price: 300, footprint: [1, 1], ads: { bladder: 90 }, comfort: 0, environment: 0, interactions: ['use_toilet'], spots: [on('seat', 0.5, 0.45)], tags: ['toilet'] },
  { id: 'shower_stall', name: 'Shower', category: 'plumbing', price: 600, footprint: [1, 1], ads: { hygiene: 60 }, comfort: 0, environment: 0, interactions: ['take_shower'], spots: [on('in')], tags: ['shower'] },
  { id: 'bathtub', name: 'Bathtub', category: 'plumbing', price: 900, footprint: [2, 1], ads: { hygiene: 55, comfort: 30 }, comfort: 3, environment: 1, interactions: ['take_bath'], spots: [on('in', 1, 0.5)], tags: ['bathtub'] },
  { id: 'sink_bathroom', name: 'Bathroom Sink', category: 'plumbing', price: 200, footprint: [1, 1], ads: { hygiene: 10 }, comfort: 0, environment: 0, interactions: ['wash_hands'], spots: [front], tags: ['sink'] },
  { id: 'mirror_wall', name: 'Mirror', category: 'decor', price: 120, footprint: [1, 1], wallMounted: true, ads: {}, comfort: 0, environment: 1, interactions: ['practice_speech'], spots: [{ id: 'front', x: 0.5, z: 1.3 }], tags: ['mirror'] },
  { id: 'bed_double', name: 'Double Bed', category: 'beds', price: 900, footprint: [2, 2], ads: { energy: 75, comfort: 20 }, comfort: 6, environment: 2, interactions: ['sleep', 'nap', 'relax_in_bed'], spots: [on('left', 0.5, 1.1), on('right', 1.5, 1.1)], tags: ['bed'] },
  { id: 'bed_single', name: 'Single Bed', category: 'beds', price: 300, footprint: [1, 2], ads: { energy: 58, comfort: 12 }, comfort: 4, environment: 1, interactions: ['sleep', 'nap', 'relax_in_bed'], spots: [on('lie', 0.5, 1.1)], tags: ['bed'] },
  { id: 'crib', name: 'Crib', category: 'kids', price: 300, footprint: [1, 1], ads: {}, comfort: 0, environment: 1, interactions: ['put_baby_to_sleep'], spots: [on('baby'), front], tags: ['crib'] },
  { id: 'toy_box', name: 'Toy Box', category: 'kids', price: 100, footprint: [1, 1], ads: { fun: 40 }, comfort: 0, environment: 1, interactions: ['play_with_toys'], spots: [front], tags: ['toy_box'] },
  { id: 'easel', name: 'Easel', category: 'hobbies', price: 350, footprint: [1, 1], ads: { fun: 18 }, comfort: 0, environment: 1, interactions: ['paint'], spots: [front], tags: ['easel'] },
  { id: 'treadmill', name: 'Treadmill', category: 'hobbies', price: 800, footprint: [1, 2], ads: { fun: 8 }, comfort: 0, environment: 0, interactions: ['work_out'], spots: [on('belt', 0.5, 1.0)], tags: ['treadmill'] },
  { id: 'chess_table', name: 'Chess Table', category: 'hobbies', price: 400, footprint: [1, 1], ads: { fun: 26 }, comfort: 0, environment: 1, interactions: ['play_chess'], spots: [{ id: 'a', x: 0.5, z: -0.45 }, { id: 'b', x: 0.5, z: 1.45 }], tags: ['chess_table'] },
  { id: 'guitar', name: 'Guitar', category: 'hobbies', price: 250, footprint: [1, 1], ads: { fun: 26 }, comfort: 0, environment: 1, interactions: ['play_instrument'], spots: [front], tags: ['guitar'] },
  { id: 'plant_floor', name: 'Potted Plant', category: 'decor', price: 120, footprint: [1, 1], ads: {}, comfort: 0, environment: 3, interactions: [], spots: [], tags: ['plant'] },
  { id: 'painting', name: 'Painting', category: 'decor', price: 400, footprint: [1, 1], wallMounted: true, ads: {}, comfort: 0, environment: 4, interactions: [], spots: [], tags: [] },
  { id: 'rug_rect', name: 'Rug', category: 'decor', price: 200, footprint: [3, 2], ads: {}, comfort: 0, environment: 2, interactions: [], spots: [], tags: ['rug'] },
  { id: 'door_basic', name: 'Door', category: 'build', price: 200, footprint: [1, 1], ads: {}, comfort: 0, environment: 0, interactions: [], spots: [], tags: [] },
];

const wall = (id, x0, z0, x1, z1) => ({ id, x0, z0, x1, z1, height: 2.8, inside: 'paint_cream', outside: 'siding_white' });
const door = (id, w, at) => ({ id, wall: w, at, kind: 'door', item: 'door_basic' });

// A comfortable family home on a 20 x 16 lot: kitchen-diner, living room, bathroom, two bedrooms.
export function goodHome(id = 'lot_good') {
  return {
    id, name: '12 Maple Way', w: 20, d: 16, price: 8000, value: 0, entry: { x: 10.5, z: 15.5 },
    levels: [{
      walls: [
        wall('w1', 2, 2, 16, 2), wall('w2', 16, 2, 16, 13), wall('w3', 2, 13, 16, 13), wall('w4', 2, 2, 2, 13),
        wall('w5', 6, 2, 6, 7), wall('w6', 2, 6, 6, 6), // bathroom (and the bedroom's west wall)
        wall('w7', 12, 2, 12, 7), wall('w8', 6, 7, 12, 7), wall('w9', 12, 7, 16, 7), // bedrooms
      ],
      openings: [door('d1', 'w3', 8.5), door('d2', 'w5', 2.5), door('d3', 'w8', 3.5), door('d4', 'w9', 2.5)],
      floors: {},
    }],
    roof: { style: 'gable', color: '#5a4a42' }, terrain: { grass: '#5d8a3a' },
    objects: [
      // kitchen along the west wall, facing east
      { item: 'fridge_basic', x: 2, z: 7, rot: 1 }, { item: 'counter_kitchen', x: 2, z: 8, rot: 1 }, { item: 'stove_basic', x: 2, z: 9, rot: 1 },
      { item: 'counter_kitchen', x: 2, z: 10, rot: 1 }, { item: 'sink_kitchen', x: 2, z: 11, rot: 1 }, { item: 'trash_can', x: 2, z: 12, rot: 1 },
      // dining
      { item: 'table_dining_4', x: 5, z: 9, rot: 0 }, { item: 'chair_dining', x: 5, z: 8, rot: 0 }, { item: 'chair_dining', x: 6, z: 8, rot: 0 },
      { item: 'chair_dining', x: 5, z: 10, rot: 2 }, { item: 'chair_dining', x: 6, z: 10, rot: 2 },
      // living
      { item: 'tv_basic', x: 12, z: 8, rot: 0 }, { item: 'sofa_3', x: 11, z: 11, rot: 2 }, { item: 'rug_rect', x: 11, z: 9, rot: 0 },
      { item: 'bookshelf', x: 15, z: 8, rot: 3 }, { item: 'desk', x: 15, z: 11, rot: 3 }, { item: 'computer_desktop', x: 15, z: 11, rot: 3 },
      { item: 'chair_desk', x: 14, z: 11, rot: 1 }, { item: 'stereo', x: 8, z: 8, rot: 0 }, { item: 'plant_floor', x: 15, z: 12, rot: 0 },
      { item: 'painting', x: 9, z: 7, rot: 0 }, { item: 'chess_table', x: 9, z: 10, rot: 1 },
      // bathroom
      { item: 'toilet_basic', x: 2, z: 2, rot: 0 }, { item: 'bathtub', x: 3, z: 2, rot: 0 }, { item: 'shower_stall', x: 5, z: 2, rot: 0 },
      { item: 'sink_bathroom', x: 2, z: 4, rot: 1 }, { item: 'mirror_wall', x: 2, z: 5, rot: 1 },
      // main bedroom
      { item: 'bed_double', x: 7, z: 2, rot: 0 }, { item: 'easel', x: 10, z: 3, rot: 0 }, { item: 'treadmill', x: 11, z: 4, rot: 0 }, { item: 'plant_floor', x: 6, z: 2, rot: 0 },
      // kids' room
      { item: 'bed_single', x: 12, z: 2, rot: 0 }, { item: 'bed_single', x: 15, z: 2, rot: 0 }, { item: 'toy_box', x: 13, z: 2, rot: 0 }, { item: 'crib', x: 14, z: 2, rot: 0 },
    ],
  };
}

// A bare one-room shack on a 12 x 10 lot: a fridge, a counter, a toilet, a shower, one cheap bed, one chair.
export function poorHome(id = 'lot_poor') {
  return {
    id, name: '3 Gravel Lane', w: 12, d: 10, price: 2500, value: 0, entry: { x: 6.5, z: 9.5 },
    levels: [{
      walls: [wall('w1', 1, 1, 9, 1), wall('w2', 9, 1, 9, 8), wall('w3', 1, 8, 9, 8), wall('w4', 1, 1, 1, 8)],
      openings: [door('d1', 'w3', 5.5)],
      floors: {},
    }],
    roof: { style: 'flat', color: '#6b6b6b' }, terrain: { grass: '#7a8a4a' },
    objects: [
      { item: 'fridge_basic', x: 1, z: 2, rot: 1 }, { item: 'counter_kitchen', x: 1, z: 3, rot: 1 },
      { item: 'toilet_basic', x: 8, z: 1, rot: 0 }, { item: 'shower_stall', x: 7, z: 1, rot: 0 },
      { item: 'bed_single', x: 4, z: 1, rot: 0 }, { item: 'chair_dining', x: 3, z: 6, rot: 0 },
    ],
  };
}

export const FIXTURE_FAMILY = [
  { first: 'Maya', last: 'Okafor', age: 'adult', gender: 'f', traits: ['neat', 'cheerful', 'foodie'], aspiration: 'family', partner: 1, partnerKind: 'married', skills: { cooking: 2 } },
  { first: 'Leo', last: 'Okafor', age: 'adult', gender: 'm', traits: ['active', 'goofball', 'ambitious'], aspiration: 'fortune', career: { id: 'tech', level: 1 } },
  { first: 'Iris', last: 'Okafor', age: 'child', gender: 'f', traits: ['creative', 'bookworm'], aspiration: 'knowledge' },
];

// A ready world for tests and tools: { world, hid, ids, who(firstName) }
export async function fixtureWorld({ seed = 1, home = 'good', members = FIXTURE_FAMILY, autonomy = true, funds = 20000, townies } = {}) {
  const sim = await import('./index.js');
  const world = sim.createWorld({ seed, catalog: FIXTURE_CATALOG, ...(townies != null ? { townies } : {}) });
  const lot = home === 'poor' ? poorHome() : home === 'good' ? goodHome() : home;
  const hid = sim.addHousehold(world, { name: 'Okafor', funds, members: members.map((m) => ({ ...m, autonomy })), lot });
  const ids = [...world.households[hid].members];
  const who = (first) => Object.values(world.neighbors).find((n) => n.first === first && n.household === hid);
  return { world, hid, ids, who, sim };
}
