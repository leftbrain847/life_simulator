// GAME CONTENT (not engine): starter homes and empty lots for the neighborhood. Built with the same edit functions the build tools use, so every
// wall, opening, floor and object is checked by the real rules (a bad layout throws at load, and tests/lot_starters
// checks that every object can be reached from the street).
import { EMPTY_LOTS } from './game_config.js';
import {
  LotError, projectOnWall, tileKey, emptyLot, addWall, addRoomWalls, addOpening, fillFloor, paintWalls, addStairs, setRoof,
  addFence, addLandscape, roomAt, roomWallSides, canPlace, lotValue, itemOf, LOT,
} from '../../vendor/3d_engine/lot.js';

/**
 * A tiny layout language over the pure edit functions. Variants of one plan: mirror (flip east-west, so a second home
 * on the street is not a copy), mat (material id -> another), swap (catalog item -> another of the same footprint).
 */
function draft({ id, name, w, d, mirror = false, mat = {}, swap = {} }) {
  let lot = emptyLot({ id, w, d, name });
  const objects = [];
  const M = (m) => mat[m] ?? m;
  const X = (x) => (mirror ? w - x : x);
  const R = (rot) => (mirror ? (4 - rot) % 4 : rot);
  /** x of a footprint's west edge after the flip (wide: its east-west size at the given rot). */
  const XF = (x, wide) => (mirror ? w - x - wide : x);
  const ends = (x0, x1) => (mirror ? [w - x1, w - x0] : [x0, x1]);
  const optsOf = (o) => ({ ...o, ...(o.outside ? { outside: M(o.outside) } : {}), ...(o.inside ? { inside: M(o.inside) } : {}) });
  const wallAt = (x, z, level) => {
    let best = null;
    for (const wl of lot.levels[level].walls) {
      const p = projectOnWall(wl, x, z);
      if (p.dist < 1e-6 && (!best || p.dist < best.p.dist)) best = { wl, p };
    }
    if (!best) throw new LotError(`${id}: no wall at ${x},${z} (level ${level})`);
    return best;
  };
  const api = {
    get lot() { return lot; },
    objects,
    rect(x0, z0, x1, z1, opts = {}, level = 0) { const [a, b] = ends(x0, x1); lot = addRoomWalls(lot, level, a, z0, b, z1, optsOf(opts)); return api; },
    wall(x0, z0, x1, z1, opts = {}, level = 0) { lot = addWall(lot, level, X(x0), z0, X(x1), z1, optsOf(opts)); return api; },
    open(x, z, item, level = 0) {
      const { wl, p } = wallAt(X(x), z, level);
      try { lot = addOpening(lot, level, wl.id, p.s, item); } catch (e) { throw new LotError(`${id}: ${item} at ${x},${z} L${level}: ${e.reason}`); }
      return api;
    },
    floor(x0, z0, x1, z1, m, level = 0) { const [a, b] = ends(x0, x1); lot = fillFloor(lot, level, a, z0, b - 1, z1 - 1, M(m)); return api; },
    /** paint every wall side facing the room around (x, z) */
    paint(x, z, m, level = 0) {
      const room = roomAt(lot, level, X(x), z);
      if (!room) throw new LotError(`${id}: no room at ${x},${z}`);
      lot = paintWalls(lot, level, roomWallSides(lot, level, room.index), M(m));
      return api;
    },
    obj(item0, x0, z, rot0 = 0, level = 0, color = 0) {
      const item = swap[item0] ?? item0, rot = R(rot0);
      const [fw, fd] = itemOf(item).footprint || [1, 1], x = XF(x0, rot % 2 ? fd : fw);
      const chk = canPlace(lot, objects, item, x, z, rot, level);
      if (!chk.ok) throw new LotError(`${id}: ${item} at ${x},${z} r${rot} L${level}: ${chk.reason}`);
      objects.push({ id: `${id}_o${objects.length + 1}`, item, lot: id, x, z, level, rot, color, state: {} });
      return api;
    },
    stairs(x, z, rot0, level = 0) {
      const rot = R(rot0), { width = 1, length = 4 } = LOT.stairs?.stairs_straight || {};
      lot = addStairs(lot, level, XF(x, rot % 2 ? length : width), z, rot, 'stairs_straight', objects);
      return api;
    },
    roof(style, color) { lot = setRoof(lot, { style, color }); return api; },
    fence(x0, z0, x1, z1, style) { lot = addFence(lot, X(x0), z0, X(x1), z1, style); return api; },
    plant(kind, x, z, s = 1) { lot = addLandscape(lot, { kind, x: X(x), z, s }); return api; },
    done(extra = {}) {
      const out = { ...lot, ...extra, objects };
      out.value = lotValue(lot, objects);
      out.price = out.value;
      return out;
    },
  };
  return api;
}

