import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/lot/index.js';

const box = (w = 12, d = 10) => L.addRoomWalls(L.emptyLot({ id: 't', w, d }), 0, 2, 2, 8, 7);
const wallOn = (lot, pred, level = 0) => lot.levels[level].walls.find(pred);
const deep = (o) => JSON.parse(JSON.stringify(o));

test('lot: emptyLot has the contract shape and land price', () => {
  const lot = L.emptyLot({ id: 'a', w: 30, d: 20 });
  assert.equal(lot.w, 30);
  assert.equal(lot.price, 30 * 20 * L.LOT.costs.landPerTile);
  assert.deepEqual(lot.levels[0].walls, []);
  assert.ok(L.LOT.roof.styles.includes(lot.roof.style));
});

test('lot: edits are pure (input untouched) and return a new lot', () => {
  const a = L.emptyLot({ w: 10, d: 10 });
  const snap = deep(a);
  const b = L.addWall(a, 0, 1, 1, 5, 1);
  assert.deepEqual(a, snap);
  assert.notEqual(a, b);
  assert.equal(b.levels[0].walls.length, 1);
});

test('lot: wall shape rules (grid, straight or 45 degrees, on the lot)', () => {
  const lot = L.emptyLot({ w: 10, d: 10 });
  assert.equal(L.checkWall(lot, 0, 1, 1, 3, 2).ok, false);
  assert.equal(L.checkWall(lot, 0, 1, 1, 1, 1).ok, false);
  assert.equal(L.checkWall(lot, 0, 1.5, 1, 3, 1).ok, false);
  assert.equal(L.checkWall(lot, 0, 8, 1, 12, 1).ok, false);
  assert.equal(L.checkWall(lot, 0, 1, 1, 4, 4).ok, true);
  assert.throws(() => L.addWall(lot, 0, 1, 1, 3, 2), L.LotError);
});

test('lot: overlapping walls are skipped; collinear walls merge; T joints split', () => {
  let lot = L.emptyLot({ w: 12, d: 10 });
  lot = L.addWall(lot, 0, 1, 1, 4, 1);
  lot = L.addWall(lot, 0, 4, 1, 7, 1); // merges into one 1..7
  assert.equal(lot.levels[0].walls.length, 1);
  assert.equal(L.wallLen(lot.levels[0].walls[0]), 6);
  assert.equal(L.checkWall(lot, 0, 2, 1, 5, 1).ok, false); // all already there
  lot = L.addWall(lot, 0, 3, 1, 3, 5); // T joint splits the long wall at x=3
  const top = lot.levels[0].walls.filter((w) => w.z0 === 1 && w.z1 === 1).map((w) => [w.x0, w.x1]).sort((a, b) => a[0] - b[0]);
  assert.deepEqual(top, [[1, 3], [3, 7]]);
});

test('lot: rooms are enclosed regions; interior walls split them', () => {
  let lot = box();
  assert.equal(L.rooms(lot, 0).length, 1);
  assert.equal(L.rooms(lot, 0)[0].area, 30);
  lot = L.addWall(lot, 0, 5, 2, 5, 7);
  const rs = L.rooms(lot, 0);
  assert.equal(rs.length, 2);
  assert.deepEqual(rs.map((r) => r.area).sort(), [15, 15]);
  assert.equal(L.roomAt(lot, 0, 0.5, 0.5), null); // outdoors
  assert.ok(L.roomAt(lot, 0, 3, 3));
});

test('lot: a 45-degree wall cuts a corner off a room exactly', () => {
  let lot = box();
  lot = L.addWall(lot, 0, 2, 4, 4, 2); // cut the north-west corner
  const areas = L.rooms(lot, 0).map((r) => r.area).sort((a, b) => a - b);
  assert.deepEqual(areas, [2, 28]);
  // diagonals may not cross
  assert.equal(L.checkWall(lot, 0, 2, 3, 3, 4).ok, false);
});

