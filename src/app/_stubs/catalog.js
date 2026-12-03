// STUB (live agent): a small stand-in for src/content/catalog.js, used only until the furniture agent's catalog is
// merged. src/app/modules.js picks the real one when it exists. Shapes follow ARCHITECTURE.md (CatalogItem).
const S = (id, name, category, price, footprint, height, extra = {}) => ({
  id, name, category, room: [], price, footprint, height, ads: {}, comfort: 0, environment: 1, interactions: [],
  spots: [{ id: 'front', x: footprint[0] / 2, z: footprint[1] + 0.4, face: 2 }], mesh: id, colors: ['#e9e4da'],
  wallMounted: false, onSurface: false, tags: [], ...extra,
});

export const CATALOG = [
  S('fridge_basic', 'Coolbox Fridge', 'appliances', 600, [1, 1], 1.9, { ads: { hunger: 45 }, interactions: ['grab_snack', 'cook_meal', 'have_quick_meal'], colors: ['#f2f2f2', '#3a3f45'], tags: ['fridge'] }),
  S('stove_basic', 'Homestyle Range', 'appliances', 450, [1, 1], 0.95, { ads: { hunger: 30 }, interactions: ['cook_meal'], colors: ['#ececec'], tags: ['stove'] }),
  S('counter_kitchen', 'Butcher Counter', 'surfaces', 180, [1, 1], 0.95, { interactions: ['prep_food'], colors: ['#d9c7a8', '#ffffff'], tags: ['counter'] }),
  S('sink_kitchen', 'Basin Sink', 'plumbing', 250, [1, 1], 0.95, { ads: { hygiene: 10 }, interactions: ['wash_hands', 'wash_dishes'], colors: ['#dfe6ea'], tags: ['sink'] }),
  S('toilet_basic', 'Porcelain Throne', 'plumbing', 300, [1, 1], 0.8, { ads: { bladder: 80 }, interactions: ['use_toilet'], colors: ['#fbfbfb'], tags: ['toilet'] }),
  S('shower_stall', 'Rainfall Shower', 'plumbing', 650, [1, 1], 2.1, { ads: { hygiene: 70 }, interactions: ['take_shower'], colors: ['#cfe3ea'], tags: ['shower'] }),
  S('bed_double', 'Cloudnine Double Bed', 'beds', 900, [2, 2], 0.7, { ads: { energy: 80, comfort: 20 }, comfort: 6, interactions: ['sleep', 'nap', 'relax_in_bed'], colors: ['#8fb3d9', '#e8b4a0'], tags: ['bed'] }),
  S('bed_single', 'Sprout Single Bed', 'beds', 450, [1, 2], 0.6, { ads: { energy: 70 }, comfort: 5, interactions: ['sleep', 'nap'], colors: ['#f0c27b'], tags: ['bed'] }),
  S('sofa_3', 'Lounger Sofa', 'seating', 800, [3, 1], 0.85, { ads: { comfort: 40, energy: 10 }, comfort: 7, interactions: ['sit', 'nap'], colors: ['#d27a5a', '#6a8caf', '#8a9a5b'], tags: ['sofa'] }),
  S('chair_dining', 'Spindle Chair', 'seating', 90, [1, 1], 0.9, { ads: { comfort: 15 }, comfort: 3, interactions: ['sit'], colors: ['#b98b5e'], tags: ['chair'] }),
  S('table_dining_4', 'Oak Table', 'surfaces', 300, [2, 1], 0.75, { interactions: ['eat'], colors: ['#b98b5e'], tags: ['dining_table'] }),
  S('table_coffee', 'Low Table', 'surfaces', 120, [2, 1], 0.42, { colors: ['#8a6a4a'] }),
  S('tv_flat', 'Brightview TV', 'electronics', 700, [2, 1], 1.2, { ads: { fun: 45 }, interactions: ['watch_tv'], colors: ['#20242a'], tags: ['tv'] }),
  S('computer_desktop', 'Workstation', 'electronics', 900, [1, 1], 1.2, { ads: { fun: 35 }, interactions: ['play_games', 'browse_web'], colors: ['#2c3036'], tags: ['computer'] }),
  S('bookshelf', 'Tall Bookshelf', 'decor', 250, [1, 1], 1.9, { ads: { fun: 20 }, interactions: ['read_book'], colors: ['#9a7350'], tags: ['bookshelf'] }),
  S('stereo', 'Boombox Deluxe', 'electronics', 220, [1, 1], 0.9, { ads: { fun: 30, social: 5 }, interactions: ['listen_music', 'dance'], colors: ['#3a3f45'], tags: ['stereo'] }),
  S('plant_floor', 'Fiddle Leaf Plant', 'decor', 75, [1, 1], 1.4, { environment: 3, colors: ['#5f9e4a'], tags: ['plant'] }),
  S('lamp_floor', 'Arc Floor Lamp', 'lighting', 110, [1, 1], 1.7, { environment: 2, colors: ['#fff2d0'], tags: ['lamp', 'light'] }),
  S('rug_rect', 'Woven Rug', 'decor', 140, [3, 2], 0.02, { environment: 2, colors: ['#c96f4a', '#6a8caf'] }),
  S('easel', 'Studio Easel', 'hobbies', 350, [1, 1], 1.6, { ads: { fun: 30 }, interactions: ['paint'], colors: ['#b98b5e'], tags: ['easel'] }),
  S('trash_can', 'Kitchen Bin', 'appliances', 40, [1, 1], 0.6, { interactions: ['empty_trash'], colors: ['#9aa3ab'], tags: ['trash_can'] }),
  S('door_basic', 'Plain Door', 'build', 150, [1, 1], 2.1, { colors: ['#ffffff'] }),
  S('window_basic', 'Sash Window', 'build', 120, [1, 1], 1.2, { colors: ['#ffffff'] }),
];
export const CATALOG_BY_ID = Object.fromEntries(CATALOG.map((c) => [c.id, c]));
export const itemOf = (id) => CATALOG_BY_ID[id] || null;