const EXT = (outside, inside = 'paint_white') => ({ outside, inside });

/** A small one-bedroom starter: open kitchen/living, one bath, a driveway and a fenced back yard. */
function maple(v = {}) {
  const h = draft({ id: 'lot1', name: '12 Maple Way', w: 30, d: 20, ...v });
  const ext = EXT('siding_blue');
  h.rect(9, 4, 21, 13, ext)
    .wall(14, 4, 14, 9, ext).wall(9, 9, 14, 9, ext)
    .wall(14, 7, 17, 7, ext).wall(17, 4, 17, 7, ext);
  // openings
  h.open(16, 13, 'door_glass').open(14, 8, 'door_basic').open(15.5, 7, 'door_basic')
    .open(9, 6.5, 'window_basic').open(11, 4, 'window_wide').open(16, 4, 'window_basic')
    .open(19.5, 4, 'window_wide').open(21, 7.5, 'window_basic')
    .open(11.5, 13, 'window_wide').open(19, 13, 'window_wide').open(9, 11, 'window_tall').open(21, 11, 'window_tall');
  // floors and paint
  h.floor(9, 4, 21, 13, 'oak_planks').floor(9, 4, 14, 9, 'carpet_beige').floor(14, 4, 17, 7, 'tile_white').floor(17, 4, 21, 9, 'tile_slate')
    .paint(11, 6, 'paint_sage').paint(15.5, 5.5, 'tile_white');
  // outside: porch, path, driveway
  h.floor(14, 13, 18, 15, 'stone_patio').floor(15, 15, 17, 20, 'stone_patio').floor(23, 10, 26, 20, 'concrete')
    .floor(18, 1, 23, 4, 'stone_patio');
  // bedroom
  h.obj('bed_double', 10, 4, 0).obj('nightstand', 9, 4, 0).obj('nightstand', 12, 4, 0)
    .obj('lamp_table', 9, 4, 0).obj('lamp_table', 12, 4, 0)
    .obj('dresser', 10, 8, 2).obj('plant_floor', 13, 4).obj('rug_rect', 10, 6, 1).obj('ceiling_light', 11, 6)
    .obj('mirror_wall', 13, 6, 3);
  // bath
  h.obj('toilet_basic', 14, 4, 0).obj('bathtub', 15, 4, 0).obj('sink_bathroom', 16, 6, 2).obj('mirror_wall', 16, 6, 2)
    .obj('ceiling_light', 15, 5);
  // kitchen
  h.obj('fridge_basic', 17, 4, 0).obj('counter_kitchen', 18, 4, 0).obj('sink_kitchen', 19, 4, 0).obj('stove_basic', 20, 4, 0)
    .obj('counter_kitchen', 20, 6, 3).obj('dishwasher', 20, 7, 3).obj('microwave', 18, 4, 0).obj('trash_can', 17, 8, 1)
    .obj('ceiling_light', 18, 6);
  // dining
  h.obj('table_dining_4', 18, 10, 0).obj('chair_dining', 18, 9, 0).obj('chair_dining', 19, 9, 0)
    .obj('chair_dining', 18, 11, 2).obj('chair_dining', 19, 11, 2).obj('ceiling_light', 18, 10).obj('vase', 19, 10, 0);
  // living
  h.obj('sofa_2', 10, 12, 2).obj('tv_flat', 10, 9, 0).obj('chair_lounge', 13, 11, 3).obj('table_end', 12, 12, 2)
    .obj('lamp_table', 12, 12, 2).obj('rug_rect', 10, 10, 1).obj('lamp_floor', 9, 12).obj('plant_floor', 9, 9)
    .obj('painting', 9, 9, 1).obj('bookshelf', 14, 9, 0).obj('ceiling_light', 11, 11).obj('clock_wall', 13, 9, 0)
    .obj('phone_wall', 17, 6, 1);
  // back yard
  h.obj('bench_outdoor', 19, 2, 0).obj('plant_floor', 18, 1).obj('plant_floor', 22, 1);
  h.fence(0, 0, 30, 0).fence(0, 0, 0, 12).fence(30, 0, 30, 9)
    .plant('tree', 4, 4, 1.2).plant('tree', 26, 4, 1).plant('tree', 4.5, 16, 1.1).plant('tree', 28, 15, 0.9)
    .plant('shrub', 10, 13.7).plant('shrub', 12.5, 13.7).plant('shrub', 19.5, 13.7).plant('shrub', 21.6, 12)
    .plant('hedge', 1, 18).plant('hedge', 2.5, 18);
  h.roof(v.roofStyle ?? 'gable', v.roof ?? '#6c727b');
  return h.done({ street: 's', style: v.style ?? 'starter' });
}

