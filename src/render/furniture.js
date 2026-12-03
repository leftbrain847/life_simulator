// Furniture meshes: buildFurniture(item, { color, device }) -> THREE.Object3D, plus visible states and animation.
// Origin at the footprint's north-west corner on the floor; at rot 0 the front faces +z. Position the object with
// placeTransform() from src/content/catalog.js (x, z, rot -> px, pz, ry) and add objectElevation() for onSurface items.
// Prototypes are cached per (item, colour, device); each call returns a clone sharing geometry and materials.
import * as THREE from 'three';
import { Kit } from './furniture/parts.js';
import { RECIPES } from './furniture/recipes.js';
import { FURNITURE } from './furniture/config.js';

import { registerAmbient } from './furniture/state.js';
export { furnitureState, animateFurniture, setLightBudget, forgetFurniture } from './furniture/state.js';
export { FURNITURE } from './furniture/config.js';

const protos = new Map();

/** The chosen colour as a hex string: color may be an index into item.colors, a hex string, or undefined. */
export function colorFor(item, color) {
  if (typeof color === 'number') return item.colors[((color % item.colors.length) + item.colors.length) % item.colors.length];
  if (typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)) return color;
  return item.colors[0];
}

/** Build (or clone from cache) the mesh for a catalog item. opts: { color, device: 'phone'|'desktop' }. */
export function buildFurniture(item, opts = {}) {
  const device = opts.device === 'phone' ? 'phone' : 'desktop';
  const color = colorFor(item, opts.color);
  const key = `${item.id}|${color}|${device}`;
  let proto = protos.get(key);
  if (!proto) {
    proto = makeProto(item, color, device);
    protos.set(key, proto);
  }
  const obj = proto.clone(true);
  obj.userData = { ...proto.userData, state: {}, parts: {} };
  obj.traverse((o) => { if (o.isMesh && o.name) (obj.userData.parts[o.name] ||= []).push(o); });
  if (opts.animate !== false) registerAmbient(obj);
  return obj;
}

function makeProto(item, color, device) {
  const recipe = RECIPES[item.mesh] || RECIPES._fallback;
  const k = new Kit(item, { device, color });
  recipe(k, item, color);
  const g = k.build();
  delete g.userData.parts; // rebuilt per clone (userData is JSON-copied by clone())
  g.name = `furniture:${item.id}`;
  g.userData.itemId = item.id;
  g.userData.furniture = true;
  g.userData.color = color;
  g.userData.device = device;
  g.userData.recipe = RECIPES[item.mesh] ? item.mesh : '_fallback';
  if (item.light) g.userData.lamp = { ...item.light };
  return g;
}

/** Does the item have its own recipe (not the fallback box)? */
export const hasRecipe = (item) => !!RECIPES[item.mesh];

/** Triangles in a built object. */
export function triangleCount(obj) {
  let n = 0;
  obj.traverse((o) => { if (o.isMesh && o.visible) { const g = o.geometry; n += g.index ? g.index.count / 3 : g.attributes.position.count / 3; } });
  return n;
}

/** Drop cached prototypes (e.g. after a device change). Geometry is shared with live clones, so only call between scenes. */
export function clearFurnitureCache() {
  for (const p of protos.values()) p.traverse((o) => o.geometry && o.geometry.dispose());
  protos.clear();
}

/** A translucent copy for placement previews (green when ok, red when not). Shares geometry with the cache. */
const ghostMats = {};
export function ghostOf(obj, ok = true) {
  const key = ok ? 'ok' : 'bad';
  const m = ghostMats[key] ||= new THREE.MeshStandardMaterial({ color: ok ? FURNITURE.ghost.ok : FURNITURE.ghost.bad, transparent: true, opacity: FURNITURE.ghost.opacity, depthWrite: false, side: THREE.DoubleSide, roughness: 0.6, emissive: ok ? FURNITURE.ghost.ok : FURNITURE.ghost.bad, emissiveIntensity: 0.25 });
  obj.traverse((o) => { if (o.isMesh) { o.userData.realMat ??= o.material; o.material = m; o.castShadow = false; o.renderOrder = 2; } });
  return obj;
}
