// The one seam between live mode and the other agents' modules. Each slot takes the real module when its file
// exists in the tree (Vite's import.meta.glob finds it at build time) and falls back to the stand-in under _stubs/.
// When every real module is merged the stubs are unused; to drop them, replace each `pick(...)` with a plain import.
import * as stubSim from './_stubs/sim.js';
import * as stubLot from './_stubs/lot.js';
import * as stubCatalog from './_stubs/catalog.js';
const real = {
  sim: import.meta.glob('../sim/index.js', { eager: true }),
  lot: import.meta.glob('../lot/index.js', { eager: true }),
  catalog: import.meta.glob('../content/catalog.js', { eager: true }),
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
// the lot model resolves furniture footprints and layers from the real catalog (ids it lacks fall back to its own
// stub); it reads the catalog's layer flags (ceiling, isSurface) itself
lotApi.useGameCatalog?.(catalogById);

// ------------------------------------------------------------------ the 3D side, loaded on demand
// three.js, the renderer, furniture, people, buy and build are about two thirds of the game's code and nothing on the
// title or neighborhood screens needs them: they load in the background after the title shows (load3d) and the
// creator loads when it opens (loadCreator). Until then these bindings are null.
export let lotView = null, furniture = null, people = null, buildMode = null, buyMode = null, creator = null, render = null;
let materialsMod = {};
const parts3d = [
  ['render', () => import('../render/index.js')],
  ['lotView', () => import('../render/lot_view.js')],
  ['furniture', () => import('../render/furniture.js')],
  ['people', () => import('../render/people.js')],
  ['materials', () => import('../render/materials.js')],
  ['buy', () => import('../ui/buy.js')],
  ['build', () => import('../ui/build.js')],
];
let loading3d = null;
/** Load the 3D modules once; onProgress(done, total) as each arrives. Resolves when all are in. */
export function load3d(onProgress = () => {}) {
  if (!loading3d) {
    let done = 0;
    loading3d = Promise.all(parts3d.map(([key, load]) => load().then((mod) => {
      if (key === 'render') render = mod; else if (key === 'lotView') lotView = mod; else if (key === 'furniture') furniture = mod;
      else if (key === 'people') people = mod; else if (key === 'materials') materialsMod = mod; else if (key === 'buy') buyMode = mod; else buildMode = mod;
      using[key] = 'real'; loading3d.done = ++done; onProgress(done, parts3d.length);
    }))).then(() => { furniture.installKits?.(); return true; });
    loading3d.done = 0; loading3d.total = parts3d.length;
  }
  return loading3d;
}
/** Is the 3D side in? */
export const ready3d = () => !!(render && lotView && furniture && people && buyMode && buildMode);
let loadingCreator = null;
/** The creator (it brings its own 3D stage, so the 3D side first). */
export function loadCreator() {
  return (loadingCreator ||= load3d().then(() => import('../creator/index.js')).then((mod) => { creator = mod; using.creator = 'real'; return mod; }));
}

const materialLibs = {};
/** The lot view's material library for a device (one per device, made on first use), or null without one. */
export function materialsFor(device) {
  if (!materialsMod.createMaterials) return null;
  return (materialLibs[device] ||= materialsMod.createMaterials({ device }));
}
/** Height of one storey in metres: the lot model's, else the game config's wall height. */
export const levelHeight = lotApi.LOT?.levelHeight || 0;
