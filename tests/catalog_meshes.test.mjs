// Every catalog item has a mesh recipe that builds without a DOM, stays inside its footprint and its triangle budget.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CATALOG_LIST, CATALOG, placeTransform, rotatedFootprint } from '../src/content/catalog.js';
import { buildFurniture, hasRecipe, triangleCount, colorFor, furnitureState, FURNITURE } from '../src/render/furniture.js';

const bounds = (o) => { o.updateMatrixWorld(true); const b = new THREE.Box3(); o.traverse((m) => { if (m.isMesh && m.visible && !m.material.transparent) b.expandByObject(m); }); return b; };

test('meshes: every item has its own recipe and builds on phone and desktop within budget', () => {
  for (const it of CATALOG_LIST) {
    assert.ok(hasRecipe(it), `${it.id} has no recipe`);
    for (const device of ['phone', 'desktop']) {
      const o = buildFurniture(it, { device, animate: false });
      const n = triangleCount(o);
      assert.ok(n > 10, `${it.id} is empty`);
      assert.ok(n <= FURNITURE.quality[device].maxTris, `${it.id} ${device}: ${n} triangles`);
      let meshes = 0; o.traverse((m) => { if (m.isMesh) meshes++; });
      assert.ok(meshes <= 16, `${it.id}: ${meshes} draw calls`);
    }
  }
});

test('meshes: origin at the footprint NW corner, inside the footprint, front towards +z', () => {
  const t = 0.07;
  for (const it of CATALOG_LIST) {
    if (it.opening) continue;
    const b = bounds(buildFurniture(it, { device: 'phone', animate: false }));
    const [w, d] = it.footprint;
    assert.ok(b.min.y > -0.012, `${it.id} goes below the floor`);
    if (!it.overhang) assert.ok(b.min.x > -t && b.min.z > -t && b.max.x < w + t && b.max.z < d + t, `${it.id} leaves its footprint: ${b.min.x.toFixed(2)},${b.min.z.toFixed(2)} .. ${b.max.x.toFixed(2)},${b.max.z.toFixed(2)}`);
    const top = it.wallMounted ? it.mountHeight + it.height : it.ceiling ? FURNITURE.ceilingHeight : it.height;
    if (it.family !== 'stairs') assert.ok(b.max.y < top + 0.3, `${it.id} is taller than its height (${b.max.y.toFixed(2)} > ${top})`);
    if (it.wallMounted) assert.ok(b.min.z >= FURNITURE.wallGap - 0.01 && b.max.z < 0.45, `${it.id} should hang on the north wall`);
    if (it.ceiling) assert.ok(b.max.y > FURNITURE.ceilingHeight - 0.05, `${it.id} should hang from the ceiling`);
  }
});

test('meshes: openings are centred on the wall line', () => {
  for (const it of CATALOG_LIST.filter((i) => i.opening)) {
    const b = bounds(buildFurniture(it, { device: 'phone', animate: false }));
    assert.ok(Math.abs(b.min.x + b.max.x) < 0.02 && Math.abs(b.min.z + b.max.z) < 0.12, `${it.id} not centred`);
    assert.ok(b.max.x - b.min.x >= it.opening.width, `${it.id} narrower than its opening`);
  }
});

test('meshes: clones share geometry, colours pick swatches, placement lands on the tiles', () => {
  const it = CATALOG.sofa_3;
  const a = buildFurniture(it, { color: 1, animate: false }), b = buildFurniture(it, { color: 1, animate: false });
  const ga = [], gb = []; a.traverse((m) => m.isMesh && ga.push(m.geometry)); b.traverse((m) => m.isMesh && gb.push(m.geometry));
  assert.equal(ga[0], gb[0]);
  assert.equal(colorFor(it, 1), it.colors[1]); assert.equal(colorFor(it, -1), it.colors[it.colors.length - 1]); assert.equal(colorFor(it, '#123456'), '#123456');
  for (let r = 0; r < 4; r++) {
    const o = buildFurniture(it, { animate: false }), p = placeTransform(it, 5, 7, r);
    o.position.set(p.px, 0, p.pz); o.rotation.y = p.ry;
    const bb = bounds(o), [w, d] = rotatedFootprint(it, r);
    assert.ok(bb.min.x > 5 - 0.07 && bb.max.x < 5 + w + 0.07 && bb.min.z > 7 - 0.07 && bb.max.z < 7 + d + 0.07, `rot ${r}`);
  }
});

