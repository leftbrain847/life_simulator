// Furniture meshes for the game: a thin layer over the engine's furniture module (vendor/3d_engine/furniture.js) and
// its modern kit (vendor/3d_engine/kits/modern/), keeping the game's call signatures (catalog items in, meshes out).
//   installKits()                                   once at game start (buildFurniture also calls it)
//   buildFurniture(item, { color, device, animate }) -> THREE.Group, origin at the footprint's NW corner, front +z
//   placeTransform(item, x, z, rot) -> { px, pz, ry } (catalog.js); add objectElevation() for onSurface items
//   furnitureState(obj, state, item?), animateFurniture(t, camera), setLightBudget(n), forgetFurniture(obj)
//   ghostOf(obj, ok), colorFor(item, color), hasRecipe(item), triangleCount(obj), clearFurnitureCache()
//   setFurnitureEnvIntensity(v)                     environment-light strength on furniture materials (see below)
// The recipes, materials and states live in the engine; names, prices, ads and interactions stay in catalog.js.
import {
  useKit, CONTENT, buildFurniture as engineBuild, furnitureRecipe, furnitureColor, furnitureState as engineState,
  FURNITURE as ENGINE_FURNITURE, FURNITURE_MATERIALS,
} from '../../vendor/3d_engine/index.js';
import { modernKit } from '../../vendor/3d_engine/kits/modern/index.js';
import { CONFIG } from '../config.js';

export {
  animateFurniture, setLightBudget, forgetFurniture, triangleCount, ghostOf, clearFurnitureCache, furnitureTransform,
} from '../../vendor/3d_engine/index.js';
export { placeTransform } from '../content/catalog.js';

/** The engine's furniture settings, with the ceiling at the game's wall height. */
export const FURNITURE = { ...ENGINE_FURNITURE, ceilingHeight: CONFIG.lot.wallHeight };

/** Register the kits the game draws with (the modern furniture). Safe to call more than once. */
export function installKits() {
  if (!CONTENT.kits.includes(modernKit.name)) useKit(modernKit);
  return CONTENT;
}

/** The chosen colour as a hex string: color may be an index into item.colors, a hex string, or undefined. */
export const colorFor = (item, color) => furnitureColor(item.colors, color);

/** Does the item have its own recipe (in the engine's registry)? */
export const hasRecipe = (item) => { installKits(); return !!furnitureRecipe(item.mesh); };

// the catalog's geometric fields: passed to the engine only where they differ from the recipe's shape
const GEOMETRY = ['footprint', 'height', 'mountHeight', 'surfaceHeight', 'seatHeight', 'opening', 'light'];
const overrides = new WeakMap();
function shapeOf(item) {
  if (overrides.has(item)) return overrides.get(item);
  const r = furnitureRecipe(item.mesh), o = {};
  for (const f of GEOMETRY) if (item[f] !== undefined && JSON.stringify(item[f]) !== JSON.stringify(r[f])) o[f] = item[f];
  const shape = Object.keys(o).length ? o : undefined;
  overrides.set(item, shape);
  return shape;
}

/** Build (or clone from cache) the mesh for a catalog item. opts: { color, device: 'phone'|'desktop', animate }. */
export function buildFurniture(item, opts = {}) {
  installKits();
  if (!furnitureRecipe(item.mesh)) throw new Error(`no furniture recipe for ${item.id} (mesh ${item.mesh})`);
  const obj = engineBuild(item.mesh, { ...opts, color: colorFor(item, opts.color), shape: shapeOf(item), ceilingHeight: CONFIG.lot.wallHeight });
  obj.userData.itemId = item.id;
  if (envIntensity !== 1) applyEnv(obj);
  return obj;
}

/** Show a state on a built object ({ on, dirty, broken, fire, water, unmade, cooking }). item is no longer needed. */
export function furnitureState(obj, state = {}, item = null) { void item; return engineState(obj, state); }

// three 0.160 has no scene.environmentIntensity, so the environment's strength is set on the materials. They are
// shared by every view of the game; the buy thumbnails change it only for the moment they render (withEnvIntensity).
let envIntensity = 1;
const baseEnv = (m) => (m.userData.baseEnv ??= m.envMapIntensity ?? 1);
function applyEnv(obj, k = envIntensity) {
  obj.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) m.envMapIntensity = baseEnv(m) * k; });
}
/** Environment-light strength on furniture built from now on (and on the objects passed). 1 = the materials' own. */
export function setFurnitureEnvIntensity(v, objects = []) { envIntensity = v; for (const o of objects) applyEnv(o); }
/** Run fn with obj's materials at environment strength v, then put them back (for offscreen renders). */
export function withEnvIntensity(obj, v, fn) {
  applyEnv(obj, v);
  try { return fn(); } finally { applyEnv(obj, envIntensity); }
}

export { FURNITURE_MATERIALS };