test('lot: room kinds are guessed from contents; small empty rooms are closets', () => {
  let lot = box();
  lot = L.addWall(lot, 0, 6, 2, 6, 4);
  lot = L.addWall(lot, 0, 6, 4, 8, 4);
  const objs = [{ id: 'a', item: 'toilet_basic', x: 2, z: 2, rot: 0, level: 0 }];
  const kinds = L.rooms(lot, 0, objs).map((r) => r.kind).sort();
  assert.deepEqual(kinds, ['bathroom', 'room']);
  const kinds2 = L.rooms(lot, 0, []).map((r) => r.kind).sort();
  assert.deepEqual(kinds2, ['room', 'room']);
  let c = box();
  c = L.addWall(c, 0, 7, 2, 7, 5);
  c = L.addWall(c, 0, 7, 5, 8, 5);
  assert.ok(L.rooms(c, 0, []).some((r) => r.kind === 'closet'));
});

test('lot: erase removes part of a wall and keeps openings on the surviving piece', () => {
  let lot = box();
  const north = wallOn(lot, (w) => w.z0 === 2 && w.z1 === 2);
  lot = L.addOpening(lot, 0, north.id, 1, 'window_basic');
  lot = L.eraseWalls(lot, 0, 6, 2, 8, 2);
  const pieces = lot.levels[0].walls.filter((w) => w.z0 === 2 && w.z1 === 2);
  assert.equal(pieces.length, 1);
  assert.equal(L.wallLen(pieces[0]), 4);
  assert.equal(lot.levels[0].openings.length, 1);
  assert.equal(L.rooms(lot, 0).length, 0); // no longer enclosed
  assert.throws(() => L.eraseWalls(lot, 0, 0, 0, 1, 0), L.LotError);
});

test('lot: openings need wall length, no overlaps, and fit the wall height', () => {
  let lot = box();
  const north = wallOn(lot, (w) => w.z0 === 2 && w.z1 === 2);
  assert.equal(L.checkOpening(lot, 0, north.id, 0.3, 'door_basic').ok, false); // runs off the end
  assert.equal(L.checkOpening(lot, 0, north.id, 1, 'door_basic').ok, true);
  lot = L.addOpening(lot, 0, north.id, 1, 'door_basic');
  assert.equal(L.checkOpening(lot, 0, north.id, 1.5, 'window_basic').ok, false); // overlaps
  assert.equal(L.checkOpening(lot, 0, north.id, 3, 'window_wide').ok, true);
  assert.equal(L.checkOpening(lot, 0, north.id, 3, 'sofa_3').ok, false);
  lot = L.removeOpening(lot, 0, lot.levels[0].openings[0].id);
  assert.equal(lot.levels[0].openings.length, 0);
});

test('lot: openings survive a T joint landing beside them, not on them', () => {
  let lot = box();
  const north = wallOn(lot, (w) => w.z0 === 2 && w.z1 === 2);
  lot = L.addOpening(lot, 0, north.id, 1, 'door_basic'); // x 2.55..3.45
  lot = L.addOpening(lot, 0, north.id, 4.5, 'window_basic'); // x 6..7
  lot = L.addWall(lot, 0, 5, 2, 5, 7); // splits the wall at x=5: both openings stay, re-homed
  assert.equal(lot.levels[0].openings.length, 2);
  const win = lot.levels[0].openings.find((o) => o.kind === 'window');
  const w = lot.levels[0].walls.find((w) => w.id === win.wall);
  assert.equal(w.x0, 5);
  assert.equal(win.at, 1.5);
});

