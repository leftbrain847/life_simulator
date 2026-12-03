// The clips under the body layers: the capture clips every packed person carries (walk, run, talk; CMU), and an
// authored standing idle (the capture idle holds the arms forward), written as keyed poses in 3d_engine's motion_author
// channels (joint angles in degrees, body-space targets in metres: +x the body's left, +y up, +z forward, feet on
// y = 0). Everything else a Neighbor does is a layer over these: world_builder's body_pose.js plus poses.js, picked by
// behaviours.js. Pure data and maths: figure.js bakes the authored clip on each figure's own shaped skeleton.
//
// Extra channels this module adds (resolved by resolveChannels before posing):
//   hipsD [x, y, z]  the hips moved from where they rest on this body (m), instead of absolute `hips`
// Each clip has an anchor:
//   'floor': standing; targets scale with the body (a child reaches lower), y from the floor
//   'seat':  hips are at a furniture height (absolute, in world metres); hands are placed relative to the hips and
//            scale with the body; feet aim for the floor
//   'lie':   lying on a bed: hips at bed height (absolute)
// The capture clips (walk, run, idle, talk) come with every packed person (CMU, see CREDITS.md).

export const MOTION_CONFIG = {
  /** The body these poses were written for: its hip height (m). Other bodies scale targets by theirs. */
  refHip: 0.98,
  fade: 0.35,
  /** the standing idle under the layers: 'authored' (MOTIONS.idle) or 'capture' (the CMU idle every person carries) */
  idle: 'authored',
};

// ------------------------------------------------------------------------------------------------ helpers
/** A looping clip: the first key is repeated at `duration` so the loop closes. Every channel must be in the first key. */
function loop(name, duration, anchor, keys, o = {}) {
  const first = keys[0], closed = [...keys, { ...first, t: duration }];
  return { name, duration, anchor, loop: true, keys: closed, ...o };
}
const both = (ch, l, r = l) => ({ [`${ch}L`]: l, [`${ch}R`]: r });
const mirrorX = ([x, y, z]) => [-x, y, z];

// shared postures
const STAND = { chest: [0, 0, 0], head: [0, 0, 0], spine: [0, 0, 0], ...both('arm', [4, 6, 0]), ...both('elbow', [12, 0]) };

// ------------------------------------------------------------------------------------------------ the clips
export const MOTIONS = [
  // ---- standing still: breathing, a weight shift, a look round
  loop('idle', 7, 'floor', [
    { t: 0, ...STAND, hipsD: [0.012, -0.004, 0], pelvis: [0, 0, -2], chest: [0, 0, 1], head: [2, 0, 0], legL: [0, 4, 0], legR: [2, 6, 0], kneeR: 6, kneeL: 1 },
    { t: 1.8, chest: [2, 0, 1], head: [0, 14, 2] },
    { t: 3.5, hipsD: [-0.012, -0.004, 0], pelvis: [0, 0, 2], chest: [0, 0, -1], legL: [2, 6, 0], legR: [0, 4, 0], kneeL: 6, kneeR: 1, head: [3, 0, 0] },
    { t: 5.2, chest: [2, 0, -1], head: [-2, -12, -2] },
  ]),
];

export const MOTION_NAMES = MOTIONS.map((m) => m.name);

/** The capture clips every packed person carries, and which anim words use them. */
export const CAPTURE = { walk: 'walk', run: 'run', talk: 'talk' };
/** The clip a behaviour's clip name plays: { kind: 'capture' | 'authored', name } (anything else: the authored idle). */
export function clipFor(anim) {
  if (anim === 'idle' && MOTION_CONFIG.idle === 'capture') return { kind: 'capture', name: 'idle' };
  if (CAPTURE[anim]) return { kind: 'capture', name: CAPTURE[anim] };
  if (MOTION_NAMES.includes(anim)) return { kind: 'authored', name: anim };
  return { kind: 'authored', name: 'idle' };
}

/**
 * Turn sampled channels into motion_author channels for one body. ch: channels at a time (sampleKeys); body:
 * { restHips: [x, y, z] (this body's rest hips, model space), k (this body's size over the reference), scale (the
 * figure's uniform scale in the world) }; anchor: the clip's. Pure.
 */
export function resolveChannels(ch, anchor, body) {
  const out = { ...ch }, k = body.k, s = body.scale || 1, R = body.restHips;
  const scaleXYZ = (v, y0 = 0, yk = k) => [v[0] * k, y0 + v[1] * yk, v[2] * k];
  if (anchor === 'floor') {
    if (ch.hipsD) out.hips = [R[0] + ch.hipsD[0] * k, R[1] + ch.hipsD[1] * k, R[2] + ch.hipsD[2] * k];
    for (const n of ['handL', 'handR', 'footL', 'footR']) if (ch[n]) out[n] = scaleXYZ(ch[n]);
  } else {
    // furniture is in world metres; the figure is drawn at `scale`, so its own space is world / scale
    const h = ch.hips || [0, R[1], 0], hy = h[1] / s, hips = [h[0] * k, hy, h[2] * k];
    if (ch.hipsD) { hips[0] += ch.hipsD[0] * k; hips[1] += ch.hipsD[1] * k; hips[2] += ch.hipsD[2] * k; }
    out.hips = hips;
    for (const n of ['handL', 'handR']) if (ch[n]) out[n] = [ch[n][0] * k, hy + ch[n][1] * k, hips[2] + ch[n][2] * k];
    for (const n of ['footL', 'footR']) if (ch[n]) out[n] = [ch[n][0] * k, ch[n][1] * k, ch[n][2] * k];
  }
  delete out.hipsD;
  return out;
}
export { mirrorX };
