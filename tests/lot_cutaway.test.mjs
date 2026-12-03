import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as L from '../src/lot/index.js';
import { createLotView } from '../src/render/lot_view.js';

// a 6 x 5 room from (2,2) to (8,7) with a door in the south wall and a window in the north wall
function roomLot() {
  let lot = L.addRoomWalls(L.emptyLot({ id: 'c', w: 12, d: 10 }), 0, 2, 2, 8, 7);
  const south = lot.levels[0].walls.find((w) => w.z0 === 7 && w.z1 === 7);
  const north = lot.levels[0].walls.find((w) => w.z0 === 2 && w.z1 === 2);
  lot = L.addOpening(lot, 0, south.id, 3, 'door_basic');
  lot = L.addOpening(lot, 0, north.id, 3, 'window_basic');
  return lot;
}
const wallAt = (lot, pred) => lot.levels[0].walls.find(pred);

test('cutaway: modes cycle and unknown settings fall back to the start one', () => {
  assert.equal(L.nextWallMode('up'), 'cutaway');
  assert.equal(L.nextWallMode('cutaway'), 'down');
  assert.equal(L.nextWallMode('down'), 'up');
  assert.equal(L.wallModeOf('sideways'), L.WALLS.start);
  assert.equal(L.wallModeOf('down'), 'down');
});

test('cutaway: easeTo approaches the target frame-rate independently and snaps when close', () => {
  let a = 2.8, b = 2.8;
  for (let i = 0; i < 2; i++) a = L.easeTo(a, 0.4, 1 / 30);
  for (let i = 0; i < 4; i++) b = L.easeTo(b, 0.4, 1 / 60);
  assert.ok(Math.abs(a - b) < 1e-9);
  let h = 2.8;
  for (let i = 0; i < 200; i++) h = L.easeTo(h, 0.4, 1 / 60);
  assert.equal(h, 0.4);
});

test('cutaway: walls between the camera and a room drop; walls with only yard beyond stay up', () => {
  const lot = roomLot();
  const walls = lot.levels[0].walls, sides = L.wallSides(lot, 0);
  const cam = { x: 5, z: 20 }; // south of the house, looking north
  const cuts = L.lotWallCuts(walls, sides, cam, 'cutaway');
  const south = wallAt(lot, (w) => w.z0 === 7 && w.z1 === 7);
  const north = wallAt(lot, (w) => w.z0 === 2 && w.z1 === 2);
  assert.equal(cuts[south.id], true, 'the near wall drops');
  assert.equal(cuts[north.id], false, 'the far wall stays: there is only yard behind it');
  assert.ok(Object.values(L.lotWallCuts(walls, sides, cam, 'down')).every(Boolean));
  assert.ok(!Object.values(L.lotWallCuts(walls, sides, cam, 'up')).some(Boolean));
});

// stand-in materials (the real ones paint canvases, which node has not got)
function fakeMaterials() {
  const cache = new Map();
  const m = (k) => { if (!cache.has(k)) cache.set(k, new THREE.MeshStandardMaterial({ name: k })); return cache.get(k); };
  const api = { device: 'desktop', wall: (id) => m(`wall:${id}`), floor: (id) => m(`floor:${id}`), roof: (c) => m(`roof:${c}`), terrain: () => m('terrain'), swatch: () => '#ccc', dispose() {} };
  for (const k of ['trim', 'frame', 'cap', 'foundation', 'soffit', 'glass', 'doorInterior', 'doorFront', 'handle', 'tread', 'fence', 'bark', 'hedge', 'railing']) Object.defineProperty(api, k, { get: () => m(k) });
  Object.defineProperty(api, 'leaves', { get: () => [m('leaves0'), m('leaves1')] });
  return api;
}
const wallTop = (view) => {
  let top = -Infinity;
  for (const mesh of view.meshes('wall')) { const p = mesh.geometry.attributes.position; for (let i = 0; i < p.count; i++) top = Math.max(top, p.getY(i)); }
  return top;
};

test('lot view: walls merge per material and are lowered by clamping vertex heights, not rebuilt', () => {
  const lot = roomLot();
  const view = createLotView(lot, { materials: fakeMaterials() });
  const walls = view.meshes('wall');
  const mats = new Set(walls.map((m) => m.material));
  assert.equal(walls.length, mats.size, 'one mesh per material per level');
  const geos = walls.map((m) => m.geometry);
  assert.ok(Math.abs(wallTop(view) - L.LOT.wall.height) < 1e-6);
  const cam = new THREE.PerspectiveCamera();
  cam.position.set(5, 12, 20);
  view.setWalls('down');
  view.update(cam, 1 / 60);
  const mid = wallTop(view);
  assert.ok(mid < L.LOT.wall.height && mid > L.WALLS.skirt, 'eases down, not a jump');
  for (let i = 0; i < 300; i++) view.update(cam, 1 / 60);
  assert.ok(Math.abs(wallTop(view) - L.WALLS.skirt) < 1e-6, 'every wall at skirting height');
  assert.deepEqual(view.meshes('wall').map((m) => m.geometry), geos, 'same geometries: nothing rebuilt');
  view.setWalls('up');
  view.update(cam, Infinity);
  assert.ok(Math.abs(wallTop(view) - L.LOT.wall.height) < 1e-6, 'back up as built');
  view.dispose();
});

test('lot view: cutaway lowers only the walls facing the camera, and pickWall finds the merged wall', () => {
  const lot = roomLot();
  const view = createLotView(lot, { materials: fakeMaterials() });
  const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
  cam.position.set(5, 8, 20);
  cam.lookAt(5, 0, 4.5);
  cam.updateMatrixWorld();
  view.setWalls('cutaway');
  view.update(cam, Infinity);
  const south = wallAt(lot, (w) => w.z0 === 7 && w.z1 === 7);
  const north = wallAt(lot, (w) => w.z0 === 2 && w.z1 === 2);
  // the highest wall vertex near each wall line
  const topNear = (z) => {
    let top = -Infinity;
    for (const mesh of view.meshes('wall')) { const p = mesh.geometry.attributes.position; for (let i = 0; i < p.count; i++) if (Math.abs(p.getZ(i) - z) < 0.2 && p.getX(i) > 3 && p.getX(i) < 7) top = Math.max(top, p.getY(i)); }
    return top;
  };
  assert.ok(topNear(7) <= L.WALLS.skirt + 1e-6, 'south wall lowered');
  assert.ok(Math.abs(topNear(2) - L.LOT.wall.height) < 1e-6, 'north wall up');
  // aim at the inside face of the north wall, over the lowered south wall
  const ray = new THREE.Raycaster(new THREE.Vector3(6.5, 1.5, 6), new THREE.Vector3(0, 0, -1));
  const hit = view.pickWall(ray);
  assert.equal(hit.wallId, north.id);
  assert.equal(hit.side, 'a', 'the room side of a wall drawn east is a (south)');
  assert.ok(south);
  view.dispose();
});
