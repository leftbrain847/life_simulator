// More body layers in world_builder's body_pose.js style (vendor/world_builder/body_pose.js): game-agnostic gestures
// and whole-body moves that layer over the idle clip, eased in and out by body_pose's own weights. Pass `extendBodies`
// as createBodies' fourth argument. Every rhythm is body_map's cycle()/wave() of the figure's seed and the clock, so the
// same seed and time give the same pose. Sizes are metres before the figure's scale (it.sc); angles are radians.
import * as THREE from 'three';
import { cycle, wave } from '../../../vendor/world_builder/body_map.js';

export const POSES = {
  rhythm: { wave: [0.55], laugh: [0.42, 0.5], cry: [0.9], scrub: [0.5], dance: [0.95], jacks: [0.9, 0.5], paint: [1.4], strum: [0.32], tinker: [0.8], type: [0.22], book: [9, 0.08] },
  wave: { up: 0.3, out: 0.32, ahead: 0.08, swing: 0.09 },
  phone: { ear: [0.09, -0.03, 0.01], other: [0.16, -0.32, 0.12] }, // [out, down, ahead] from the head
  think: { chin: [0.0, -0.11, 0.11], wrist: 0.05, across: [0.06, -0.3, 0.16] },
  cry: { face: [0.045, -0.05, 0.1], bow: 0.18, sob: 0.035 },
  laugh: { belly: [0.11, -0.28, 0.16], back: 0.14 },
  hug: { reach: 0.3, apart: 0.2, up: 0.1 },
  kiss: { lean: 0.13, reach: 0.27, apart: 0.19, up: 0.12 },
  scrub: { up: 0.1, apart: 0.09, rub: 0.04 },
  dance: { sway: 0.05, bob: 0.03, twist: 0.16, arm: [0.3, 0.18, 0.14] }, // arm: [out, up at top, ahead]
  jacks: { arms: 1.55, legs: 0.2, hop: 0.05 },
  paint: { stroke: [0.12, 0.1], palette: [0.22, -0.22, 0.22] },
  strum: { neck: [-0.34, -0.06, 0.24], body: [0.06, -0.26, 0.27], strum: 0.05 }, // [right, up, ahead] from the chest
  book: { at: [0.1, -0.1, 0.3] },
  tinker: { ahead: 0.45, up: 0.18, apart: 0.14, tap: 0.04 },
  type: { tap: 0.012 },
};

const m = (c, r = 0.6) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
const shared = (g) => { g.userData.shared = 1; return g; };
/** Hand props for the new layers ([geometry, material, offset [right, up, ahead] from the hand | null, place?]). */
function props() {
  const guitar = new THREE.Group();
  const body = new THREE.Mesh(shared(new THREE.CylinderGeometry(0.17, 0.17, 0.08, 18).rotateX(Math.PI / 2)), m(0xa86b3c, 0.45));
  const neck = new THREE.Mesh(shared(new THREE.BoxGeometry(0.5, 0.05, 0.025)), m(0x4a3324, 0.6)); neck.position.set(-0.36, 0.0, 0);
  body.castShadow = neck.castShadow = true; guitar.add(body, neck);
  return {
    phone: [shared(new THREE.BoxGeometry(0.012, 0.14, 0.07)), m(0x22262c, 0.3), [0, -0.02, 0.03]],
    book: [shared(new THREE.BoxGeometry(0.2, 0.025, 0.15)), m(0x3f6f8f, 0.7), [-0.05, 0.02, 0.06]],
    brush: [shared(new THREE.CylinderGeometry(0.006, 0.004, 0.2, 6).rotateX(Math.PI / 2.4)), m(0x7a5a3a, 0.6), [0, -0.01, 0.06]],
    wrench: [shared(new THREE.BoxGeometry(0.03, 0.015, 0.2)), m(0x8d9399, 0.35), [0, -0.02, 0.07]],
    block: [shared(new THREE.BoxGeometry(0.08, 0.08, 0.08)), m(0xe0566b, 0.7), [0, -0.05, 0.05]],
    // the guitar sits across the body, from the strumming hand to the fretting one
    guitar: [shared(new THREE.BoxGeometry(0.001, 0.001, 0.001)), m(0xffffff), null, (mesh, n, it, kit) => {
      if (!mesh.userData.guitar) { mesh.add(guitar.clone()); mesh.userData.guitar = 1; mesh.material.visible = false; }
      // local -x (the neck) toward the fretting hand, local +z (the face) forward
      const b = n.bones, a = new THREE.Vector3(), c = new THREE.Vector3(); kit.wp(b.rh, a); kit.wp(b.lh, c);
      const x = a.clone().sub(c).normalize(), z = kit.F.clone().addScaledVector(x, -kit.F.dot(x)).normalize(), y = new THREE.Vector3().crossVectors(z, x);
      mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
      mesh.position.copy(a).addScaledVector(x, 0.03 * it.sc).addScaledVector(kit.F, -0.035 * it.sc);
    }],
  };
}

