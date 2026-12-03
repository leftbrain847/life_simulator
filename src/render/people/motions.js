// Neighbors' authored motions: every action.anim word that has no capture clip, written as keyed poses in
// 3d_engine's motion_author channels (joint angles in degrees, body-space targets in metres: +x the body's left, +y up,
// +z forward, feet on y = 0). Pure data and maths: figure.js bakes them on each figure's own shaped skeleton.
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
  /** World heights (m) of what a pose sits or lies on. Match the furniture's seat and mattress tops. */
  seat: 0.5, toilet: 0.46, bed: 0.66, bath: 0.3,
  /** The body these poses were written for: its hip height (m). Other bodies scale targets by theirs. */
  refHip: 0.98,
  fade: 0.35,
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
const SEATED = {
  hipsD: [0, 0, 0], legL: [0, 0, 0], legR: [0, 0, 0], kneeL: 0, kneeR: 0, // (overridden below; keys must carry every channel)
  hips: [0, MOTION_CONFIG.seat + 0.07, -0.04], pelvis: [-4, 0, 0], back: [4, 0, 0], chest: [2, 0, 0], head: [4, 0, 0],
  ...both('leg', [86, 7, 0]), ...both('knee', 88), footL: [0.13, 0.085, 0.44], footR: [-0.13, 0.085, 0.44], ...both('sole', [0, 0, 1]),
};
const lapHands = { handL: [0.13, 0.11, 0.3], handR: [-0.13, 0.11, 0.3] }; // seat-anchored: y over the hips
const KNEEL = {
  hipsD: [0, -0.42, 0.02], pelvis: [12, 0, 0], back: [10, 0, 0], chest: [8, 0, 0], head: [18, 0, 0],
  legL: [92, 8, 0], kneeL: 100, legR: [-8, 8, 0], kneeR: 115, footL: [0.13, 0.085, 0.42], soleL: [0, 0, 1], ankleR: [-35, 0],
};

