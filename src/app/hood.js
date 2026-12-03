// The street: where each lot sits along one road, and the transforms between a lot's own coordinates and street
// coordinates. Pure (no three, no DOM). Street frame: the road runs along x through z = 0; lots on the north side
// (z < 0) face +z, lots on the south side are turned half round to face -z. Every lot's front edge (lot z = d)
// faces the road.
import { LIVE } from './config.js';

/** Lay lots out along the road. lots: [{ id, w, d }] in street order. Returns { [id]: { x, z, rot, side, index } }. */
export function streetPlan(lots, cfg = LIVE.street) {
  const half = cfg.road / 2 + cfg.sidewalk + cfg.verge;
  const sides = { north: [], south: [] };
  lots.forEach((l, i) => sides[i % 2 ? 'south' : 'north'].push(l));
  const out = {};
  for (const side of ['north', 'south']) {
    const row = sides[side], total = row.reduce((s, l) => s + l.w, 0) + cfg.gap * Math.max(0, row.length - 1);
    let x = -total / 2;
    row.forEach((l, k) => {
      out[l.id] = side === 'north' ? { x, z: -half - l.d, rot: 0, side, index: k } : { x: x + l.w, z: half + l.d, rot: Math.PI, side, index: k };
      x += l.w + cfg.gap;
    });
  }
  return out;
}

const turn = (rot, p) => (Math.abs(rot) < 1e-6 ? { x: p.x, z: p.z } : { x: p.x * Math.cos(rot) + p.z * Math.sin(rot), z: -p.x * Math.sin(rot) + p.z * Math.cos(rot) });

/** A point in a lot's own frame -> street frame. tf: an entry of streetPlan. Rotation follows three.js (about +y). */
export function toStreet(tf, p) { const r = turn(tf.rot, p); return { x: r.x + tf.x, z: r.z + tf.z }; }
/** A street-frame point -> the lot's own frame. */
export function fromStreet(tf, p) { return turn(-tf.rot, { x: p.x - tf.x, z: p.z - tf.z }); }

/**
 * The transform that draws the street-frame world in the active lot's own frame (the active lot stays at the origin,
 * unrotated): set a group's rotation.y = rotY and position = (x, 0, z), then add street-frame things to it.
 */
export function streetInActive(tf) { const p = turn(-tf.rot, { x: -tf.x, z: -tf.z }); return { x: p.x, z: p.z, rotY: -tf.rot }; }

/** Another lot's transform in the active lot's frame (for drawing neighbours' houses round the active lot). */
export function lotInActive(active, other) {
  const o = fromStreet(active, { x: other.x, z: other.z });
  return { x: o.x, z: o.z, rot: other.rot - active.rot };
}