test('lot: paint a wall side and a whole room', () => {
  let lot = box();
  const w = lot.levels[0].walls[0];
  lot = L.paintWall(lot, 0, w.id, 'a', 'paint_sage');
  assert.equal(lot.levels[0].walls[0].paint.a, 'paint_sage');
  const room = L.rooms(lot, 0)[0];
  const sides = L.roomWallSides(lot, 0, room.index);
  assert.equal(sides.length, 4);
  lot = L.paintWalls(lot, 0, sides, 'wallpaper_stripe');
  for (const { wall, side } of sides) assert.equal(lot.levels[0].walls.find((x) => x.id === wall).paint[side], 'wallpaper_stripe');
  assert.throws(() => L.paintWall(lot, 0, w.id, 'a', 'nope'), L.LotError);
  // the room-facing side of every wall is the inside
  const ws = L.wallSides(lot, 0);
  for (const s of Object.values(ws)) assert.ok((s.a >= 0) !== (s.b >= 0));
});

test('lot: floors per tile, fill, clear; upstairs floors need a room below', () => {
  let lot = box();
  lot = L.setFloor(lot, 0, 3, 3, 'oak_planks');
  assert.equal(lot.levels[0].floors['3,3'], 'oak_planks');
  lot = L.fillFloor(lot, 0, 2, 2, 7, 6, 'tile_white');
  assert.equal(Object.keys(lot.levels[0].floors).length, 30);
  lot = L.setFloor(lot, 0, 3, 3, null);
  assert.equal(lot.levels[0].floors['3,3'], undefined);
  assert.throws(() => L.setFloor(lot, 1, 0, 0, 'oak_planks'), L.LotError); // over the yard
  lot = L.setFloor(lot, 1, 3, 3, 'oak_planks');
  assert.equal(lot.levels[1].floors['3,3'], 'oak_planks');
  assert.equal(L.checkFloor(lot, 0, 3, 3, 'lava').ok, false);
});

test('lot: upstairs walls need support', () => {
  let lot = box();
  assert.equal(L.checkWall(lot, 1, 0, 0, 0, 5).ok, false);
  assert.equal(L.checkWall(lot, 1, 2, 2, 8, 2).ok, true);
});

test('lot: stairs connect the floors and open a stairwell', () => {
  let lot = L.addRoomWalls(L.emptyLot({ id: 't', w: 14, d: 12 }), 0, 2, 2, 10, 9);
  lot = L.fillFloor(lot, 1, 2, 2, 9, 8, 'oak_planks');
  assert.equal(L.checkStairs(lot, 0, 0, 0, 0).ok, false); // no floor at the top outside
  lot = L.addStairs(lot, 0, 4, 3, 0); // x 4..5, z 3..7, climbs north
  assert.equal(lot.levels[0].stairs.length, 1);
  for (let z = 3; z < 7; z++) assert.equal(lot.levels[1].floors[`4,${z}`], undefined);
  const ends = L.stairsEnds(lot.levels[0].stairs[0]);
  assert.deepEqual(ends.topTile, [4, 2]);
  assert.deepEqual(ends.bottomTile, [4, 7]);
  // a wall through the stairs is refused
  assert.equal(L.checkWall(lot, 0, 4, 4, 5, 4).ok, false);
  // and furniture there too
  assert.equal(L.canPlace(lot, [], 'chair_dining', 4, 4, 0, 0).ok, false);
});

test('lot: roof plan covers top rooms; L shapes become two pieces with a wing', () => {
  let lot = box();
  let plan = L.roofPlan(lot);
  assert.equal(plan.length, 1);
  assert.equal(L.roofArea(plan), 30);
  assert.equal(plan[0].ridge, 'x');
  assert.ok(plan[0].rise > 0);
  lot = L.addWall(lot, 0, 2, 7, 2, 10);
  lot = L.addWall(lot, 0, 2, 10, 5, 10);
  lot = L.addWall(lot, 0, 5, 7, 5, 10);
  lot = L.eraseWalls(lot, 0, 2, 7, 5, 7);
  plan = L.roofPlan(lot);
  assert.equal(L.roofArea(plan), 39);
  assert.equal(plan.length, 2);
  assert.ok(plan[1].ext.n > 0);
  lot = L.setRoof(lot, { style: 'flat' });
  assert.ok(L.roofPlan(lot).every((p) => p.rise === 0));
  assert.throws(() => L.setRoof(lot, { style: 'dome' }), L.LotError);
  // a second storey takes the roof
  let two = box();
  two = L.fillFloor(two, 1, 2, 2, 7, 6, 'oak_planks');
  two = L.addRoomWalls(two, 1, 2, 2, 8, 7);
  const p2 = L.roofPlan(two);
  assert.equal(p2.length, 1);
  assert.equal(p2[0].level, 1);
  assert.equal(p2[0].y, L.LOT.levelHeight + L.LOT.wall.height);
});