// ------------------------------------------------------------------------------------------------ the clips
export const MOTIONS = [
  // ---- standing still: breathing, a weight shift, a look round
  loop('idle', 7, 'floor', [
    { t: 0, ...STAND, hipsD: [0.012, -0.004, 0], pelvis: [0, 0, -2], chest: [0, 0, 1], head: [2, 0, 0], legL: [0, 4, 0], legR: [2, 6, 0], kneeR: 6, kneeL: 1 },
    { t: 1.8, chest: [2, 0, 1], head: [0, 14, 2] },
    { t: 3.5, hipsD: [-0.012, -0.004, 0], pelvis: [0, 0, 2], chest: [0, 0, -1], legL: [2, 6, 0], legR: [0, 4, 0], kneeL: 6, kneeR: 1, head: [3, 0, 0] },
    { t: 5.2, chest: [2, 0, -1], head: [-2, -12, -2] },
  ]),
  // ---- seated
  loop('sit', 4, 'seat', [
    { t: 0, ...SEATED, ...lapHands },
    { t: 2, chest: [5, 6, 0], head: [2, 10, 0] },
  ]),
  loop('eat', 3, 'seat', [
    { t: 0, ...SEATED, chest: [10, 0, 0], head: [12, 0, 0], handL: [0.17, 0.2, 0.36], handR: [-0.12, 0.2, 0.36], poleR: [-0.6, -0.4, -0.3] },
    { t: 0.9, handR: [-0.04, 0.58, 0.16], head: [4, 0, 0] },
    { t: 1.4, handR: [-0.04, 0.58, 0.16], head: [4, 0, 0] },
    { t: 2.2, handR: [-0.12, 0.2, 0.36], head: [12, 0, 0] },
  ]),
  loop('computer', 1.2, 'seat', [
    { t: 0, ...SEATED, chest: [12, 0, 0], head: [8, 0, 0], handL: [0.15, 0.2, 0.4], handR: [-0.15, 0.22, 0.4] },
    { t: 0.3, handL: [0.15, 0.22, 0.41], handR: [-0.14, 0.2, 0.4] },
    { t: 0.6, handL: [0.14, 0.2, 0.4], handR: [-0.15, 0.22, 0.41] },
    { t: 0.9, handL: [0.15, 0.22, 0.4], handR: [-0.16, 0.2, 0.4], head: [9, 4, 0] },
  ]),
  loop('watch_tv', 6, 'seat', [
    { t: 0, ...SEATED, hips: [0, MOTION_CONFIG.seat + 0.06, 0.02], back: [-6, 0, 0], chest: [-8, 0, 0], head: [6, 0, 0], ...both('leg', [76, 9, 0]), ...both('knee', 70),
      footL: [0.16, 0.085, 0.55], footR: [-0.16, 0.085, 0.55], handL: [0.15, 0.08, 0.26], handR: [-0.15, 0.08, 0.26] },
    { t: 3, head: [3, -5, 3] },
  ]),
  loop('toilet', 5, 'seat', [
    { t: 0, ...SEATED, hips: [0, MOTION_CONFIG.toilet + 0.07, -0.04], back: [14, 0, 0], chest: [14, 0, 0], head: [10, 0, 0],
      handL: [0.07, 0.12, 0.4], handR: [-0.07, 0.12, 0.4], ...both('knee', 80) },
    { t: 2.5, head: [16, 8, 0], chest: [16, 0, 0] },
  ]),
  loop('bath', 6, 'bath', [
    { t: 0, hips: [0, MOTION_CONFIG.bath + 0.05, -0.1], pelvis: [-32, 0, 0], back: [6, 0, 0], chest: [6, 0, 0], head: [22, 0, 0],
      ...both('leg', [58, 8, 0]), ...both('knee', 35), ...both('arm', [6, 42, 0]), ...both('elbow', [40, 0]) },
    { t: 3, head: [20, 8, 0], ...both('knee', 42) },
  ]),
  // ---- lying
  loop('sleep', 5, 'lie', [
    { t: 0, hips: [0, MOTION_CONFIG.bed + 0.1, 0], pelvis: [-90, 0, 0], back: [0, 0, 0], chest: [0, 0, 0], head: [14, 12, 0],
      legL: [6, 4, 0], legR: [9, 2, 0], kneeL: 10, kneeR: 16, ...both('ankle', [-25, 0]), ...both('arm', [4, 9, 0]), ...both('elbow', [4, 0]) },
    { t: 2.5, chest: [2, 0, 0], head: [14, 10, 0] },
  ]),
  // ---- standing, at something
  loop('cook', 1.6, 'floor', [
    { t: 0, ...STAND, back: [6, 0, 0], chest: [12, 0, 0], head: [22, 0, 0], handL: [0.16, 1.02, 0.3], handR: [-0.06, 1.04, 0.32], poleL: [0.8, -0.3, -0.4], poleR: [-0.8, -0.3, -0.4] },
    { t: 0.4, handR: [-0.12, 1.04, 0.37] },
    { t: 0.8, handR: [-0.18, 1.04, 0.32] },
    { t: 1.2, handR: [-0.12, 1.04, 0.28], head: [20, 3, 0] },
  ]),
  loop('clean', 1.6, 'floor', [
    { t: 0, ...STAND, back: [16, 0, 0], chest: [16, 0, 0], head: [12, 0, 0], ...both('knee', 8), ...both('leg', [8, 4, 0]),
      handL: [0.24, 0.92, 0.36], handR: [-0.28, 0.9, 0.42], poleL: [0.8, -0.3, -0.3], poleR: [-0.8, -0.3, -0.3] },
    { t: 0.8, handR: [0.08, 0.9, 0.46], chest: [16, 10, 0] },
  ]),
  loop('shower', 2.4, 'floor', [
    { t: 0, ...STAND, head: [10, 0, 0], handL: [0.1, 1.72, 0.02], handR: [-0.1, 1.74, 0.04], poleL: [0.7, 0.3, -0.2], poleR: [-0.7, 0.3, -0.2] },
    { t: 0.6, handL: [0.08, 1.76, -0.02], handR: [-0.12, 1.7, 0.06] },
    { t: 1.2, handL: [0.24, 1.32, 0.1], handR: [0.14, 1.36, 0.14], head: [16, 10, 0] },
    { t: 1.8, handL: [-0.1, 1.2, 0.14], handR: [-0.2, 1.3, 0.12], head: [16, -10, 0] },
  ]),
  loop('fix', 1.4, 'floor', [
    { t: 0, ...STAND, ...KNEEL, handL: [0.1, 0.42, 0.5], handR: [-0.08, 0.46, 0.5] },
    { t: 0.35, handR: [-0.02, 0.5, 0.52] },
    { t: 0.7, handR: [0.02, 0.44, 0.5] },
    { t: 1.05, handR: [-0.06, 0.4, 0.48] },
  ]),
  loop('play', 2, 'floor', [
    { t: 0, ...STAND, ...KNEEL, head: [22, 0, 0], handL: [0.14, 0.32, 0.45], handR: [-0.14, 0.32, 0.45] },
    { t: 0.5, handL: [0.12, 0.62, 0.38], handR: [-0.1, 0.6, 0.4], head: [4, 0, 0] },
    { t: 1, handL: [0.18, 0.3, 0.5], handR: [-0.2, 0.36, 0.42], head: [24, 10, 0] },
    { t: 1.5, handL: [0.1, 0.4, 0.46], handR: [-0.08, 0.5, 0.5], head: [18, -8, 0] },
  ]),
  loop('paint', 2.4, 'floor', [
    { t: 0, ...STAND, head: [2, 0, 0], handL: [0.28, 1.06, 0.16], handR: [-0.16, 1.34, 0.48], poleR: [-0.7, -0.5, -0.4] },
    { t: 0.6, handR: [-0.04, 1.46, 0.5] },
    { t: 1.2, handR: [0.06, 1.28, 0.5], head: [4, 6, 0] },
    { t: 1.8, handR: [-0.1, 1.2, 0.48] },
  ]),
  loop('instrument', 0.8, 'floor', [
    { t: 0, ...STAND, head: [14, 8, -6], chest: [6, 8, 0], handL: [0.4, 1.16, 0.3], handR: [-0.06, 1.06, 0.2], poleL: [0.5, -0.8, 0.2] },
    { t: 0.2, handR: [-0.05, 0.96, 0.22], head: [18, 8, -6] },
    { t: 0.4, handR: [-0.06, 1.06, 0.2], handL: [0.4, 1.17, 0.31] },
    { t: 0.6, handR: [-0.05, 0.96, 0.22], head: [16, 8, -6] },
  ]),
  loop('read', 5, 'floor', [
    { t: 0, ...STAND, head: [26, 0, 0], chest: [4, 0, 0], handL: [0.09, 1.18, 0.3], handR: [-0.09, 1.18, 0.3] },
    { t: 3.6, handR: [-0.09, 1.18, 0.3] },
    { t: 4.1, handR: [0.06, 1.24, 0.32], head: [24, 4, 0] },
  ]),
  // ---- standing, social and feelings
  loop('wave', 1.2, 'floor', [
    { t: 0, ...STAND, head: [-4, -6, 4], chest: [0, -6, 0], handR: [-0.34, 1.78, 0.18], poleR: [-0.9, -0.3, -0.1] },
    { t: 0.3, handR: [-0.46, 1.72, 0.16] },
    { t: 0.6, handR: [-0.32, 1.8, 0.18] },
    { t: 0.9, handR: [-0.46, 1.72, 0.16] },
  ]),
  loop('laugh', 1, 'floor', [
    { t: 0, ...STAND, hipsD: [0, 0, 0], chest: [-12, 0, 0], head: [-16, 0, 0], ...both('clav', [6, 0]), handL: [0.1, 1.0, 0.18], handR: [-0.1, 1.0, 0.18] },
    { t: 0.25, chest: [10, 0, 0], head: [6, 0, 0], ...both('clav', [0, 0]), hipsD: [0, -0.02, 0] },
    { t: 0.5, chest: [-14, 4, 0], head: [-18, 4, 0], ...both('clav', [7, 0]), hipsD: [0, 0, 0] },
    { t: 0.75, chest: [8, 0, 0], head: [4, 0, 0], ...both('clav', [0, 0]), hipsD: [0, -0.02, 0] },
  ]),
  loop('hug', 2.4, 'floor', [
    { t: 0, ...STAND, chest: [8, -6, 0], head: [6, -20, 0], handL: [-0.06, 1.3, 0.3], handR: [0.08, 1.18, 0.3], poleL: [0.8, 0, 0.2], poleR: [-0.8, -0.2, 0.2] },
    { t: 1.2, chest: [8, 6, 0], handL: [-0.04, 1.32, 0.29], handR: [0.1, 1.16, 0.29] },
  ]),
  loop('kiss', 2.4, 'floor', [
    { t: 0, ...STAND, chest: [10, 0, 0], neck: [6, 0, 0], head: [6, -12, 6], handL: [0.16, 1.14, 0.3], handR: [-0.16, 1.16, 0.3], poleL: [0.8, -0.4, -0.2], poleR: [-0.8, -0.4, -0.2] },
    { t: 1.2, head: [8, -14, 8], handL: [0.15, 1.18, 0.3] },
  ]),
  loop('argue', 1.4, 'floor', [
    { t: 0, ...STAND, chest: [6, 8, 0], head: [6, 6, 0], handL: [0.22, 1.0, -0.02], poleL: [0.9, 0, -0.3], handR: [-0.16, 1.36, 0.42], poleR: [-0.7, -0.7, 0] },
    { t: 0.25, chest: [14, 4, 0], head: [12, 2, 0], handR: [-0.1, 1.24, 0.56] },
    { t: 0.55, chest: [6, 8, 0], head: [2, 6, 0], handR: [-0.2, 1.44, 0.4] },
    { t: 0.8, chest: [14, 4, 0], head: [12, 2, 0], handR: [-0.12, 1.26, 0.55] },
    { t: 1.1, chest: [4, 10, 0], handR: [-0.3, 1.2, 0.3] },
  ]),
  loop('cry', 1.2, 'floor', [
    { t: 0, ...STAND, chest: [18, 0, 0], neck: [10, 0, 0], head: [22, 0, 0], ...both('clav', [4, 6]), handL: [0.05, 1.5, 0.14], handR: [-0.05, 1.5, 0.14], poleL: [0.6, -0.8, 0.2], poleR: [-0.6, -0.8, 0.2] },
    { t: 0.3, ...both('clav', [9, 6]), chest: [20, 0, 0] },
    { t: 0.6, ...both('clav', [3, 6]), chest: [17, 0, 0] },
    { t: 0.9, ...both('clav', [8, 6]), chest: [21, 0, 2] },
  ]),
  loop('phone', 4, 'floor', [
    { t: 0, ...STAND, hipsD: [0.02, 0, 0], head: [6, -6, -10], handR: [-0.1, 1.6, 0.04], poleR: [-0.6, -0.8, 0.1], handL: [0.0, 1.04, 0.16] },
    { t: 1.6, handL: [0.18, 1.12, 0.32], head: [4, -12, -10] },
    { t: 2.4, handL: [0.0, 1.04, 0.16], hipsD: [-0.02, 0, 0] },
  ]),
  loop('think', 5, 'floor', [
    { t: 0, ...STAND, head: [8, 10, 6], chest: [4, 0, 0], handR: [-0.03, 1.48, 0.13], poleR: [-0.3, -0.9, 0.3], handL: [-0.06, 1.12, 0.14], poleL: [0.6, -0.6, 0.1] },
    { t: 2.5, head: [-6, -8, -4], handR: [-0.02, 1.5, 0.14] },
  ]),
  // ---- whole body
  loop('dance', 1, 'floor', [
    { t: 0, ...STAND, hipsD: [0.05, -0.04, 0], pelvis: [0, 10, -4], chest: [0, -16, 4], head: [0, 10, 0], kneeL: 6, kneeR: 22, legL: [4, 8, 0], legR: [16, 4, 0],
      armL: [60, 40, 0], elbowL: [95, 0], armR: [20, 25, 0], elbowR: [70, 0] },
    { t: 0.5, hipsD: [-0.05, -0.04, 0], pelvis: [0, -10, 4], chest: [0, 16, -4], head: [0, -10, 0], kneeL: 22, kneeR: 6, legL: [16, 4, 0], legR: [4, 8, 0],
      armL: [20, 25, 0], elbowL: [70, 0], armR: [60, 40, 0], elbowR: [95, 0] },
  ], { info: { beat: 0.5 } }),
  loop('exercise', 1, 'floor', [
    { t: 0, ...STAND, hipsD: [0, 0, 0], ...both('leg', [0, 2, 0]), ...both('knee', 4), ...both('arm', [0, 8, 0]), ...both('elbow', [8, 0]) },
    { t: 0.25, hipsD: [0, -0.05, 0], ...both('leg', [4, 14, 0]), ...both('knee', 14), ...both('arm', [0, 95, 0]) },
    { t: 0.5, hipsD: [0, -0.03, 0], ...both('leg', [0, 17, 0]), ...both('knee', 6), ...both('arm', [0, 168, 0]), ...both('elbow', [4, 0]) },
    { t: 0.75, hipsD: [0, -0.05, 0], ...both('leg', [4, 9, 0]), ...both('knee', 14), ...both('arm', [0, 90, 0]) },
  ]),
];
export const MOTION_NAMES = MOTIONS.map((m) => m.name);

/** The capture clips every packed person carries, and which anim words use them. */
export const CAPTURE = { walk: 'walk', run: 'run', talk: 'talk' };
/** Every canonical anim word: a capture clip or an authored one (unknown words fall back to idle). */
export const ANIM_WORDS = ['idle', 'walk', 'run', 'sit', 'sleep', 'eat', 'cook', 'shower', 'toilet', 'talk', 'laugh', 'wave', 'hug', 'kiss',
  'argue', 'dance', 'read', 'watch_tv', 'computer', 'exercise', 'clean', 'fix', 'play', 'cry', 'phone', 'paint', 'instrument', 'bath', 'think'];
/** Which outfit an anim asks for (otherwise the Neighbor's everyday clothes). */
export const ANIM_OUTFIT = { sleep: 'sleep', exercise: 'athletic' };

/** The clip an anim word plays: { kind: 'capture' | 'authored', name }. */
export function clipFor(anim) {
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
