// This game's lot settings (GAME CONTENT, not engine): prices in dollars, the material ids it offers, its room
// vocabulary, default finishes and the empty lots of the neighborhood. src/lot/index.js applies them with
// configureLot() so the engine modules (config, geom, model, rooms, place, walk, roof, value) stay game-agnostic.
import { WALL_MATERIALS, FLOOR_MATERIALS } from '../render/material_kit.js';

export const GAME_LOT = {
  wall: { defaultInside: 'paint_white', defaultOutside: 'siding_white' },
  costs: {
    wallPerMetre: 70,
    paintPerMetre: 6, // per metre of wall side, on top of the material's own price
    landPerTile: 20, // a 30 x 20 lot = $12,000
    refundRate: 0.6, // what demolishing gives back (undo always refunds in full)
  },
  prices: {
    wall: Object.fromEntries(WALL_MATERIALS.map((m) => [m.id, m.price])),
    floor: Object.fromEntries(FLOOR_MATERIALS.map((m) => [m.id, m.price])),
    // used when the catalog has no entry for the item
    openings: { door_basic: 280, door_glass: 520, door_double: 760, window_basic: 180, window_tall: 260, window_wide: 340 },
    stairs: { stairs_straight: 900 },
  },
  materials: { wall: WALL_MATERIALS.map((m) => m.id), floor: FLOOR_MATERIALS.map((m) => m.id) },
  stairsLandingFloor: 'oak_planks',
  roomRules: [
    { kind: 'bathroom', any: ['toilet', 'shower', 'bathtub'] },
    { kind: 'nursery', any: ['crib'] },
    { kind: 'bedroom', any: ['bed'] },
    { kind: 'kitchen', any: ['stove', 'fridge', 'counter', 'sink_kitchen'] },
    { kind: 'dining', any: ['dining_table'] },
    { kind: 'living', any: ['sofa', 'tv'] },
    { kind: 'study', any: ['desk', 'computer', 'bookshelf'] },
    { kind: 'gym', any: ['treadmill', 'exercise_machine'] },
  ],
};

// Neighborhood lot sizes for empty lots (w x d; price is the land).
export const EMPTY_LOTS = [
  { id: 'lot_e1', name: '4 Birch Court', w: 24, d: 18 },
  { id: 'lot_e2', name: '9 Willow Lane', w: 30, d: 20 },
  { id: 'lot_e3', name: '15 Cedar Row', w: 36, d: 24 },
  { id: 'lot_e4', name: '2 Aspen Corner', w: 20, d: 16 },
];
