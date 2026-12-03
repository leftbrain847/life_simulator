// Object helpers: what kind of thing an item is, whether it works, free spots, finding the nearest one.
import { itemOf, objectsOn } from './world.js';
import { spotsOf, spotPoint, centerOf, spotIsOn } from './grid.js';
import { dist, clamp } from './util.js';

// kind detection from catalog tags first, then the id (so any catalog using the canonical ids works)
const KINDS = [
  ['crib', /^crib/], ['fridge', /^fridge/], ['stove', /^stove/], ['microwave', /^microwave/], ['counter', /^counter/],
  ['sink', /^sink/], ['toilet', /^toilet/], ['shower', /^shower/], ['bathtub', /^bathtub/], ['bed', /^bed_/],
  ['sofa', /^(sofa|loveseat)/], ['chair', /^(chair|stool|bench)/], ['dining_table', /^table_dining/], ['table', /^table_/],
  ['desk', /^desk/], ['tv', /^tv_/], ['computer', /^computer/], ['bookshelf', /^bookshelf/], ['stereo', /^stereo/],
  ['treadmill', /^treadmill/], ['exercise_machine', /^exercise/], ['easel', /^easel/], ['guitar', /^guitar/],
  ['piano', /^piano/], ['mirror', /^mirror/], ['chess_table', /^chess/], ['toy_box', /^toy_box/], ['trash_can', /^trash/],
  ['dishwasher', /^dishwasher/], ['game_console', /^game_console/], ['phone', /^phone/], ['puddle', /^puddle/],
];

export function kindsOf(item) {
  if (!item) return [];
  if (item._kinds) return item._kinds;
  const out = new Set(item.tags || []);
  for (const [k, re] of KINDS) if (re.test(item.id)) out.add(k);
  if (out.has('sofa')) out.add('seat');
  if (out.has('chair')) out.add('seat');
  if (out.has('bed')) out.add('lie');
  if (out.has('counter') || out.has('table') || out.has('dining_table') || out.has('desk') || out.has('stove')) out.add('surface');
  if (item.category === 'electronics') out.add('electronics');
  if (item.category === 'plumbing') out.add('plumbing');
  const kinds = [...out];
  try { Object.defineProperty(item, '_kinds', { value: kinds, enumerable: false }); } catch { /* frozen item */ }
  return kinds;
}
export const isKind = (item, k) => kindsOf(item).includes(k);
export const isSeat = (item) => isKind(item, 'seat') || (item?.interactions || []).includes('sit');
export const isBed = (item) => isKind(item, 'bed') || (item?.interactions || []).includes('sleep');

export const working = (obj) => !obj.state?.broken && !obj.state?.fire;

// quality of an item for a need relative to a baseline ad: 0.6 .. 1.6
export function quality(item, need, base) {
  const v = item?.ads?.[need];
  if (v == null || !base) return 1;
  return clamp(v / base, 0.6, 1.6);
}

export function spotFree(world, obj, spot, nid) {
  const u = obj.state?.users?.[spot.id];
  return !u || u === nid || !world.neighbors[u]?.action;
}

export function freeSpots(world, obj, nid, filter) {
  const item = itemOf(world, obj);
  return spotsOf(item).filter((s) => (!filter || filter(s, item)) && spotFree(world, obj, s, nid));
}

export function reserve(obj, spotId, nid) {
  obj.state.users = obj.state.users || {};
  obj.state.users[spotId] = nid;
}
export function release(world, nid) {
  for (const o of Object.values(world.objects)) {
    const u = o.state?.users;
    if (!u) continue;
    for (const k of Object.keys(u)) if (u[k] === nid) delete u[k];
    if (!Object.keys(u).length) delete o.state.users;
  }
}

// nearest object on the neighbor's current lot passing pred(obj, item); optionally needing a free spot
export function nearest(world, nb, pred, { free = false, from = nb.pos, spotFilter, maxDist = Infinity } = {}) {
  let best = null;
  for (const o of objectsOn(world, nb.at)) {
    if ((o.level || 0) !== (nb.pos.level || 0)) continue;
    const item = itemOf(world, o);
    if (!item || !pred(o, item)) continue;
    if (free && !freeSpots(world, o, nb.id, spotFilter).length) continue;
    const d = dist(from, centerOf(o, item));
    if (d <= maxDist && (!best || d < best.d)) best = { obj: o, item, d };
  }
  return best;
}

export function all(world, nb, pred) {
  return objectsOn(world, nb.at).map((o) => ({ obj: o, item: itemOf(world, o) })).filter(({ obj, item }) => item && pred(obj, item));
}

// the closest free spot of obj to a point
export function closestSpot(world, obj, nid, from, filter) {
  const item = itemOf(world, obj);
  let best = null;
  for (const s of freeSpots(world, obj, nid, filter)) {
    const d = dist(from, spotPoint(obj, item, s));
    if (!best || d < best.d) best = { spot: s, d };
  }
  return best?.spot || null;
}

// seats (chairs, sofas) near a point, each with a free seat spot
export function seatsNear(world, nb, center, radius, extra = () => true) {
  const out = [];
  for (const o of objectsOn(world, nb.at)) {
    const item = itemOf(world, o);
    if (!item || !isSeat(item) || !working(o) || !extra(o, item)) continue;
    const c = centerOf(o, item);
    const d = dist(center, c);
    if (d > radius) continue;
    const spot = closestSpot(world, o, nb.id, center, (s, it) => spotIsOn(it, s) || !it.spots);
    if (spot) out.push({ obj: o, item, spot, d });
  }
  return out.sort((a, b) => a.d - b.d);
}
