// Every tunable of the lot model (walls, openings, floors, rooms, walking, prices). Pure data: no three, no DOM.
// Units: 1 tile = 1 metre. Money is plain dollars.

export const LOT = {
  tile: 1,
  maxLevels: 2,
  // vertical layout: level n's floor top is at n * levelHeight; walls are wall.height tall (the rest is the slab)
  levelHeight: 3.0,
  wall: {
    height: 2.8,
    thickness: 0.15,
    maxLength: 40,
    defaultInside: 'paint_white',
    defaultOutside: 'siding_white',
  },
  // openings: geometry in metres (width along the wall, height, sill = bottom above the floor)
  openings: {
    door_basic: { kind: 'door', width: 0.9, height: 2.1, sill: 0, price: 280 },
    door_glass: { kind: 'door', width: 1.0, height: 2.2, sill: 0, price: 520 },
    door_double: { kind: 'door', width: 1.6, height: 2.2, sill: 0, price: 760 },
    window_basic: { kind: 'window', width: 1.0, height: 1.2, sill: 0.9, price: 180 },
    window_tall: { kind: 'window', width: 0.8, height: 2.0, sill: 0.4, price: 260 },
    window_wide: { kind: 'window', width: 2.0, height: 1.2, sill: 0.9, price: 340 },
  },
  openingMargin: 0.08, // free wall kept at each wall end and between two openings
  openingSnap: 0.25, // build tools snap `at` to this step
  stairs: {
    stairs_straight: { width: 1, length: 4, price: 900 },
  },
  roof: {
    styles: ['gable', 'hip', 'flat'],
    defaultStyle: 'gable',
    defaultColor: '#4a4f57',
    colors: ['#4a4f57', '#5a4a42', '#7a3e33', '#3f5a4c', '#8a8f96', '#2f3440'],
    pitch: 0.5, // rise per metre of run
    overhang: 0.45,
    flatParapet: 0.35,
  },
  costs: {
    wallPerMetre: 70,
    paintPerMetre: 6, // per metre of wall side, on top of the material's own price
    roofPerM2: 0, // the roof comes with the walls; restyling is free
    landPerTile: 20, // a 30 x 20 lot = $12,000
    refundRate: 0.6, // what demolishing gives back (undo always refunds in full)
  },
  walk: {
    res: 0.5, // walk grid cell size (m)
    wallClear: 0.2, // a cell whose centre is closer than this to a solid wall is blocked (diagonal walls)
    goalSearch: 2, // when a target cell is blocked, look this many cells around it for a free one
  },
  // floor objects may not sit on the tiles right next to a door (either side)
  keepDoorsClear: true,
  // upstairs floors must sit over a downstairs room (or this many tiles out from one: a small overhang)
  upperOverhang: 0,
  front: 's', // starter homes face the street on the south edge (z = d)
};

// Wall materials: price is per metre of wall side. color is the swatch / fallback colour.
export const WALL_MATERIALS = [
  { id: 'paint_white', name: 'Chalk White Paint', price: 2, color: '#f1efe9', kind: 'paint' },
  { id: 'paint_cream', name: 'Cream Paint', price: 2, color: '#efe4cc', kind: 'paint' },
  { id: 'paint_sage', name: 'Sage Paint', price: 3, color: '#a9b79a', kind: 'paint' },
  { id: 'paint_sky', name: 'Sky Paint', price: 3, color: '#a9c6dc', kind: 'paint' },
  { id: 'paint_blush', name: 'Blush Paint', price: 3, color: '#e7bfb3', kind: 'paint' },
  { id: 'paint_charcoal', name: 'Charcoal Paint', price: 3, color: '#45484d', kind: 'paint' },
  { id: 'wallpaper_stripe', name: 'Striped Wallpaper', price: 6, color: '#d9d2bf', kind: 'wallpaper' },
  { id: 'wallpaper_floral', name: 'Floral Wallpaper', price: 7, color: '#c9cfbf', kind: 'wallpaper' },
  { id: 'brick_red', name: 'Red Brick', price: 14, color: '#9a4a38', kind: 'brick' },
  { id: 'siding_white', name: 'White Lap Siding', price: 8, color: '#eceae4', kind: 'siding' },
  { id: 'siding_blue', name: 'Harbor Blue Siding', price: 8, color: '#7d97ad', kind: 'siding' },
  { id: 'siding_grey', name: 'Slate Grey Siding', price: 8, color: '#8d9096', kind: 'siding' },
  { id: 'tile_white', name: 'White Wall Tile', price: 10, color: '#f3f3f1', kind: 'tile' },
  { id: 'wood_panel', name: 'Oak Panelling', price: 12, color: '#b08a5e', kind: 'wood' },
];

// Floor materials: price is per tile.
export const FLOOR_MATERIALS = [
  { id: 'oak_planks', name: 'Oak Planks', price: 12, color: '#c49a6c', kind: 'wood' },
  { id: 'walnut_planks', name: 'Walnut Planks', price: 16, color: '#7a5539', kind: 'wood' },
  { id: 'tile_white', name: 'White Tile', price: 10, color: '#eeeeea', kind: 'tile' },
  { id: 'tile_checker', name: 'Checker Tile', price: 10, color: '#cfcfcf', kind: 'tile' },
  { id: 'tile_slate', name: 'Slate Tile', price: 14, color: '#5d6268', kind: 'tile' },
  { id: 'carpet_beige', name: 'Beige Carpet', price: 8, color: '#d8c8ad', kind: 'carpet' },
  { id: 'carpet_blue', name: 'Blue Carpet', price: 8, color: '#5f7899', kind: 'carpet' },
  { id: 'concrete', name: 'Concrete', price: 4, color: '#b5b3ad', kind: 'stone' },
  { id: 'grass', name: 'Lawn', price: 1, color: '#6b9a45', kind: 'grass' },
  { id: 'stone_patio', name: 'Stone Pavers', price: 9, color: '#8c867c', kind: 'stone' },
];

export const MATERIAL_BY_ID = {
  wall: Object.fromEntries(WALL_MATERIALS.map((m) => [m.id, m])),
  floor: Object.fromEntries(FLOOR_MATERIALS.map((m) => [m.id, m])),
};

// Room kinds guessed from contents: first rule whose tag/id matches wins, in this order.
export const ROOM_RULES = [
  { kind: 'bathroom', any: ['toilet', 'shower', 'bathtub'] },
  { kind: 'nursery', any: ['crib'] },
  { kind: 'bedroom', any: ['bed'] },
  { kind: 'kitchen', any: ['stove', 'fridge', 'counter', 'sink_kitchen'] },
  { kind: 'dining', any: ['dining_table'] },
  { kind: 'living', any: ['sofa', 'tv'] },
  { kind: 'study', any: ['desk', 'computer', 'bookshelf'] },
  { kind: 'gym', any: ['treadmill', 'exercise_machine'] },
];
export const CLOSET_MAX_AREA = 3; // an empty enclosed space this small is a closet

// Neighborhood lot sizes for empty lots (w x d, price is land only).
export const EMPTY_LOTS = [
  { id: 'lot_e1', name: '4 Birch Court', w: 24, d: 18 },
  { id: 'lot_e2', name: '9 Willow Lane', w: 30, d: 20 },
  { id: 'lot_e3', name: '15 Cedar Row', w: 36, d: 24 },
  { id: 'lot_e4', name: '2 Aspen Corner', w: 20, d: 16 },
];