/** A two-bedroom family home: bedrooms at the back, open kitchen/dining/living at the front. */
function linden(v = {}) {
  const h = draft({ id: 'lot2', name: '27 Linden Street', w: 30, d: 20, ...v });
  const ext = EXT('brick_red');
  h.rect(8, 3, 21, 13, ext)
    .wall(13, 3, 13, 8, ext).wall(16, 3, 16, 8, ext).wall(8, 8, 13, 8, ext).wall(16, 8, 21, 8, ext).wall(13, 6, 16, 6, ext);
  h.open(14.5, 13, 'door_glass').open(13, 7, 'door_basic').open(16, 7, 'door_basic').open(14.5, 6, 'door_basic')
    .open(10, 3, 'window_basic').open(8, 5.5, 'window_basic').open(14.5, 3, 'window_basic')
    .open(18.5, 3, 'window_wide').open(21, 5.5, 'window_basic')
    .open(10.5, 13, 'window_wide').open(18, 13, 'window_wide').open(8, 10.5, 'window_basic').open(21, 10, 'window_basic');
  h.floor(8, 3, 21, 13, 'walnut_planks').floor(8, 3, 13, 8, 'carpet_beige').floor(16, 3, 21, 8, 'carpet_blue')
    .floor(13, 3, 16, 6, 'tile_checker').floor(17, 8, 21, 13, 'tile_white')
    .paint(10, 5, 'paint_blush').paint(18, 5, 'paint_sky').paint(14.5, 4.5, 'tile_white').paint(12, 11, 'paint_cream');
  h.floor(13, 13, 17, 15, 'stone_patio').floor(14, 15, 16, 20, 'stone_patio').floor(23, 9, 26, 20, 'concrete')
    .floor(3, 9, 7, 13, 'stone_patio');
  // master bedroom
  h.obj('bed_double', 9, 3, 0).obj('nightstand', 8, 3, 0).obj('nightstand', 11, 3, 0).obj('lamp_table', 8, 3, 0).obj('lamp_table', 11, 3, 0)
    .obj('dresser', 9, 7, 2).obj('plant_floor', 12, 3).obj('ceiling_light', 10, 5).obj('rug_rect', 9, 5, 1).obj('painting', 8, 6, 1);
  // bath
  h.obj('shower_stall', 13, 3, 0).obj('toilet_basic', 14, 3, 0).obj('sink_bathroom', 15, 3, 0).obj('mirror_wall', 15, 3, 0)
    .obj('ceiling_light', 14, 4);
  // kids' room
  h.obj('bed_single', 17, 3, 0).obj('bed_single', 19, 3, 0).obj('nightstand', 18, 3, 0).obj('lamp_table', 18, 3, 0)
    .obj('desk', 17, 7, 2).obj('chair_desk', 17, 6, 0).obj('computer_desktop', 17, 7, 2).obj('toy_box', 20, 7, 2)
    .obj('rug_round', 18, 5).obj('ceiling_light', 18, 5).obj('clock_wall', 20, 3, 0);
  // living
  h.obj('sofa_3', 8, 9, 1).obj('tv_flat', 12, 9, 3).obj('table_coffee', 10, 10, 1).obj('rug_rect', 9, 9, 0)
    .obj('lamp_floor', 8, 12).obj('bookshelf', 8, 8, 1).obj('plant_floor', 12, 12).obj('ceiling_light', 10, 10)
    .obj('stereo', 12, 11, 3).obj('painting', 12, 8, 0);
  // dining
  h.obj('table_dining_4', 15, 9, 1).obj('chair_dining', 14, 9, 1).obj('chair_dining', 14, 10, 1)
    .obj('chair_dining', 16, 9, 3).obj('chair_dining', 16, 10, 3).obj('ceiling_light', 15, 10).obj('vase', 15, 9, 1);
  // kitchen
  h.obj('fridge_deluxe', 20, 8, 3).obj('counter_kitchen', 20, 9, 3).obj('stove_basic', 20, 10, 3).obj('counter_kitchen', 20, 11, 3)
    .obj('sink_kitchen', 20, 12, 3).obj('counter_island', 17, 10, 0).obj('microwave', 20, 9, 3).obj('trash_can', 19, 12, 2)
    .obj('dishwasher', 17, 12, 2).obj('ceiling_light', 18, 11).obj('plant_small', 17, 10, 0);
  // patio
  h.obj('bench_outdoor', 4, 12, 2).obj('plant_floor', 3, 9).obj('table_end', 6, 12);
  h.fence(0, 0, 30, 0).fence(0, 0, 0, 14).fence(30, 0, 30, 8)
    .plant('tree', 3, 3, 1.3).plant('tree', 25, 3, 1.1).plant('tree', 27.5, 16, 1).plant('tree', 4, 17, 0.9)
    .plant('shrub', 9, 13.7).plant('shrub', 12, 13.7).plant('shrub', 18, 13.7).plant('shrub', 20.5, 13.7)
    .plant('hedge', 7.5, 2).plant('hedge', 22, 2);
  h.roof(v.roofStyle ?? 'hip', v.roof ?? '#7d665a');
  return h.done({ street: 's', style: v.style ?? 'family' });
}

