// Lot materials: the 3D engine's createLotMaterials (vendor/3d_engine/lot_materials.js: procedural canvas finishes
// with normal maps, roofs, lawn, trims) fed the modern kit's finishes. Optionally a few finishes use the CC0 Poly
// Haven photo textures in public/assets/tex (see public/assets/CREDITS.md) instead: MATERIALS_CONFIG.photo lists them.
import * as THREE from 'three';
import { createLotMaterials } from '../../vendor/3d_engine/lot_materials.js';
import { FINISHES } from '../../vendor/3d_engine/kits/modern/finishes.js';

export { WALL_MATERIALS, FLOOR_MATERIALS, MATERIAL_BY_ID } from './material_kit.js';

export const MATERIALS_CONFIG = {
  // wall finish id -> photo texture folder (diff / nor / arm .jpg, s/ for phones); empty = all procedural
  photo: { wall: { brick_red: { tex: 'red_brick_03', scale: 1.1 } } },
  anisotropy: { desktop: 8, phone: 4 },
};

/**
 * createMaterials({ device: 'phone'|'desktop', texBase, photo }) -> the library createLotView takes
 * (wall(id), floor(id), roof(color), terrain(grass), trims, swatch, dispose). photo: false = procedural only.
 */
export function createMaterials({ device = 'desktop', texBase, photo = MATERIALS_CONFIG.photo } = {}) {
  const base = createLotMaterials({ device, finishes: FINISHES });
  if (!photo || typeof document === 'undefined') return base;
  const phone = device === 'phone';
  const dir = texBase ?? `${(import.meta.env && import.meta.env.BASE_URL) || './'}assets/tex/`;
  const loader = new THREE.TextureLoader();
  const own = new Map();
  const textures = [];
  const file = (name, map, scale, srgb) => {
    const t = loader.load(`${dir}${name}/${phone ? 's/' : ''}${map}.jpg`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1 / scale, 1 / scale);
    t.anisotropy = MATERIALS_CONFIG.anisotropy[phone ? 'phone' : 'desktop'];
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    textures.push(t);
    return t;
  };
  const photoWall = (id) => {
    if (!own.has(id)) {
      const P = photo.wall[id];
      const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
      m.name = `wall:${id}`;
      m.map = file(P.tex, 'diff', P.scale, true);
      m.normalMap = file(P.tex, 'nor', P.scale, false);
      if (!phone) m.roughnessMap = file(P.tex, 'arm', P.scale, false);
      own.set(id, m);
    }
    return own.get(id);
  };
  const lib = Object.create(base);
  lib.wall = (id) => (photo.wall?.[id] ? photoWall(id) : base.wall(id));
  lib.dispose = () => { for (const m of own.values()) m.dispose(); for (const t of textures) t.dispose(); own.clear(); base.dispose(); };
  return lib;
}