/** The extra layers: createBodies(parent, BODY, POSE, extendBodies). */
export function extendBodies(kit, P = POSES) {
  const { ik, turn, weighted, wp, F, R, UP, DOWN, PITCH, ARMS, SPINE, L } = kit;
  const c = new THREE.Vector3(), d = new THREE.Vector3();
  const RH = ['ra', 'rfa', 'rh'], LH = ['la', 'lfa', 'lh'];
  /** A point from bone `from`: [right, up, ahead] metres (scaled by it.sc). */
  const at = (n, it, from, [r, u, a], side = 1) => { wp(n.bones[from], c); return c.clone().addScaledVector(R, r * side * it.sc).addScaledVector(UP, u * it.sc).addScaledVector(F, a * it.sc); };
  const pole = (side, down = 1, back = 0) => d.copy(R).multiplyScalar(side).addScaledVector(DOWN, down).addScaledVector(F, -back).normalize().clone();
  const right = (n, t, p) => ik(n.bones.ra, n.bones.rfa, n.bones.rh, t, p);
  const left = (n, t, p) => ik(n.bones.la, n.bones.lfa, n.bones.lh, t, p);
  const both = (n, it, from, pt, poleOf) => { left(n, at(n, it, from, pt, -1), poleOf(-1)); right(n, at(n, it, from, pt, 1), poleOf(1)); };

  const layers = {
    wave(n, it, w, t) {
      const W = P.wave, s = wave(it.seed, t, P.rhythm.wave) * W.swing;
      weighted(n, RH, w, () => right(n, at(n, it, 'ra', [W.out + s, W.up, W.ahead]), pole(1, 1.2, -0.3)));
    },
    phone(n, it, w) {
      weighted(n, RH, w, () => right(n, at(n, it, 'head', P.phone.ear), pole(1, 1, 0.2)));
      weighted(n, LH, w, () => left(n, at(n, it, 'head', P.phone.other, -1), pole(-1, 1, 0.3)));
    },
    think(n, it, w) {
      const T = P.think;
      weighted(n, LH, w, () => left(n, at(n, it, 'chest', T.across, 1), pole(-1, 1, 0.2)));
      weighted(n, RH, w, () => right(n, at(n, it, 'head', T.chin).addScaledVector(DOWN, T.wrist * it.sc), pole(1, 1, 0)));
    },
    cry(n, it, w, t) {
      const C = P.cry, sob = Math.max(0, wave(it.seed, t, P.rhythm.cry)) * C.sob;
      weighted(n, SPINE, w, () => turn(n.bones.chest, PITCH, -(C.bow + sob)));
      weighted(n, ARMS, w, () => both(n, it, 'head', C.face, (s) => pole(s, 1, 0)));
    },
    laugh(n, it, w, t) {
      const k = cycle(it.seed, t, P.rhythm.laugh);
      weighted(n, SPINE, w, () => turn(n.bones.chest, PITCH, P.laugh.back * (0.4 + 0.6 * k)));
      weighted(n, ARMS, w, () => both(n, it, 'chest', P.laugh.belly, (s) => pole(s, 1, 0.3)));
    },
    hug(n, it, w) {
      const H = P.hug;
      weighted(n, ARMS, w, () => both(n, it, 'chest', [H.apart, H.up, H.reach], (s) => pole(s, 0.3, 0.6)));
    },
    kiss(n, it, w) {
      const K = P.kiss;
      weighted(n, SPINE, w, () => turn(n.bones.chest, PITCH, -K.lean));
      weighted(n, ARMS, w, () => both(n, it, 'chest', [K.apart, K.up, K.reach], (s) => pole(s, 1, 0.4)));
    },
    scrub(n, it, w, t) {
      const S = P.scrub, r = wave(it.seed, t, P.rhythm.scrub) * S.rub;
      weighted(n, ARMS, w, () => {
        left(n, at(n, it, 'head', [S.apart + r, S.up, 0], -1), pole(-1, 0.6, 0));
        right(n, at(n, it, 'head', [S.apart - r, S.up, 0.02], 1), pole(1, 0.6, 0));
      });
    },
    dance(n, it, w, t) {
      const D = P.dance, s = wave(it.seed, t, P.rhythm.dance), b = Math.abs(wave(it.seed, t * 2, P.rhythm.dance));
      n.root.position.addScaledVector(R, s * D.sway * it.sc * w).addScaledVector(UP, -b * D.bob * it.sc * w); n.root.updateMatrixWorld(true);
      weighted(n, SPINE, w, () => turn(n.bones.chest, UP, s * D.twist));
      const [o, u, a] = D.arm;
      weighted(n, ARMS, w, () => {
        left(n, at(n, it, 'la', [o, u * Math.max(0, s), a], -1), pole(-1, 1, 0.2));
        right(n, at(n, it, 'ra', [o, u * Math.max(0, -s), a], 1), pole(1, 1, 0.2));
      });
    },
    jacks(n, it, w, t) {
      const J = P.jacks, k = cycle(it.seed, t, P.rhythm.jacks);
      n.root.position.addScaledVector(UP, Math.sin(k * Math.PI) * J.hop * it.sc * w); n.root.updateMatrixWorld(true);
      weighted(n, ['lu', 'ru', 'lf', 'rf'], w, () => {
        turn(n.bones.lu, F, k * J.legs); turn(n.bones.lf, F, -k * J.legs);
        turn(n.bones.ru, F, -k * J.legs); turn(n.bones.rf, F, k * J.legs);
      });
      weighted(n, ARMS, w, () => {
        turn(n.bones.la, F, k * J.arms * 1.6); turn(n.bones.ra, F, -k * J.arms * 1.6);
      });
    },
    paint(n, it, w, t) {
      const s = kit.surface(it, { reach: 0, far: 0.9 }); if (!s) return;
      const [sx, sy] = P.paint.stroke, a = wave(it.seed, t, P.rhythm.paint), b = wave(it.seed, t * 1.7, P.rhythm.paint, 1);
      weighted(n, RH, w, () => right(n, kit.within(n, it, s.clone().addScaledVector(R, (0.1 + a * sx) * it.sc).addScaledVector(UP, (0.15 + b * sy) * it.sc)), pole(1, 1, 0.3)));
      weighted(n, LH, w, () => left(n, at(n, it, 'chest', P.paint.palette, -1), pole(-1, 1, 0.2)));
    },
    strum(n, it, w, t) {
      const G = P.strum, s = wave(it.seed, t, P.rhythm.strum) * G.strum;
      weighted(n, SPINE, w, () => turn(n.bones.chest, PITCH, -0.08));
      weighted(n, ARMS, w, () => {
        left(n, at(n, it, 'chest', G.neck), pole(-1, 1, 0.5));
        right(n, at(n, it, 'chest', [G.body[0], G.body[1] + s, G.body[2]]), pole(1, 0.4, 0.8));
      });
    },
    book(n, it, w, t) {
      const k = cycle(it.seed, t, P.rhythm.book) * 0.04; // a page turned now and then
      weighted(n, ARMS, w, () => both(n, it, 'chest', [P.book.at[0], P.book.at[1] + k, P.book.at[2]], (s) => pole(s, 1, 0.3)));
    },
    tinker(n, it, w, t) {
      const T = P.tinker, k = wave(it.seed, t, P.rhythm.tinker) * T.tap;
      const base = n.root.position.clone().addScaledVector(F, T.ahead * it.sc).addScaledVector(UP, T.up * it.sc);
      weighted(n, ARMS, w, () => {
        left(n, base.clone().addScaledVector(R, -T.apart * it.sc), pole(-1, 0.6, 0.4));
        right(n, base.clone().addScaledVector(R, T.apart * it.sc).addScaledVector(UP, Math.max(0, k) * it.sc), pole(1, 0.6, 0.4));
      });
    },
    type(n, it, w, t) {
      L.table(n, it, w); // hands on the desk (body_pose), fingers tapping
      const k = wave(it.seed, t, P.rhythm.type) * P.type.tap;
      weighted(n, ['rh', 'lh'], w, () => { turn(n.bones.rh, R, k * 8); turn(n.bones.lh, R, -k * 8); });
    },
  };
  return { layers, props: props() };
}

/** The layer names this module adds. */
export const NEW_LAYERS = ['wave', 'phone', 'think', 'cry', 'laugh', 'hug', 'kiss', 'scrub', 'dance', 'jacks', 'paint', 'strum', 'book', 'tinker', 'type'];
