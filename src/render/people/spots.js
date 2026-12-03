// Where a Neighbor's body goes on a fixture. Pure: no three.js, no DOM.
//
// The sim walks someone to the nearest free spot of an object, which for a toilet or a bathtub is often the 'front'
// spot: right for cleaning or repairing it, wrong for sitting on it, lying in it or showering in it. When the anim
// wants the body on the fixture (a seat, a bed, or standing inside) and the object has a spot of that kind in its
// catalog entry, the body goes to that spot instead. Positions are lot metres; facing is radians, 0 = +z (as the sim).

export const SPOTS = {
  /** which catalog spot kind each body need sits on */
  kinds: { seat: 'sit', bed: 'lie', stand: 'lie' },
  /** m above the floor when standing inside a fixture (a tub's floor) */
  standLift: 0.06,
};

/** The catalog spot an object's local point is at, in lot coordinates (the sim's localToLot, src/sim/grid.js). */
export function spotToLot(obj, item, sp) {
  const [lw, ld] = item?.footprint || [1, 1], rot = ((obj.rot || 0) % 4 + 4) % 4, odd = rot % 2 === 1;
  const w = odd ? ld : lw, d = odd ? lw : ld, th = rot * Math.PI / 2;
  const c = Math.round(Math.cos(th)), s = Math.round(Math.sin(th)), vx = sp.x - lw / 2, vz = sp.z - ld / 2;
  return { x: obj.x + w / 2 + vx * c + vz * s, z: obj.z + d / 2 - vx * s + vz * c, yaw: (((rot + (sp.face || 0)) % 4) * Math.PI) / 2 };
}

/**
 * The fixture spot the body should use now, or null to stay where the sim put them.
 * world: the sim world; n: a neighbor; body: its behaviour (behaviours.js); itemOf(world, obj) -> catalog item.
 * -> { x, z, yaw, top, kind } (top: the spot's height above the floor, when the catalog gives one).
 */
export function fixtureSpot(world, n, body, itemOf, C = SPOTS) {
  const a = n?.action; if (!a || a.phase !== 'do' || !body) return null;
  const need = body.seat ? 'seat' : body.bed ? 'bed' : body.stand ? 'stand' : null; if (!need) return null;
  const st = a.stages?.[a.stage]; if (!st?.obj) return null;
  const obj = world?.objects?.[st.obj]; if (!obj) return null;
  const item = itemOf ? itemOf(world, obj) : null, kind = C.kinds[need];
  const spots = item?.spots || [];
  if (spots.find((s) => s.id === st.spotId)?.kind === kind) return null; // already on one
  const sp = spots.find((s) => s.kind === kind); if (!sp) return null;
  const p = spotToLot(obj, item, sp);
  return { ...p, top: Number.isFinite(sp.y) ? sp.y : null, kind };
}

/**
 * Apply a fixture spot to what the body layers read: a track-like { x, y, z, yaw } and the action's spot override
 * (behaviours.itemFor reads n.action.spot). headFromFacing: how far round the head lies from the spot's facing.
 */
export function onSpot(n, tr, fs, body, headFromFacing = Math.PI, C = SPOTS) {
  if (!fs) return { n, tr };
  const spot = {};
  if (body.seat && fs.top != null) spot.seat = fs.top;
  if (body.bed) spot.bed = { x: fs.x, z: fs.z, ...(fs.top != null ? { top: fs.top } : {}), head: fs.yaw + headFromFacing };
  const t = { ...tr, x: fs.x, z: fs.z, yaw: fs.yaw, y: tr.y + (body.stand ? C.standLift : 0) };
  return { n: { ...n, action: { ...n.action, spot: { ...(n.action?.spot || {}), ...spot } } }, tr: t };
}