/** A two-storey home: open ground floor with powder room, three rooms and a bath upstairs. */
function juniper(v = {}) {
  const h = draft({ id: 'lot3', name: '8 Juniper Drive', w: 32, d: 22, ...v });
  const ext = EXT('siding_grey');
  // ground floor
  h.rect(9, 5, 21, 14, ext).wall(12, 5, 12, 8, ext).wall(9, 8, 12, 8, ext);
  h.open(15.5, 14, 'door_glass').open(10.5, 8, 'door_basic').open(20, 5, 'door_double')
    .open(16.5, 5, 'window_wide').open(10.5, 5, 'window_basic').open(9, 12, 'window_basic')
    .open(11.5, 14, 'window_wide').open(19, 14, 'window_wide').open(21, 7.5, 'window_basic').open(21, 11, 'window_tall');
  h.floor(9, 5, 21, 14, 'oak_planks').floor(9, 5, 12, 8, 'tile_slate').floor(13, 5, 20, 9, 'tile_white')
    .paint(10.5, 6.5, 'tile_white');
  // upstairs: floor first (it needs the rooms below), then walls
  h.floor(9, 5, 21, 14, 'oak_planks', 1);
  h.stairs(12, 6, 0);
  h.rect(9, 5, 21, 14, ext, 1).wall(12, 5, 12, 11, ext, 1).wall(9, 11, 13, 11, ext, 1).wall(13, 11, 13, 14, ext, 1)
    .wall(15, 5, 15, 14, ext, 1).wall(15, 11, 21, 11, ext, 1);
  h.open(12, 10.25, 'door_basic', 1).open(13, 12.5, 'door_basic', 1).open(15, 6.5, 'door_basic', 1).open(15, 12.5, 'door_basic', 1)
    .open(9, 8, 'window_basic', 1).open(10.5, 5, 'window_basic', 1).open(10, 14, 'window_basic', 1)
    .open(18, 5, 'window_wide', 1).open(21, 8, 'window_basic', 1).open(18, 14, 'window_wide', 1).open(21, 12.5, 'window_basic', 1)
    .open(13.5, 14, 'window_tall', 1).open(13.5, 5, 'window_basic', 1);
  h.floor(9, 5, 12, 11, 'carpet_blue', 1).floor(9, 11, 13, 14, 'tile_checker', 1).floor(15, 5, 21, 11, 'carpet_beige', 1)
    .paint(10.5, 8, 'paint_sky', 1).paint(11, 12.5, 'tile_white', 1).paint(18, 8, 'paint_sage', 1).paint(18, 12.5, 'wood_panel', 1);
  // outside
  h.floor(14, 14, 18, 16, 'stone_patio').floor(15, 16, 17, 22, 'stone_patio').floor(24, 10, 27, 22, 'concrete')
    .floor(15, 1, 24, 5, 'stone_patio');
  // ground floor: powder room
  h.obj('toilet_basic', 9, 5, 0).obj('sink_bathroom', 11, 5, 0).obj('mirror_wall', 11, 5, 0);
  // kitchen
  h.obj('fridge_deluxe', 14, 5, 0).obj('counter_kitchen', 15, 5, 0).obj('sink_kitchen', 16, 5, 0).obj('dishwasher', 17, 5, 0)
    .obj('stove_deluxe', 18, 5, 0).obj('microwave', 15, 5, 0).obj('counter_island', 15, 7, 0).obj('stool_bar', 15, 8, 2)
    .obj('trash_can', 13, 8, 1).obj('ceiling_light', 16, 7).obj('plant_small', 16, 7, 0);
  // dining
  h.obj('table_dining_6', 17, 10, 0).obj('chair_dining', 17, 9, 0).obj('chair_dining', 18, 9, 0).obj('chair_dining', 19, 9, 0)
    .obj('chair_dining', 17, 11, 2).obj('chair_dining', 18, 11, 2).obj('chair_dining', 19, 11, 2).obj('ceiling_light', 18, 10)
    .obj('vase', 18, 10, 0).obj('plant_floor', 20, 13);
  // living
  h.obj('sofa_3', 9, 10, 1).obj('tv_flat', 13, 10, 3).obj('table_coffee', 11, 11, 1).obj('rug_rect', 10, 10, 0)
    .obj('lamp_floor', 9, 13).obj('chair_lounge', 12, 13, 2).obj('ceiling_light', 11, 11).obj('bookshelf', 9, 9, 1)
    .obj('piano', 13, 13, 2).obj('painting', 9, 13, 1);
  // upstairs: bedroom B
  h.obj('bed_single', 9, 5, 0, 1).obj('nightstand', 10, 5, 0, 1).obj('lamp_table', 10, 5, 0, 1).obj('desk', 9, 9, 1, 1)
    .obj('chair_desk', 10, 9, 3, 1).obj('computer_desktop', 9, 9, 1, 1).obj('dresser', 11, 6, 3, 1).obj('ceiling_light', 10, 7, 0, 1);
  // bath
  h.obj('bathtub', 9, 13, 2, 1).obj('toilet_basic', 12, 13, 2, 1).obj('sink_bathroom', 11, 11, 0, 1).obj('mirror_wall', 11, 11, 0, 1)
    .obj('ceiling_light', 10, 12, 0, 1);
  // master
  h.obj('bed_double', 17, 5, 0, 1).obj('nightstand', 16, 5, 0, 1).obj('nightstand', 19, 5, 0, 1).obj('lamp_table', 16, 5, 0, 1)
    .obj('lamp_table', 19, 5, 0, 1).obj('dresser', 19, 10, 2, 1).obj('chair_lounge', 20, 8, 3, 1).obj('plant_floor', 20, 5, 0, 1)
    .obj('rug_rect', 17, 7, 1, 1).obj('ceiling_light', 18, 8, 0, 1).obj('painting', 15, 8, 1, 1);
  // study
  h.obj('desk', 17, 13, 2, 1).obj('chair_desk', 17, 12, 0, 1).obj('computer_desktop', 17, 13, 2, 1).obj('bookshelf', 20, 11, 0, 1)
    .obj('easel', 20, 13, 3, 1).obj('ceiling_light', 18, 12, 0, 1);
  // landing
  h.obj('plant_floor', 14, 5, 0, 1);
  // back patio
  h.obj('table_dining_4', 17, 2, 0).obj('chair_dining', 17, 1, 0).obj('chair_dining', 18, 1, 0).obj('chair_dining', 17, 3, 2)
    .obj('chair_dining', 18, 3, 2).obj('bench_outdoor', 21, 1, 0);
  h.fence(0, 0, 32, 0).fence(0, 0, 0, 13).fence(32, 0, 32, 9)
    .plant('tree', 4, 4, 1.3).plant('tree', 28, 4, 1.2).plant('tree', 4, 18, 1).plant('tree', 29.5, 18.5, 0.9).plant('tree', 11, 1.5, 0.8)
    .plant('shrub', 10, 14.7).plant('shrub', 12.5, 14.7).plant('shrub', 19, 14.7).plant('shrub', 21.6, 13)
    .plant('hedge', 8, 20.5).plant('hedge', 9.5, 20.5).plant('hedge', 21, 20.5);
  h.roof(v.roofStyle ?? 'gable', v.roof ?? '#5a6170');
  return h.done({ street: 's', style: v.style ?? 'two_storey' });
}

