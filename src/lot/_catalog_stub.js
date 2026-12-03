// STUB of the furniture agent's catalog (src/content/catalog.js): only the fields the lot model reads
// (footprint, spots, wallMounted, onSurface, tags, category, price, height). Used as the default catalog until the
// real one is passed in with useCatalog(catalog) or an `opts.catalog` argument. Ids are the canonical ids from the
// brief. Footprints are tiles w x d at rot 0 (front faces +z); spots are tile-local at rot 0.
const S = (x, z, face = 0, id = 'front') => ({ id, x, z, face });
const front = (w = 1, d = 1) => [S(w / 2, d + 0.3)];
const item = (id, category, price, footprint, height, extra = {}) => ({
  id, name: id, category, price, footprint, height, spots: front(footprint[0], footprint[1]),
  wallMounted: false, onSurface: false, tags: [], ...extra,
});

export const STUB_CATALOG = [
  // seating: you sit on it (spot on the object)
  item('chair_dining', 'seating', 80, [1, 1], 0.9, { spots: [S(0.5, 0.5, 0, 'sit')], tags: ['chair', 'seat'] }),
  item('chair_desk', 'seating', 120, [1, 1], 1.0, { spots: [S(0.5, 0.5, 0, 'sit')], tags: ['chair', 'seat'] }),
  item('chair_lounge', 'seating', 340, [1, 1], 0.9, { spots: [S(0.5, 0.5, 0, 'sit')], tags: ['chair', 'seat'] }),
  item('sofa_2', 'seating', 600, [2, 1], 0.85, { spots: [S(0.5, 0.5, 0, 'sit1'), S(1.5, 0.5, 0, 'sit2')], tags: ['sofa', 'seat'] }),
  item('sofa_3', 'seating', 900, [3, 1], 0.85, { spots: [S(0.5, 0.5, 0, 'sit1'), S(1.5, 0.5, 0, 'sit2'), S(2.5, 0.5, 0, 'sit3')], tags: ['sofa', 'seat'] }),
  item('loveseat', 'seating', 520, [2, 1], 0.85, { spots: [S(0.5, 0.5, 0, 'sit1'), S(1.5, 0.5, 0, 'sit2')], tags: ['sofa', 'seat'] }),
  item('stool_bar', 'seating', 90, [1, 1], 0.8, { spots: [S(0.5, 0.5, 0, 'sit')], tags: ['chair', 'seat'] }),
  item('bench_outdoor', 'seating', 220, [2, 1], 0.8, { spots: [S(0.5, 0.5, 0, 'sit1'), S(1.5, 0.5, 0, 'sit2')], tags: ['seat'] }),
  // surfaces
  item('table_dining_4', 'surfaces', 450, [2, 1], 0.75, { spots: [], tags: ['dining_table', 'surface'] }),
  item('table_dining_6', 'surfaces', 700, [3, 1], 0.75, { spots: [], tags: ['dining_table', 'surface'] }),
  item('table_coffee', 'surfaces', 180, [2, 1], 0.4, { spots: [], tags: ['surface'] }),
  item('table_end', 'surfaces', 90, [1, 1], 0.55, { spots: [], tags: ['surface'] }),
  item('desk', 'surfaces', 320, [2, 1], 0.75, { tags: ['desk', 'surface'] }),
  item('counter_kitchen', 'surfaces', 280, [1, 1], 0.92, { tags: ['counter', 'surface'] }),
  item('counter_island', 'surfaces', 650, [2, 1], 0.92, { spots: [S(1, 1.3), S(1, -0.3, 2, 'back')], tags: ['counter', 'surface'] }),
  item('nightstand', 'surfaces', 110, [1, 1], 0.55, { spots: [], tags: ['surface'] }),
  item('dresser', 'surfaces', 380, [2, 1], 0.9, { tags: ['dresser', 'surface'] }),
  // beds: get in from either side
  item('bed_single', 'beds', 450, [1, 2], 0.6, { spots: [S(1.3, 1.2, 1, 'side'), S(-0.3, 1.2, 3, 'side2')], tags: ['bed'] }),
  item('bed_double', 'beds', 900, [2, 2], 0.6, { spots: [S(-0.3, 1.2, 3, 'left'), S(2.3, 1.2, 1, 'right')], tags: ['bed'] }),
  item('crib', 'kids', 300, [1, 1], 1.0, { tags: ['crib'] }),
  // appliances
  item('fridge_basic', 'appliances', 600, [1, 1], 1.9, { tags: ['fridge'] }),
  item('fridge_deluxe', 'appliances', 1500, [1, 1], 2.0, { tags: ['fridge'] }),
  item('stove_basic', 'appliances', 450, [1, 1], 0.92, { tags: ['stove', 'surface'] }),
  item('stove_deluxe', 'appliances', 1200, [1, 1], 0.92, { tags: ['stove', 'surface'] }),
  item('dishwasher', 'appliances', 550, [1, 1], 0.92, { tags: ['dishwasher', 'surface'] }),
  item('microwave', 'appliances', 150, [1, 1], 0.35, { onSurface: true, tags: ['microwave'] }),
  item('trash_can', 'appliances', 40, [1, 1], 0.7, { tags: ['trash_can'] }),
  // plumbing
  item('toilet_basic', 'plumbing', 300, [1, 1], 0.8, { spots: [S(0.5, 0.45, 0, 'sit')], tags: ['toilet'] }),
  item('sink_kitchen', 'plumbing', 400, [1, 1], 0.92, { tags: ['sink', 'sink_kitchen', 'counter', 'surface'] }),
  item('sink_bathroom', 'plumbing', 280, [1, 1], 0.9, { tags: ['sink'] }),
  item('shower_stall', 'plumbing', 750, [1, 1], 2.1, { spots: [S(0.5, 0.5, 0, 'in')], tags: ['shower'] }),
  item('bathtub', 'plumbing', 900, [2, 1], 0.6, { spots: [S(1, 1.3)], tags: ['bathtub'] }),
  // electronics
  item('tv_basic', 'electronics', 400, [1, 1], 0.9, { spots: [S(0.5, 2.5)], tags: ['tv'] }),
  item('tv_flat', 'electronics', 1400, [2, 1], 1.2, { spots: [S(1, 2.5)], tags: ['tv'] }),
  item('computer_desktop', 'electronics', 900, [1, 1], 0.45, { onSurface: true, tags: ['computer'] }),
  item('stereo', 'electronics', 350, [1, 1], 1.0, { tags: ['stereo'] }),
  item('game_console', 'electronics', 450, [1, 1], 0.1, { onSurface: true, tags: ['game_console'] }),
  item('phone_wall', 'electronics', 60, [1, 1], 0.3, { wallMounted: true, tags: ['phone'] }),
  // decor
  item('plant_floor', 'decor', 70, [1, 1], 1.3, { spots: [], tags: ['plant'] }),
  item('plant_small', 'decor', 25, [1, 1], 0.4, { onSurface: true, spots: [], tags: ['plant'] }),
  item('rug_rect', 'decor', 150, [2, 3], 0.02, { spots: [], tags: ['rug'] }),
  item('rug_round', 'decor', 120, [2, 2], 0.02, { spots: [], tags: ['rug'] }),
  item('painting', 'decor', 200, [1, 1], 0.8, { wallMounted: true, spots: [], tags: ['art'] }),
  item('mirror_wall', 'decor', 120, [1, 1], 1.0, { wallMounted: true, tags: ['mirror'] }),
  item('bookshelf', 'decor', 300, [1, 1], 1.9, { tags: ['bookshelf'] }),
  item('lamp_floor', 'lighting', 120, [1, 1], 1.6, { spots: [], tags: ['lamp'] }),
  item('lamp_table', 'lighting', 60, [1, 1], 0.5, { onSurface: true, spots: [], tags: ['lamp'] }),
  item('ceiling_light', 'lighting', 90, [1, 1], 0.3, { spots: [], tags: ['lamp', 'ceiling'] }),
  item('wall_light', 'lighting', 70, [1, 1], 0.4, { wallMounted: true, spots: [], tags: ['lamp'] }),
  item('clock_wall', 'decor', 50, [1, 1], 0.4, { wallMounted: true, spots: [], tags: ['clock'] }),
  item('vase', 'decor', 40, [1, 1], 0.4, { onSurface: true, spots: [], tags: ['vase'] }),
  // hobbies
  item('easel', 'hobbies', 350, [1, 1], 1.7, { tags: ['easel'] }),
  item('guitar', 'hobbies', 400, [1, 1], 1.0, { tags: ['guitar'] }),
  item('piano', 'hobbies', 3000, [2, 1], 1.3, { spots: [S(1, 1.3)], tags: ['piano'] }),
  item('chess_table', 'hobbies', 500, [1, 1], 0.8, { spots: [S(0.5, 1.3), S(0.5, -0.3, 2, 'back')], tags: ['chess_table'] }),
  item('treadmill', 'hobbies', 1100, [1, 2], 1.4, { spots: [S(0.5, 1, 2, 'on')], tags: ['treadmill'] }),
  item('exercise_machine', 'hobbies', 900, [1, 2], 1.6, { spots: [S(0.5, 1, 0, 'on')], tags: ['exercise_machine'] }),
  item('toy_box', 'kids', 120, [1, 1], 0.5, { tags: ['toy_box'] }),
];

// Pricier or other pieces of the same shape (the starter homes' variants use them): a copy of the base entry.
const SAME_SHAPE = {
  bed_double_deluxe: 'bed_double', bed_bunk: 'bed_single', sofa_3_deluxe: 'sofa_3', chair_dining_designer: 'chair_dining',
  chair_lounge_deluxe: 'chair_lounge', table_coffee_glass: 'table_coffee', lamp_floor_arc: 'lamp_floor', plant_tall: 'plant_floor',
  computer_deluxe: 'computer_desktop', dollhouse: 'toy_box', kids_table: 'toy_box', aquarium: 'piano',
};
for (const [id, base] of Object.entries(SAME_SHAPE)) {
  const b = STUB_CATALOG.find((i) => i.id === base);
  if (b && !STUB_CATALOG.some((i) => i.id === id)) STUB_CATALOG.push({ ...b, id, name: id });
}
