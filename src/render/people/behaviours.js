// Which body an anim word gets: a clip underneath and world_builder's procedural layers over it (vendor/world_builder/
// body_pose.js, with the extra layers in poses.js), plus the furniture those layers rest on. Pure: no three.js, no DOM.
//
//   const body = behaviourOf('eat')                       // { name, clip, layers, look, prop, seat, front, bed }
//   const it = itemFor(n, track, body, { scale, seed, lookAt })   // what body_pose.apply() reads for this frame
//
// Furniture comes from the Neighbor's action when the sim knows it (n.action.spot: { seat: m, front: { ahead, top },
// bed: { x, z, top, head } }), else from the defaults here, measured from where the Neighbor stands and faces.

export const BEHAVIOURS = {
  // furniture heights and reaches (m) used when the action names none
  furniture: {
    seat: 0.46, toilet: 0.42, sofa: 0.44,
    table: { ahead: 0.38, top: 0.74 }, counter: { ahead: 0.3, top: 0.9 }, easel: { ahead: 0.5, top: 1.2 },
    bed: { top: 0.55 }, bath: { top: 0.14 },
    // the sim faces someone lying the way the bed faces (toward its foot); the head lies this far round from that (rad)
    headFromFacing: Math.PI,
  },
  // anim word -> clip (idle | walk | run | talk), layers in order, head (look: partner | down | ahead), prop in hand,
  // and which furniture the layers need (seat, front, bed). Layers from body_pose.js unless marked new (poses.js).
  words: {
    idle: { clip: 'idle', layers: [], look: 'partner' },
    walk: { clip: 'walk', layers: [] },
    run: { clip: 'run', layers: [] },
    talk: { clip: 'talk', layers: ['hand_talk'], look: 'partner' },
    argue: { clip: 'talk', layers: ['point'], look: 'partner' },
    sit: { clip: 'idle', layers: ['sit', 'lap'], look: 'partner', seat: 'sofa' },
    watch_tv: { clip: 'idle', layers: ['sit', 'lap'], look: 'ahead', seat: 'sofa' },
    eat: { clip: 'idle', layers: ['sit', 'table', 'drink'], look: 'partner', prop: 'cup', seat: 'seat', front: 'table' },
    computer: { clip: 'idle', layers: ['sit', 'type'], look: 'ahead', seat: 'seat', front: 'table' }, // type: new
    toilet: { clip: 'idle', layers: ['sit', 'lap'], look: 'down', seat: 'toilet' },
    sleep: { clip: 'idle', layers: ['lie'], bed: 'bed' },
    bath: { clip: 'idle', layers: ['lie'], bed: 'bath' },
    cook: { clip: 'idle', layers: ['stir'], look: 'down', prop: 'pan', front: 'counter' },
    clean: { clip: 'idle', layers: ['sweep'], look: 'down', prop: 'broom' },
    fix: { clip: 'idle', layers: ['kneel', 'tinker'], look: 'down', prop: 'wrench' }, // tinker: new
    play: { clip: 'idle', layers: ['kneel', 'tinker'], look: 'down', prop: 'block' },
    read: { clip: 'idle', layers: ['book'], look: 'down', prop: 'book' }, // new
    phone: { clip: 'idle', layers: ['phone'], prop: 'phone' }, // new
    wave: { clip: 'idle', layers: ['wave'], look: 'partner' }, // new
    laugh: { clip: 'idle', layers: ['laugh'], look: 'partner' }, // new
    hug: { clip: 'idle', layers: ['hug'], look: 'partner' }, // new
    kiss: { clip: 'idle', layers: ['kiss'], look: 'partner' }, // new
    cry: { clip: 'idle', layers: ['cry'] }, // new
    think: { clip: 'idle', layers: ['think'], look: 'away' }, // new
    shower: { clip: 'idle', layers: ['scrub'], stand: 'in' }, // new; stand: inside the fixture (a tub's lie spot)
    dance: { clip: 'idle', layers: ['dance'], look: 'partner' }, // new
    exercise: { clip: 'idle', layers: ['jacks'] }, // new
    paint: { clip: 'idle', layers: ['paint'], look: 'ahead', prop: 'brush', front: 'easel' }, // new
    instrument: { clip: 'idle', layers: ['strum'], look: 'down', prop: 'guitar' }, // new
  },
  fallback: 'idle',
  /** the outfit a word dresses in (others: everyday) */
  outfit: { sleep: 'sleep', bath: 'athletic', shower: 'athletic', exercise: 'athletic' }, // no swimwear or bare bodies: the packed skin is cut away under clothes
};

/** Every anim word the game may send (ARCHITECTURE.md). */
export const ANIM_WORDS = Object.keys(BEHAVIOURS.words);

/** The body for an anim word (unknown words stand idle). */
export function behaviourOf(anim, B = BEHAVIOURS) {
  const name = B.words[anim] ? anim : B.fallback;
  return { name, ...B.words[name] };
}

/** Every layer some word uses (body_pose.js plus poses.js must implement each). */
export const layersOf = (B = BEHAVIOURS) => [...new Set(Object.values(B.words).flatMap((w) => w.layers))];

const num = (x) => Number.isFinite(x);
/**
 * What body_pose.apply() reads this frame. n: the Neighbor; tr: its track ({ x, y, z, yaw, speed }); body:
 * behaviourOf(); o: { scale, seed, lookAt ({x,y,z} | null), moving }.
 */
export function itemFor(n, tr, body, o = {}, B = BEHAVIOURS) {
  const F = B.furniture, spot = n?.action?.spot || {};
  const it = { x: tr.x, y: tr.y, z: tr.z, heading: tr.yaw, sc: o.scale || 1, seed: o.seed || 0, floor: tr.y, lookAt: o.lookAt || null, moving: !!o.moving, gait: 0 };
  if (body.clip === 'walk' || body.clip === 'run') it.gait = 1;
  if (body.seat) it.sit = num(spot.seat) ? spot.seat : F[body.seat];
  if (body.front) { const f = spot.front && num(spot.front.ahead) && num(spot.front.top) ? spot.front : F[body.front]; it.front = { ahead: f.ahead, top: f.top }; }
  if (body.bed) {
    const b = spot.bed && num(spot.bed.x) && num(spot.bed.z) ? spot.bed : null;
    it.bed = b ? { x: b.x, z: b.z, top: num(b.top) ? b.top : F[body.bed].top, head: num(b.head) ? b.head : tr.yaw + (F.headFromFacing ?? 0) }
      : { x: tr.x, z: tr.z, top: F[body.bed].top, head: tr.yaw + (F.headFromFacing ?? 0) }; // lying where they are, feet the way they face
  }
  return it;
}

/** A stable small number for a Neighbor id (rhythm phases: two cooks don't stir together). */
export function seedOf(id) {
  let h = 2166136261; for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0) % 100000;
}