/**
 * More homes on the street: the three plans again, flipped east-west and refinished (outside, floors, paint, roof) and
 * refurnished with other pieces of the same size, so no two houses look alike. GAME CONTENT.
 */
export const STARTER_VARIANTS = [
  { plan: maple, id: 'lot4', name: '5 Rowan Court', mirror: true, style: 'cottage', roof: '#8a5a44', roofStyle: 'hip',
    mat: { siding_blue: 'siding_white', oak_planks: 'walnut_planks', carpet_beige: 'carpet_blue', paint_sage: 'paint_sky', tile_slate: 'tile_checker' },
    swap: { sofa_2: 'loveseat', fridge_basic: 'fridge_deluxe', bed_double: 'bed_double_deluxe', lamp_floor: 'lamp_floor_arc', plant_floor: 'plant_tall' } },
  { plan: linden, id: 'lot5', name: '31 Alder Lane', mirror: true, style: 'family', roof: '#4f5a66', roofStyle: 'gable',
    mat: { brick_red: 'siding_grey', walnut_planks: 'oak_planks', paint_blush: 'paint_sage', paint_sky: 'wallpaper_stripe', paint_cream: 'paint_white', tile_checker: 'tile_white' },
    swap: { bed_single: 'bed_bunk', sofa_3: 'sofa_3_deluxe', chair_dining: 'chair_dining_designer', toy_box: 'dollhouse' } },
  { plan: linden, id: 'lot6', name: '14 Hawthorn Road', style: 'family', roof: '#6b4a3a', roofStyle: 'gable',
    mat: { brick_red: 'siding_white', walnut_planks: 'oak_planks', carpet_blue: 'carpet_beige', paint_blush: 'wallpaper_floral', paint_sky: 'paint_sage', tile_checker: 'tile_slate' },
    swap: { bed_double: 'bed_double_deluxe', computer_desktop: 'computer_deluxe', stove_basic: 'stove_deluxe', toy_box: 'kids_table', chair_dining: 'chair_dining_designer' } },
  { plan: juniper, id: 'lot7', name: '40 Sycamore Street', mirror: true, style: 'two_storey', roof: '#3f4b3e', roofStyle: 'hip',
    mat: { siding_grey: 'brick_red', oak_planks: 'walnut_planks', paint_sage: 'wallpaper_floral', paint_sky: 'paint_cream', carpet_blue: 'carpet_beige' },
    swap: { piano: 'aquarium', easel: 'guitar', chair_lounge: 'chair_lounge_deluxe', table_coffee: 'table_coffee_glass', fridge_deluxe: 'fridge_basic' } },
];

/** starterHomes() -> [Lot & { objects: ObjectInstance[] }]: the furnished homes, fresh copies each call. */
export function starterHomes() {
  return [maple(), linden(), juniper(), ...STARTER_VARIANTS.map(({ plan, ...v }) => plan(v))];
}

/** Empty lots of different sizes (a few trees, a lawn, the street on the south edge). */
export function emptyLots() {
  return EMPTY_LOTS.map((e, i) => {
    let lot = emptyLot({ id: e.id, w: e.w, d: e.d, name: e.name });
    const trees = [[3, 3, 1.1], [e.w - 4, 4, 1], [e.w * 0.5, 2.5, 0.9]].slice(0, 2 + (i % 2));
    for (const [x, z, s] of trees) lot = addLandscape(lot, { kind: 'tree', x, z, s });
    lot = { ...lot, street: 's', objects: [] };
    lot.price = lotValue(lot, []);
    lot.value = lot.price;
    return lot;
  });
}

/** Everything for a new neighborhood: the furnished homes first, then the empty lots. */
export const neighborhoodLots = () => [...starterHomes(), ...emptyLots()];

export { tileKey };