test('lot: canPlace rules', () => {
  let lot = box();
  const north = wallOn(lot, (w) => w.z0 === 2 && w.z1 === 2);
  lot = L.addOpening(lot, 0, north.id, 4.5, 'window_basic'); // x 6..7 on z=2
  const objs = [{ id: 'a', item: 'counter_kitchen', x: 2, z: 2, rot: 0, level: 0 }];
  assert.equal(L.canPlace(lot, objs, 'fridge_basic', 3, 2, 0, 0).ok, true);
  assert.match(L.canPlace(lot, objs, 'fridge_basic', 2, 2, 0, 0).reason, /in the way/);
  assert.match(L.canPlace(lot, objs, 'fridge_basic', -1, 2, 0, 0).reason, /lot/);
  assert.match(L.canPlace(lot, objs, 'sofa_3', 4, 1, 1, 0).reason, /wall/i); // straddles the north wall
  // faces a wall
  assert.match(L.canPlace(lot, objs, 'fridge_basic', 3, 2, 2, 0).reason, /faces a wall/);
  // wall-mounted: needs a solid wall behind (not the window)
  assert.equal(L.canPlace(lot, objs, 'painting', 3, 2, 0, 0).ok, true);
  assert.match(L.canPlace(lot, objs, 'painting', 6, 2, 0, 0).reason, /wall behind/);
  assert.match(L.canPlace(lot, objs, 'painting', 4, 4, 0, 0).reason, /wall behind/);
  // on-surface needs a surface
  assert.equal(L.canPlace(lot, objs, 'microwave', 2, 2, 0, 0).ok, true);
  assert.match(L.canPlace(lot, objs, 'microwave', 4, 4, 0, 0).reason, /table or counter/);
  // rugs go under furniture
  assert.equal(L.canPlace(lot, objs, 'rug_rect', 2, 2, 0, 0).ok, true);
  // ignore lets an object move onto its own spot
  assert.equal(L.canPlace(lot, objs, 'counter_kitchen', 2, 2, 0, 0, { ignore: 'a' }).ok, true);
  // doorways stay clear
  let d = box();
  const south = wallOn(d, (w) => w.z0 === 7 && w.z1 === 7);
  d = L.addOpening(d, 0, south.id, 1.5, 'door_basic'); // x 3.05..3.95
  assert.match(L.canPlace(d, [], 'plant_floor', 3, 6, 0, 0).reason, /doorway/i);
  assert.match(L.canPlace(d, [], 'plant_floor', 3, 7, 0, 0).reason, /doorway/i);
  assert.equal(L.canPlace(d, [], 'plant_floor', 5, 6, 0, 0).ok, true);
});

test('lot: rotation helpers follow three.js (rot 1 faces +x)', () => {
  const it = L.itemOf('fridge_basic');
  const s0 = L.spotsWorld(it, { x: 3, z: 3, rot: 0 })[0];
  assert.deepEqual([s0.x, s0.z, s0.face], [3.5, 4.3, 0]);
  const s1 = L.spotsWorld(it, { x: 3, z: 3, rot: 1 })[0];
  assert.ok(Math.abs(s1.x - 4.3) < 1e-9 && Math.abs(s1.z - 3.5) < 1e-9 && s1.face === 1);
  const R = L.footprintRect(L.itemOf('sofa_3'), { x: 1, z: 1, rot: 1 });
  assert.deepEqual([R.w, R.d], [1, 3]);
});