test('states: lamps, screens, beds, water and damage toggle visible parts', () => {
  const bed = buildFurniture(CATALOG.bed_double, { animate: false });
  const vis = (o, n) => (o.userData.parts[n] || []).some((m) => m.visible);
  assert.ok(vis(bed, 'duvet') && !vis(bed, 'duvet_unmade'));
  furnitureState(bed, { unmade: true });
  assert.ok(!vis(bed, 'duvet') && vis(bed, 'duvet_unmade') && vis(bed, 'pillows_unmade'));
  const tv = buildFurniture(CATALOG.tv_flat, { animate: false }), off = tv.userData.parts.screen[0].material;
  furnitureState(tv, { on: true }, CATALOG.tv_flat);
  assert.notEqual(tv.userData.parts.screen[0].material, off);
  furnitureState(tv, { on: false }, CATALOG.tv_flat);
  assert.equal(tv.userData.parts.screen[0].material, off);
  const lamp = buildFurniture(CATALOG.lamp_floor, { animate: false });
  furnitureState(lamp, { on: true }, CATALOG.lamp_floor);
  let lights = 0; lamp.traverse((o) => { if (o.isPointLight) lights++; });
  assert.equal(lights, 1);
  const tub = buildFurniture(CATALOG.bathtub, { animate: false });
  assert.ok(!vis(tub, 'water')); furnitureState(tub, { water: true }); assert.ok(vis(tub, 'water'));
  const fridge = buildFurniture(CATALOG.fridge_basic, { animate: false });
  furnitureState(fridge, { broken: true, fire: true, dirty: true }, CATALOG.fridge_basic);
  for (const n of ['state:broken', 'state:fire', 'state:dirty']) assert.ok(fridge.getObjectByName(n), n);
  furnitureState(fridge, { broken: false, fire: false, dirty: false }, CATALOG.fridge_basic);
  for (const n of ['state:broken', 'state:fire', 'state:dirty']) assert.ok(!fridge.getObjectByName(n), n);
});

test('engine: the vendored copy is untouched, the modern kit is installed once, catalog geometry reaches the engine', async () => {
  const { checkVendor } = await import('../vendor/3d_engine/check_vendor.mjs');
  const v = checkVendor(new URL('../vendor/3d_engine/', import.meta.url));
  assert.deepEqual(v.problems, []); assert.ok(v.kits.includes('modern'));
  const { installKits } = await import('../src/render/furniture.js');
  const kits = installKits().kits.filter((k) => k === 'modern').length; installKits();
  assert.equal(kits, 1); assert.equal(installKits().kits.filter((k) => k === 'modern').length, 1);
  // a catalog item whose footprint differs from the recipe's gets the catalog's (a wider bench)
  const wide = { ...CATALOG.bench_outdoor, id: 'bench_wide', footprint: [3, 1] };
  assert.ok(bounds(buildFurniture(wide, { device: 'phone', animate: false })).max.x > CATALOG.bench_outdoor.footprint[0] + 0.2);
  assert.equal(buildFurniture(CATALOG.sofa_3, { animate: false }).userData.itemId, 'sofa_3');
});

test('engine: environment strength is set per material and offscreen renders put it back', async () => {
  const { setFurnitureEnvIntensity, withEnvIntensity } = await import('../src/render/furniture.js');
  const o = buildFurniture(CATALOG.table_coffee, { animate: false }), mats = [];
  o.traverse((m) => { if (m.isMesh) mats.push(m.material); });
  const before = mats.map((m) => m.envMapIntensity);
  let during;
  withEnvIntensity(o, 0.5, () => { during = mats.map((m) => m.envMapIntensity); });
  assert.deepEqual(during, before.map((x) => x * 0.5)); assert.deepEqual(mats.map((m) => m.envMapIntensity), before);
  setFurnitureEnvIntensity(0.25, [o]); assert.deepEqual(mats.map((m) => m.envMapIntensity), before.map((x) => x * 0.25));
  setFurnitureEnvIntensity(1, [o]); assert.deepEqual(mats.map((m) => m.envMapIntensity), before);
});
