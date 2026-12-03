// The game's wall and floor finishes: the engine's modern kit finishes (vendor/3d_engine/kits/modern/finishes.js:
// id, name, swatch colour, kind, look) with this game's prices. Pure data (no three) so the lot config, the build
// tools and materials.js share one table. Wall prices are per metre of wall side; floor prices per tile.
import { WALL_FINISHES, FLOOR_FINISHES } from '../../vendor/3d_engine/kits/modern/finishes.js';

export const FINISH_PRICES = {
  wall: {
    paint_white: 2, paint_cream: 2, paint_sage: 3, paint_sky: 3, paint_blush: 3, paint_charcoal: 3, wallpaper_stripe: 6,
    wallpaper_floral: 7, brick_red: 14, siding_white: 8, siding_blue: 8, siding_grey: 8, tile_white: 10, wood_panel: 12,
  },
  floor: {
    oak_planks: 12, walnut_planks: 16, tile_white: 10, tile_checker: 10, tile_slate: 14, carpet_beige: 8, carpet_blue: 8,
    concrete: 4, grass: 1, stone_patio: 9,
  },
};

const priced = (list, prices) => list.filter((f) => f.id in prices).map((f) => ({ ...f, price: prices[f.id] }));
export const WALL_MATERIALS = priced(WALL_FINISHES, FINISH_PRICES.wall);
export const FLOOR_MATERIALS = priced(FLOOR_FINISHES, FINISH_PRICES.floor);

export const MATERIAL_BY_ID = {
  wall: Object.fromEntries(WALL_MATERIALS.map((m) => [m.id, m])),
  floor: Object.fromEntries(FLOOR_MATERIALS.map((m) => [m.id, m])),
};
