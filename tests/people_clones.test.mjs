// Neighbors are clones of one base model (vendor/world_builder/character/build.js clonePerson): reshaping one must
// leave every other alone. SkeletonUtils.clone shares the inverse binds and shapeBones edits them in place; ownInverses
// (as world_builder 619facc) gives each clone its own. Also keep(): a failed load is tried again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { ownInverses, keep } from '../vendor/world_builder/character/build.js';
import { shapeBones } from '../vendor/3d_engine/characters.js';

function base() { // a two-bone arm, skinned
  const a = new THREE.Bone(), b = new THREE.Bone(); a.name = 'LeftArm'; b.name = 'LeftForeArm'; b.position.y = 0.3; a.add(b);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0.3, 0, 0.05, 0.3, 0], 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
  const m = new THREE.SkinnedMesh(g, new THREE.MeshBasicMaterial()), root = new THREE.Group(); root.add(a, m); root.updateMatrixWorld(true);
  m.bind(new THREE.Skeleton([a, b])); return root;
}
const binds = (r) => { let s = null; r.traverse((m) => { if (m.isSkinnedMesh) s = m.skeleton; }); return s.boneInverses.map((x) => x.elements.slice()); };
const shapeLong = (r) => shapeBones(r, new Map([['LeftArm', { length: 1.5, girth: 1, size: 1 }]]));

test('reshaping one Neighbor clone leaves another unchanged (with ownInverses, as clonePerson does)', () => {
  const src = base(), a = ownInverses(SkeletonUtils.clone(src)), b = ownInverses(SkeletonUtils.clone(src));
  const before = binds(b);
  shapeLong(a);
  assert.notDeepEqual(binds(a), before, 'the shaped clone changed');
  assert.deepEqual(binds(b), before, 'the other clone did not');
});

test('without ownInverses the shape leaks (the bug this guards)', () => {
  const src = base(), a = SkeletonUtils.clone(src), b = SkeletonUtils.clone(src), before = binds(b);
  shapeLong(a);
  assert.notDeepEqual(binds(b), before);
});

test('keep(): a failed load is forgotten and tried again; a good one is kept', async () => {
  const m = new Map(); let n = 0;
  await assert.rejects(keep(m, 'x', () => { n++; return Promise.reject(new Error('404')); }));
  await Promise.resolve(); assert.equal(m.has('x'), false);
  assert.equal(await keep(m, 'x', () => { n++; return Promise.resolve(1); }), 1);
  assert.equal(await keep(m, 'x', () => { n++; return Promise.resolve(2); }), 1); assert.equal(n, 2);
});
