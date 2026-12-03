// How a drawn Neighbor follows the sim: position eased toward the sim's (snapping on a jump), facing turned toward the
// way they move or the sim's facing, a ground speed for the walk's tempo, and the anim to play. Pure.

export const TRACK = {
  levelHeight: 3.0, // m per storey
  ease: 12, // 1/s: how fast the drawn position closes on the sim's
  snap: 2.5, // m: further than this, jump (a teleport, a load)
  turn: 10, // 1/s: how fast the facing turns
  moving: 0.15, // m/s: slower than this counts as standing
  runSpeed: 2.2, // m/s: faster than this, a walk is drawn as a run
  speedEase: 6,
};

const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

/** A fresh track at the neighbor's place. */
export function newTrack(n) {
  const p = target(n);
  return { x: p.x, y: p.y, z: p.z, yaw: facingOf(n), speed: 0 };
}
/** Where the sim has them (world metres; y from the level, plus pos.rise, how far up a flight of stairs they are). */
export function target(n) { return { x: n.pos?.x ?? 0, y: heightOf(n.pos) * TRACK.levelHeight, z: n.pos?.z ?? 0 }; }

/** Storeys above the ground: the level plus the climb in progress (negative going down). */
export function heightOf(pos) { return (pos?.level ?? 0) + (pos?.rise ?? 0); }
/** The sim's facing as a yaw (radians, 0 faces +z, turning toward +x). */
export function facingOf(n) { return Number.isFinite(n.facing) ? n.facing : 0; }

/** Step a track toward the neighbor (dt seconds). Returns the track (mutated). */
export function stepTrack(tr, n, dt) {
  const p = target(n), dx = p.x - tr.x, dz = p.z - tr.z, d = Math.hypot(dx, dz, p.y - tr.y);
  if (d > TRACK.snap || dt <= 0) { tr.x = p.x; tr.y = p.y; tr.z = p.z; tr.speed = 0; tr.yaw = facingOf(n); return tr; }
  const k = 1 - Math.exp(-TRACK.ease * dt), mx = dx * k, mz = dz * k;
  tr.x += mx; tr.z += mz; tr.y += (p.y - tr.y) * k;
  const v = Math.hypot(mx, mz) / dt;
  tr.speed += (v - tr.speed) * (1 - Math.exp(-TRACK.speedEase * dt));
  const want = tr.speed > TRACK.moving && Math.hypot(dx, dz) > 0.02 ? Math.atan2(dx, dz) : facingOf(n);
  tr.yaw = wrap(tr.yaw + wrap(want - tr.yaw) * (1 - Math.exp(-TRACK.turn * dt)));
  return tr;
}

/** Moving: drawn faster than a stand, unless the sim says they are doing their action (they have arrived). */
export function isMoving(n, tr) { return tr.speed > TRACK.moving && n.action?.phase !== 'do'; }

/** The anim to draw: the sim's word, except that moving is always a walk or run, and standing never walks. */
export function animOf(n, tr) {
  const a = n.action?.anim;
  const moving = isMoving(n, tr);
  if (moving) return a === 'run' || tr.speed > TRACK.runSpeed ? 'run' : 'walk';
  if (!a || a === 'walk' || a === 'run') return 'idle';
  return a;
}