test('lot: walk grid honours walls, doors and windows; paths do not cut corners', () => {
  let lot = box();
  lot = L.addWall(lot, 0, 5, 2, 5, 7);
  const g0 = L.walkGrid(lot, [], 0);
  assert.deepEqual(L.findPath(g0, { x: 3, z: 4 }, { x: 7, z: 4 }), []); // sealed
  const mid = wallOn(lot, (w) => w.x0 === 5 && w.x1 === 5);
  const withWindow = L.addOpening(lot, 0, mid.id, 1.5, 'window_basic');
  assert.deepEqual(L.findPath(L.walkGrid(withWindow, [], 0), { x: 3, z: 4 }, { x: 7, z: 4 }), []);
  const withDoor = L.addOpening(lot, 0, mid.id, 1.5, 'door_basic'); // z 3.05..3.95
  const p = L.findPath(L.walkGrid(withDoor, [], 0), { x: 3, z: 4 }, { x: 7, z: 4 });
  assert.ok(p.length >= 2);
  assert.deepEqual(p[p.length - 1], { x: 7, z: 4 });
  // every leg that crosses x = 5 does so inside the door span
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i];
    if ((a.x - 5) * (b.x - 5) < 0) {
      const t = (5 - a.x) / (b.x - a.x);
      const z = a.z + (b.z - a.z) * t;
      assert.ok(z > 3.05 && z < 3.95, `crossed at z=${z}`);
    }
  }
  // no diagonal move squeezes past a wall end
  const g = L.walkGrid(withDoor, [], 0);
  for (let j = 0; j < g.nz; j++) for (let i = 0; i < g.nx; i++) {
    const c = j * g.nx + i;
    for (let k = 4; k < 8; k++) {
      if (!(g.moves[c] & (1 << k))) continue;
      const [di, dj] = L.DIRS[k];
      assert.ok(!g.blocked[j * g.nx + i + di] && !g.blocked[(j + dj) * g.nx + i], 'corner cut');
    }
  }
});

test('lot: objects block walking; a blocked target ends next to it', () => {
  const lot = L.emptyLot({ w: 10, d: 10 });
  const objs = [{ id: 'b', item: 'bed_double', x: 4, z: 4, rot: 0, level: 0 }];
  const g = L.walkGrid(lot, objs, 0);
  const [i, j] = L.cellOf(g, 5, 5);
  assert.equal(g.blocked[j * g.nx + i], 1);
  const p = L.findPath(g, { x: 1, z: 1 }, { x: 5, z: 5 });
  assert.ok(p.length);
  const end = p[p.length - 1];
  assert.ok(Math.hypot(end.x - 5, end.z - 5) <= 1.6);
  // start inside an object still works (getting up from the bed)
  assert.ok(L.findPath(g, { x: 5, z: 5 }, { x: 1, z: 1 }).length);
});

test('lot: diagonal walls block walking too', () => {
  let lot = L.emptyLot({ w: 10, d: 10 });
  lot = L.addRoomWalls(lot, 0, 1, 1, 6, 6);
  lot = L.addWall(lot, 0, 1, 6, 6, 1); // split the room in two triangles
  assert.equal(L.rooms(lot, 0).length, 2);
  const g = L.walkGrid(lot, [], 0);
  assert.deepEqual(L.findPath(g, { x: 2, z: 2 }, { x: 5, z: 5 }), []);
});

