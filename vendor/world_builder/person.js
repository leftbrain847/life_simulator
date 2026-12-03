// Copied from world_builder web/street3d.js at commit a5d559c (read-only reference): the parts a packed MakeHuman
// person needs to draw (asset paths, skin under the clothes, hair cut-outs, cloth insides). The street itself is not
// copied. Changes: ASSET.person takes an explicit phone flag; no street materials.
import * as THREE from 'three';
import { phonePath } from '../3d_engine/budget.js';

export const ASSET = {
  person: (base, m) => phonePath(`${base}people/${m}/${m}.gltf`),
};
export function setBase() {}

/**
 * Hair, brows and lashes are alpha cut-outs drawn in the opaque pass (their glTF materials are BLEND; drawn opaque
 * without depth writes they read as bald patches).
 */
const HAIR_CUT = { alphaTest: 0.4 };

/** Clothing is double-sided; its inside reads as shadowed cloth, so a gap at a collar or cuff looks like fabric. */
const CLOTH_INSIDE = { shade: 0.35, names: /^(suit|shirt|shoes|hat)/ };
function darkInside(m) {
  m.side = THREE.DoubleSide;
  const prev = Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile') ? m.onBeforeCompile : null;
  const prevKey = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey') ? m.customProgramCacheKey : null;
  m.onBeforeCompile = (sh, r) => { prev?.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n  if (!gl_FrontFacing) diffuseColor.rgb *= ${CLOTH_INSIDE.shade.toFixed(3)};`); };
  m.customProgramCacheKey = () => `${prevKey ? prevKey.call(m) : ''}|clothInside`;
}
export function fitBody(root, o = {}) {
  let body = null; const worn = new Set();
  root.updateMatrixWorld(true);
  root.traverse((o) => { if (o.isSkinnedMesh && o.name === 'body') body = o; else if (o.isMesh && o.visible) worn.add(o.name); });
  const g = body?.geometry, a = g?.attributes._shrink, chans = String(body?.userData.shrink_channels || '').split(',').filter(Boolean);
  if (!a || (!chans.length && !body.userData.fitMasks)) return;
  const extra = o.extra ?? body.userData.fitExtra, fm = o.masks ?? body.userData.fitMasks, fo = o.follow ?? body.userData.fitFollow, on = chans.map((c, i) => (worn.has(c) ? i : -1)).filter((i) => i >= 0), ex = on.map((i) => extra?.[chans[i]] || 0), key = on.join(',') + '|' + ex.join(',') + (fm || fo ? '|designed' : ''); // a designed look re-fits on every change (build.js clears g.userData.fit)
  if (g.userData.fit === key) return;
  const pos = g.attributes.position, nor = g.attributes.normal;
  if (!g.userData.rest) { const r = new Float32Array(pos.count * 3); for (let i = 0; i < pos.count; i++) { r[i * 3] = pos.getX(i); r[i * 3 + 1] = pos.getY(i); r[i * 3 + 2] = pos.getZ(i); } g.userData.rest = r; }
  // metres -> the mesh's own (quantized) units: the rest skinning transform is a uniform scale
  const sk = body.skeleton, B = new THREE.Matrix4().multiplyMatrices(sk.bones[0].matrixWorld, sk.boneInverses[0]);
  const k = new THREE.Matrix4().copy(body.matrixWorld).multiply(body.bindMatrixInverse).multiply(B).multiply(body.bindMatrix).premultiply(new THREE.Matrix4().copy(root.matrixWorld).invert()).getMaxScaleOnAxis();
  const sc = (body.userData.shrink_scale || 0) / (k || 1), rest = g.userData.rest;
  // quantized (normalized) positions live in [-1, 1]: a sole sunk past -1 would wrap round to the top of the head
  const lim = pos.normalized ? 1 : Infinity, cl = (v) => Math.max(-lim, Math.min(lim, v));
  for (let i = 0; i < pos.count; i++) {
    let s = 0; on.forEach((c, j) => { const v = c === 0 ? a.getX(i) : c === 1 ? a.getY(i) : c === 2 ? a.getZ(i) : a.getW(i); if (v > 0) s = Math.max(s, v * sc + ex[j] / (k || 1)); }); if (fm) s = Math.max(s, fm[i] / (k || 1)); if (fo) s += fo[i] / (k || 1); pos.setXYZ(i, cl(rest[i * 3] - nor.getX(i) * s), cl(rest[i * 3 + 1] - nor.getY(i) * s), cl(rest[i * 3 + 2] - nor.getZ(i) * s));
  }
  pos.needsUpdate = true; g.userData.fit = key;
}

/** Shadows, hair cut-outs, cloth insides and the outfit's skin fit for a townsperson model. */
export function prepPerson(root) {
  fitBody(root);
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
    if (CLOTH_INSIDE.names.test(o.name) && !o.material.userData.inside) { darkInside(o.material); o.material.userData.inside = 1; }
    const m = o.material; if (/hair|brows|lashes/.test(o.name)) { m.alphaTest = HAIR_CUT.alphaTest; m.transparent = false; m.depthWrite = true; m.side = THREE.DoubleSide; m.alphaToCoverage = false; }
    if (/shoes/.test(o.name) && !m.userData.shoes) { m.color.multiplyScalar(0.55); m.userData.shoes = 1; }
    if (/body/.test(o.name)) { m.roughness = 0.5; }
  } });
}
