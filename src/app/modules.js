// The one seam between live mode and the other agents' modules. Each slot takes the real module when its file
// exists in the tree (Vite's import.meta.glob finds it at build time) and falls back to the stand-in under _stubs/.
// When every real module is merged the stubs are unused; to drop them, replace each `pick(...)` with a plain import.
import * as stubSim from './_stubs/sim.js';
import * as stubLot from './_stubs/lot.js';
import * as stubCatalog from './_stubs/catalog.js';
import * as stubLotView from './_stubs/lot_view.js';
import * as stubFurniture from './_stubs/furniture.js';
import * as stubPeople from './_stubs/people.js';
import * as stubCreator from './_stubs/creator.js';
import * as stubBuild from './_stubs/build.js';
import * as stubBuy from './_stubs/buy.js';
import { lotCatalog } from './catalog_bridge.js';

const real = {
  sim: import.meta.glob('../sim/index.js', { eager: true }),
  lot: import.meta.glob('../lot/index.js', { eager: true }),
  catalog: import.meta.glob('../content/catalog.js', { eager: true }),
  lotView: import.meta.glob('../render/lot_view.js', { eager: true }),
  furniture: import.meta.glob('../render/furniture.js', { eager: true }),
  people: import.meta.glob('../render/people.js', { eager: true }),
  creator: import.meta.glob('../creator/index.js', { eager: true }),
  build: import.meta.glob('../ui/build.js', { eager: true }),
  buy: import.meta.glob('../ui/buy.js', { eager: true }),
  materials: import.meta.glob('../render/materials.js', { eager: true }),
};
// a real module counts only if it exports what the contract names (a half-merged file falls back to the stub)
const need = { sim: 'createWorld', lot: 'starterHomes', catalog: null, lotView: 'createLotView', furniture: 'buildFurniture', people: 'createPeople', creator: 'openCreator', build: 'openBuildMode', buy: 'openBuyMode', materials: 'createMaterials' };
export const using = {};
function pick(key, stub) {
  const mod = Object.values(real[key])[0];
  const ok = mod && (need[key] ? typeof mod[need[key]] === 'function' : true);
  using[key] = ok ? 'real' : 'stub';
  return ok ? mod : stub;
}

export const sim = pick('sim', stubSim);
export const lotApi = pick('lot', stubLot);
const catalogMod = pick('catalog', stubCatalog);
/** The catalog as an array of CatalogItem, whatever the module exports (CATALOG, catalog, default, or an id map). */
export const catalog = (() => {
  const c = catalogMod.CATALOG || catalogMod.catalog || catalogMod.ITEMS || catalogMod.default || [];
  return Array.isArray(c) ? c : Object.values(c);
})();
export const catalogById = Object.fromEntries(catalog.map((c) => [c.id, c]));
export const lotView = pick('lotView', stubLotView);
export const furniture = pick('furniture', stubFurniture);
export const people = pick('people', stubPeople);
export const creator = pick('creator', stubCreator);
export const buildMode = pick('build', stubBuild);
export const buyMode = pick('buy', stubBuy);

// the lot model resolves furniture footprints and layers from the real catalog (ids it lacks fall back to its own
// stub); lotCatalog adds the layer tags it reads (see catalog_bridge.js)
lotApi.useGameCatalog?.(lotCatalog(catalogById));

const materialsMod = pick('materials', {});
const materialLibs = {};
/** The lot view's material library for a device (one per device, made on first use), or null without one. */
export function materialsFor(device) {
  if (!materialsMod.createMaterials) return null;
  return (materialLibs[device] ||= materialsMod.createMaterials({ device }));
}
/** Height of one storey in metres: the lot model's, else the game config's wall height. */
export const levelHeight = lotApi.LOT?.levelHeight || 0;