test('lot: routes go up the stairs', () => {
  let lot = L.addRoomWalls(L.emptyLot({ id: 't', w: 14, d: 12 }), 0, 2, 2, 10, 9);
  lot = L.fillFloor(lot, 1, 2, 2, 9, 8, 'oak_planks');
  lot = L.addStairs(lot, 0, 4, 3, 0);
  const nav = L.createNav(lot, []);
  const r = nav.route({ x: 3, z: 6, level: 0 }, { x: 6.5, z: 2.5, level: 1 });
  assert.ok(r.length > 2);
  assert.ok(r.some((p) => p.stairs));
  assert.equal(r[0].level, 0);
  assert.equal(r[r.length - 1].level, 1);
  const down = nav.route({ x: 6.5, z: 2.5, level: 1 }, { x: 3, z: 6, level: 0 });
  assert.equal(down[down.length - 1].level, 0);
});

test('lot: build costs and refunds', () => {
  const a = L.emptyLot({ w: 12, d: 10 });
  const b = L.addWall(a, 0, 1, 1, 5, 1);
  assert.deepEqual(L.editCost(a, b), { cost: 4 * L.LOT.costs.wallPerMetre, refund: 0, net: 4 * L.LOT.costs.wallPerMetre });
  const c = L.removeWall(b, 0, b.levels[0].walls[0].id);
  const back = L.editCost(b, c);
  assert.equal(back.refund, Math.round(4 * L.LOT.costs.wallPerMetre * L.LOT.costs.refundRate));
  const diag = L.addWall(a, 0, 1, 1, 3, 3);
  assert.equal(L.editCost(a, diag).cost, Math.round(2 * Math.SQRT2 * L.LOT.costs.wallPerMetre));
  const f = L.fillFloor(a, 0, 0, 0, 1, 1, 'oak_planks');
  assert.equal(L.editCost(a, f).cost, 4 * L.LOT.prices.floor.oak_planks);
  const op = L.addOpening(b, 0, b.levels[0].walls[0].id, 2, 'window_basic');
  assert.equal(L.editCost(b, op).cost, L.LOT.prices.openings.window_basic);
  const p = L.paintWall(b, 0, b.levels[0].walls[0].id, 'a', 'brick_red');
  assert.equal(L.editCost(b, p).cost, L.paintCost('brick_red', 4));
});

test('lot: lot value adds land, structure and furniture', () => {
  const a = L.emptyLot({ id: 'v', w: 10, d: 10 });
  assert.equal(L.lotValue(a, []), 100 * L.LOT.costs.landPerTile);
  const objs = [{ id: 'x', item: 'fridge_basic', lot: 'v', x: 1, z: 1, rot: 0 }, { id: 'y', item: 'fridge_basic', lot: 'other', x: 1, z: 1, rot: 0 }];
  assert.equal(L.lotValue(a, objs), 100 * L.LOT.costs.landPerTile + L.itemOf('fridge_basic').price);
});

test('lot: useCatalog swaps the catalog; missing ids fall back to the stub', () => {
  const custom = [{ id: 'fridge_basic', footprint: [2, 1], price: 1, spots: [] }];
  L.useGameCatalog(custom);
  try {
    assert.deepEqual(L.itemOf('fridge_basic').footprint, [2, 1]);
    assert.ok(L.itemOf('sofa_3'));
  } finally { L.useGameCatalog(null); }
  assert.deepEqual(L.itemOf('fridge_basic').footprint, [1, 1]);
});

test('lot: the engine is the vendored 3D engine, configured by the game (no engine copies in src/lot)', async () => {
  const fs = await import('node:fs');
  const files = fs.readdirSync(new URL('../src/lot/', import.meta.url)).sort();
  assert.deepEqual(files, ['_catalog_stub.js', 'game_config.js', 'index.js', 'starters.js']);
  const engine = await import('../vendor/3d_engine/lot.js');
  assert.equal(engine.LOT, L.LOT, 'one shared LOT');
  assert.ok(L.LOT.costs.wallPerMetre > 0 && L.LOT.materials.wall.includes('brick_red')); // configured by src/lot/index.js
  const src = fs.readFileSync(new URL('../vendor/3d_engine/lot_config.js', import.meta.url), 'utf8');
  assert.match(src, /wallPerMetre: 0/); // the engine's own defaults carry no money
});
