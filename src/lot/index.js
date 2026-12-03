// The game's Lot API (ARCHITECTURE.md): the 3D engine's lot (vendor/3d_engine/lot.js: walls, openings, floors, rooms,
// stairs, roof plan, placement, walking, costs) configured with this game's prices, finish ids and room rules
// (./game_config.js), plus the starter homes and empty lots. Game code imports from here; the engine itself is never
// edited in this repo (re-vendor it instead).
import { configureLot, useCatalog } from '../../vendor/3d_engine/lot.js';
import { GAME_LOT } from './game_config.js';
import { STUB_CATALOG } from './_catalog_stub.js';

configureLot(GAME_LOT);
// until the real catalog is handed in (useGameCatalog(CATALOG) at boot), and for ids it lacks, use the local stub
useCatalog(null, STUB_CATALOG);

export * from '../../vendor/3d_engine/lot.js';
export { GAME_LOT, EMPTY_LOTS } from './game_config.js';
export { WALL_MATERIALS, FLOOR_MATERIALS, MATERIAL_BY_ID } from '../render/material_kit.js';
export { STUB_CATALOG } from './_catalog_stub.js';
export { starterHomes, emptyLots, neighborhoodLots } from './starters.js';

/** Hand the lot model the real catalog (src/content/catalog.js); ids it lacks still resolve from the stub. */
export const useGameCatalog = (catalog) => useCatalog(catalog, STUB_CATALOG);
