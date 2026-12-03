// Fixture spots (src/render/people/spots.js): sit on the toilet, lie in the tub, shower inside it, not at their fronts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixtureSpot, onSpot, spotToLot } from '../src/render/people/spots.js';
import { behaviourOf, itemFor, BEHAVIOURS } from '../src/render/people/behaviours.js';

const ITEMS = {
  toilet: { footprint: [1, 1], spots: [{ id: 'seat', x: 0.5, z: 0.6, face: 0, kind: 'sit', y: 0.42 }, { id: 'front', x: 0.5, z: 1.45 }] },
  tub: { footprint: [2, 1], spots: [{ id: 'inside', x: 1, z: 0.5, face: 1, kind: 'lie', y: 0.25 }, { id: 'front', x: 1, z: 1.45 }] },
  chair: { footprint: [1, 1], spots: [{ id: 'seat', x: 0.5, z: 0.5, kind: 'sit', y: 0.46 }] },
};
const world = { objects: { t: { id: 't', item: 'toilet', x: 4, z: 2, rot: 0 }, b: { id: 'b', item: 'tub', x: 6, z: 2, rot: 2 }, c: { id: 'c', item: 'chair', x: 1, z: 1, rot: 1 } } };
const itemOf = (w, o) => ITEMS[o.item];
const doing = (anim, obj, spotId) => ({ id: 'n1', pos: { x: 0, z: 0 }, action: { anim, phase: 'do', stage: 0, stages: [{ obj, spotId }] } });

test('spotToLot follows the sim: rot turns the local point about the footprint centre, facing in quarter turns', () => {
  assert.deepEqual(spotToLot({ x: 4, z: 2, rot: 0 }, ITEMS.toilet, ITEMS.toilet.spots[0]), { x: 4.5, z: 2.6, yaw: 0 });
  const p = spotToLot({ x: 6, z: 2, rot: 2 }, ITEMS.tub, ITEMS.tub.spots[0]);
  assert.ok(Math.abs(p.x - 7) < 1e-9 && Math.abs(p.z - 2.5) < 1e-9); assert.ok(Math.abs(p.yaw - (3 * Math.PI) / 2) < 1e-9);
  const q = spotToLot({ x: 1, z: 1, rot: 1 }, ITEMS.chair, ITEMS.chair.spots[0]); assert.ok(Math.abs(q.yaw - Math.PI / 2) < 1e-9);
});

test('from the front spot, a toilet sitter goes onto the seat at its height, facing out', () => {
  const n = doing('toilet', 't', 'front'), body = behaviourOf('toilet');
  const fs = fixtureSpot(world, n, body, itemOf);
  assert.deepEqual(fs, { x: 4.5, z: 2.6, yaw: 0, top: 0.42, kind: 'sit' });
  const on = onSpot(n, { x: 4.5, y: 0, z: 3.45, yaw: Math.PI, speed: 0 }, fs, body);
  const it = itemFor(on.n, on.tr, body);
  assert.equal(it.sit, 0.42); assert.equal(it.x, 4.5); assert.equal(it.z, 2.6); assert.equal(it.heading, 0);
});

test('a bath lies in the tub, a shower stands in it; already on the right spot or walking: left alone', () => {
  const bath = fixtureSpot(world, doing('bath', 'b', 'front'), behaviourOf('bath'), itemOf);
  assert.equal(bath.kind, 'lie'); assert.equal(bath.top, 0.25);
  const it = itemFor(onSpot(doing('bath', 'b', 'front'), { x: 0, y: 0, z: 0, yaw: 0 }, bath, behaviourOf('bath'), BEHAVIOURS.furniture.headFromFacing).n, { x: 0, y: 0, z: 0, yaw: 0 }, behaviourOf('bath'));
  assert.equal(it.bed.top, 0.25); assert.ok(Math.abs(it.bed.head - (bath.yaw + Math.PI)) < 1e-9);
  const sh = onSpot(doing('shower', 'b', 'front'), { x: 0, y: 1, z: 0, yaw: 0 }, fixtureSpot(world, doing('shower', 'b', 'front'), behaviourOf('shower'), itemOf), behaviourOf('shower'));
  assert.equal(sh.tr.x, 7); assert.ok(sh.tr.y > 1);
  assert.equal(fixtureSpot(world, doing('sit', 'c', 'seat'), behaviourOf('sit'), itemOf), null);
  const walking = doing('toilet', 't', 'front'); walking.action.phase = 'walk';
  assert.equal(fixtureSpot(world, walking, behaviourOf('toilet'), itemOf), null);
  assert.equal(fixtureSpot(world, doing('cook', 't', 'front'), behaviourOf('cook'), itemOf), null);
  assert.equal(fixtureSpot({}, doing('toilet', 'x', 'front'), behaviourOf('toilet'), itemOf), null);
});
