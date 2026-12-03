// Neighbors for the Roku sprites: stylised, rounded original figures built from three.js primitives, posed by
// a tiny joint hierarchy. Each figure stands on the origin, faces +z, and is about 1.7 m tall (spec.height scales it).
//   makePerson(spec) -> { root, j }      spec: { skin, hair, hairStyle: 'curls'|'bob'|'short'|'bun', top, bottom, shoes, build, height }
//   pose(person, name)                   name: idle, walk0..3, sit, sleep, floor, eat0/1, talk0/1, cook0/1, dance0/1, hug, wave, type, read
import * as THREE from 'three';

const mat = (color, rough = 0.75, extra = {}) => new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: rough, metalness: 0, ...extra });
const shade = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();

function mesh(geo, m, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  return o;
}
const capsule = (r, len) => new THREE.CapsuleGeometry(r, len, 6, 16);

// Leg and arm lengths (m) before spec.height scaling.
export const BODY = { hipY: 0.88, thigh: 0.41, shin: 0.4, upper: 0.27, fore: 0.25, shoulderY: 1.33, shoulderX: 0.185, hipX: 0.085, headY: 1.53, headR: 0.148 };

export function makePerson(spec) {
  const B = BODY, bw = spec.build ?? 1;
  const skin = mat(spec.skin, 0.62), top = mat(spec.top, 0.85), bottom = mat(spec.bottom, 0.85), shoe = mat(spec.shoes, 0.5);
  const hairM = mat(spec.hair, 0.55), dark = mat('#231a17', 0.4), white = mat('#ffffff', 0.3), blush = mat('#ff8c8c', 0.9, { transparent: true, opacity: 0.35 });
  const root = new THREE.Group();
  const body = new THREE.Group(); // everything; scaled by height
  body.scale.setScalar(spec.height ?? 1);
  root.add(body);
  const j = {};

  // hips: the pivot for the whole upper body and the legs
  j.hips = new THREE.Group(); j.hips.position.y = B.hipY + 0.04; body.add(j.hips);
  const pelvis = mesh(new THREE.SphereGeometry(0.15, 24, 16), bottom, 0, -0.02, 0); pelvis.scale.set(1.0 * bw, 0.7, 0.78); j.hips.add(pelvis);

  // torso: a lathe from waist to shoulders, slightly flattened front to back
  j.chest = new THREE.Group(); j.hips.add(j.chest);
  const prof = [[0.0, -0.04], [0.142, -0.02], [0.15, 0.08], [0.165, 0.22], [0.168, 0.3], [0.15, 0.37], [0.09, 0.42], [0.0, 0.43]].map(([r, y]) => new THREE.Vector2(r * bw, y));
  const torso = mesh(new THREE.LatheGeometry(prof, 28), top, 0, 0, 0); torso.scale.z = 0.72; j.chest.add(torso);
  // collar and a hem line so the outfit reads at small sizes
  const collar = mesh(new THREE.TorusGeometry(0.055, 0.016, 8, 20), mat(shade(spec.top, 0.75), 0.8), 0, 0.415, 0.0); collar.rotation.x = Math.PI / 2; j.chest.add(collar);
  const hem = mesh(new THREE.TorusGeometry(0.147 * bw, 0.012, 6, 28), mat(shade(spec.top, 0.8), 0.8), 0, -0.015, 0); hem.rotation.x = Math.PI / 2; hem.scale.y = 0.72; j.chest.add(hem);

  // neck and head
  const neck = mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.1, 14), skin, 0, 0.46, 0); j.chest.add(neck);
  j.head = new THREE.Group(); j.head.position.y = B.headY - (B.hipY + 0.04); j.chest.add(j.head);
  const head = mesh(new THREE.SphereGeometry(B.headR, 32, 24), skin); head.scale.set(1, 1.04, 0.97); j.head.add(head);
  for (const s of [-1, 1]) {
    const eye = mesh(new THREE.SphereGeometry(0.019, 12, 10), dark, s * 0.05, 0.012, 0.122); eye.scale.z = 0.6; j.head.add(eye);
    const glint = mesh(new THREE.SphereGeometry(0.006, 8, 6), white, s * 0.05 + 0.006, 0.02, 0.133); j.head.add(glint);
    const brow = mesh(new THREE.BoxGeometry(0.04, 0.009, 0.01), hairM, s * 0.052, 0.058, 0.124); brow.rotation.z = s * -0.12; j.head.add(brow);
    const cheek = mesh(new THREE.SphereGeometry(0.026, 10, 8), blush, s * 0.078, -0.035, 0.105); cheek.scale.z = 0.4; cheek.castShadow = false; j.head.add(cheek);
    const ear = mesh(new THREE.SphereGeometry(0.03, 12, 10), skin, s * 0.137, 0.0, -0.005); ear.scale.set(0.5, 1, 0.8); j.head.add(ear);
  }
  const nose = mesh(new THREE.SphereGeometry(0.02, 12, 10), mat(shade(spec.skin, 0.93), 0.6), 0, -0.018, 0.136); j.head.add(nose);
  const mouth = mesh(new THREE.TorusGeometry(0.026, 0.006, 6, 16, Math.PI), mat('#7a2e2e', 0.6), 0, -0.058, 0.124); mouth.rotation.z = Math.PI; j.head.add(mouth);
  addHair(j.head, spec.hairStyle, hairM, B.headR);

  // arms
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const sh = new THREE.Group(); sh.position.set(s * B.shoulderX * bw, B.shoulderY - (B.hipY + 0.04), 0); j.chest.add(sh);
    const cap = mesh(new THREE.SphereGeometry(0.058, 16, 12), top); sh.add(cap);
    sh.add(mesh(capsule(0.056, B.upper - 0.06), top, 0, -B.upper / 2, 0));
    const el = new THREE.Group(); el.position.y = -B.upper; sh.add(el);
    el.add(mesh(capsule(0.047, B.fore - 0.06), skin, 0, -B.fore / 2, 0));
    const hand = mesh(new THREE.SphereGeometry(0.046, 14, 12), skin, 0, -B.fore - 0.02, 0.0); hand.scale.set(0.8, 1.05, 0.9); el.add(hand);
    j['sh' + side] = sh; j['el' + side] = el; j['hand' + side] = hand;
  }

  // legs
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const hp = new THREE.Group(); hp.position.set(s * B.hipX * bw, -0.04, 0); j.hips.add(hp);
    hp.add(mesh(capsule(0.076, B.thigh - 0.06), bottom, 0, -B.thigh / 2, 0));
    const kn = new THREE.Group(); kn.position.y = -B.thigh; hp.add(kn);
    kn.add(mesh(capsule(0.064, B.shin - 0.06), bottom, 0, -B.shin / 2, 0));
    const ft = new THREE.Group(); ft.position.y = -B.shin; kn.add(ft);
    const foot = mesh(new THREE.SphereGeometry(0.065, 16, 10), shoe, 0, -0.025, 0.045); foot.scale.set(0.85, 0.6, 1.5); ft.add(foot);
    j['hip' + side] = hp; j['kn' + side] = kn; j['ft' + side] = ft;
  }
  return { root, body, j, spec };
}

function addHair(head, style, m, R) {
  const r = R * 1.09;
  const cap = (t0, t1, p0 = 0, pl = Math.PI * 2) => mesh(new THREE.SphereGeometry(r, 32, 16, p0, pl, t0, t1), m);
  const front = Math.PI / 2; // SphereGeometry phi that points to +z
  if (style === 'bob') {
    const top = cap(0, 1.05); top.position.y = 0.012; head.add(top);
    const sides = cap(0.9, 1.25, front + 0.95, Math.PI * 2 - 1.9); sides.position.y = 0.012; head.add(sides);
    const fringe = mesh(new THREE.SphereGeometry(r * 1.01, 24, 8, front - 0.95, 1.9, 0.55, 0.5), m); fringe.position.y = 0.0; head.add(fringe);
  } else if (style === 'curls') {
    const base = cap(0, 1.25); base.position.y = 0.005; head.add(base);
    const blob = new THREE.SphereGeometry(0.048, 12, 10);
    let k = 0;
    for (let t = 0.2; t < 1.9; t += 0.34) {
      const n = Math.max(3, Math.round(Math.sin(t) * 12));
      for (let i = 0; i < n; i++) {
        const ph = (i / n) * Math.PI * 2 + (k++ % 2) * 0.3;
        const x = -Math.cos(ph) * Math.sin(t), z = Math.sin(ph) * Math.sin(t), y = Math.cos(t);
        if (z > 0.35 && y < 0.55) continue; // keep the face clear
        head.add(mesh(blob, m, x * r * 1.02, y * r * 1.02 + 0.01, z * r * 1.02));
      }
    }
  } else if (style === 'bun') {
    const base = cap(0, 1.3); base.position.y = 0.006; head.add(base);
    head.add(mesh(new THREE.SphereGeometry(0.065, 16, 12), m, 0, r * 0.95, -r * 0.45));
  } else {
    const base = cap(0, 1.0); base.position.y = 0.01; head.add(base);
    const back = cap(0.9, 0.9, front + 1.2, Math.PI * 2 - 2.4); head.add(back);
  }
}

// ---------- poses ----------
function reset(P) {
  const { j, body } = P;
  for (const g of Object.values(j)) if (g.isGroup) g.rotation.set(0, 0, 0);
  j.hips.position.y = BODY.hipY + 0.04;
  body.rotation.set(0, 0, 0);
  body.position.set(0, 0, 0);
  j.shL.rotation.z = 0.09; j.shR.rotation.z = -0.09;
  j.elL.rotation.x = -0.12; j.elR.rotation.x = -0.12;
  for (const b of P.extras || []) b.parent && b.parent.remove(b);
  P.extras = [];
}

function sit(P, seat = 0.46) {
  const { j } = P;
  j.hips.position.y = seat + 0.07;
  j.hipL.rotation.x = j.hipR.rotation.x = -Math.PI / 2 + 0.06;
  j.knL.rotation.x = j.knR.rotation.x = Math.PI / 2 - 0.02;
  j.ftL.rotation.x = j.ftR.rotation.x = -0.05;
  j.chest.rotation.x = -0.04;
  j.hips.position.z = -0.08;
  j.shL.rotation.x = j.shR.rotation.x = -0.35; j.elL.rotation.x = j.elR.rotation.x = -0.55;
  j.shL.rotation.z = 0.12; j.shR.rotation.z = -0.12;
}

function lie(P, y) {
  const { j, body } = P;
  // lie on the back, head towards -z, feet towards +z, centred on the origin
  body.rotation.x = -Math.PI / 2;
  body.position.set(0, y + 0.1, 0.86 * (P.spec.height ?? 1));
  j.shL.rotation.z = 0.2; j.shR.rotation.z = -0.2;
  j.hipL.rotation.z = 0.04; j.hipR.rotation.z = -0.04;
  j.ftL.rotation.x = j.ftR.rotation.x = 0.9;
  j.head.rotation.x = 0.15;
}

export function pose(P, name) {
  reset(P);
  const { j } = P;
  const walk = name.match(/^walk(\d)$/);
  if (walk) {
    const p = Number(walk[1]) * Math.PI / 2;
    j.hipL.rotation.x = -0.46 * Math.cos(p); j.hipR.rotation.x = 0.46 * Math.cos(p);
    j.knL.rotation.x = 0.12 + 0.55 * Math.max(0, Math.sin(p)); j.knR.rotation.x = 0.12 + 0.55 * Math.max(0, -Math.sin(p));
    j.ftL.rotation.x = j.ftR.rotation.x = 0.05;
    j.shL.rotation.x = 0.42 * Math.cos(p); j.shR.rotation.x = -0.42 * Math.cos(p);
    j.elL.rotation.x = j.elR.rotation.x = -0.35;
    j.hips.position.y -= Math.abs(Math.cos(p)) * 0.025;
    j.chest.rotation.x = 0.05;
    j.chest.rotation.y = 0.08 * Math.cos(p);
    return;
  }
  switch (name) {
    case 'idle': j.head.rotation.x = -0.04; break;
    case 'sit': sit(P); break;
    case 'type': sit(P, 0.48); j.shL.rotation.x = j.shR.rotation.x = -0.95; j.elL.rotation.x = j.elR.rotation.x = -0.75; j.shL.rotation.z = -0.05; j.shR.rotation.z = 0.05; j.head.rotation.x = 0.08; break;
    case 'eat0': sit(P); j.shR.rotation.x = -0.7; j.shR.rotation.z = 0.25; j.elR.rotation.x = -2.0; j.head.rotation.x = 0.1; break;
    case 'eat1': sit(P); j.shR.rotation.x = -0.75; j.elR.rotation.x = -0.6; j.shL.rotation.x = -0.75; j.elL.rotation.x = -0.6; j.head.rotation.x = 0.2; break;
    case 'sleep': lie(P, 0.52); break;
    case 'floor': lie(P, 0.0); j.shL.rotation.z = 1.0; j.shR.rotation.z = -1.0; j.elL.rotation.x = -0.6; j.knL.rotation.x = 0.5; j.hipL.rotation.x = -0.4; j.head.rotation.y = 0.6; break;
    case 'talk0': j.shR.rotation.x = -0.55; j.shR.rotation.z = -0.35; j.elR.rotation.x = -1.1; j.head.rotation.z = 0.08; j.chest.rotation.y = -0.06; break;
    case 'talk1': j.shL.rotation.x = -0.65; j.shL.rotation.z = 0.4; j.elL.rotation.x = -1.0; j.shR.rotation.x = -0.2; j.head.rotation.z = -0.08; j.head.rotation.x = -0.08; j.chest.rotation.y = 0.06; break;
    case 'cook0': j.shL.rotation.x = j.shR.rotation.x = -0.6; j.elL.rotation.x = j.elR.rotation.x = -0.95; j.shL.rotation.z = -0.1; j.shR.rotation.z = 0.1; j.head.rotation.x = 0.22; j.chest.rotation.x = 0.1; break;
    case 'cook1': j.shL.rotation.x = -0.45; j.shR.rotation.x = -0.85; j.elL.rotation.x = -1.1; j.elR.rotation.x = -0.7; j.shR.rotation.z = 0.25; j.head.rotation.x = 0.22; j.chest.rotation.x = 0.1; j.chest.rotation.y = -0.1; break;
    case 'dance0': j.shL.rotation.z = 2.5; j.shR.rotation.z = -2.5; j.elL.rotation.x = j.elR.rotation.x = -0.3; j.knL.rotation.x = 0.35; j.hipL.rotation.x = -0.3; j.hips.position.y -= 0.03; j.chest.rotation.z = 0.12; j.head.rotation.z = 0.15; break;
    case 'dance1': j.shL.rotation.z = 1.3; j.shR.rotation.z = -1.3; j.elL.rotation.z = 0.8; j.elR.rotation.z = -0.8; j.knR.rotation.x = 0.35; j.hipR.rotation.x = -0.3; j.hips.position.y -= 0.03; j.chest.rotation.z = -0.12; j.head.rotation.z = -0.15; break;
    case 'hug': j.shL.rotation.x = j.shR.rotation.x = -1.35; j.shL.rotation.z = -0.35; j.shR.rotation.z = 0.35; j.elL.rotation.x = j.elR.rotation.x = -0.5; j.chest.rotation.x = 0.12; j.head.rotation.x = 0.05; break;
    case 'wave': j.shR.rotation.z = -2.45; j.elR.rotation.z = -0.35; j.head.rotation.z = 0.08; j.head.rotation.x = -0.08; break;
    case 'read': {
      j.shL.rotation.x = j.shR.rotation.x = -0.7; j.elL.rotation.x = j.elR.rotation.x = -1.25; j.shL.rotation.z = -0.2; j.shR.rotation.z = 0.2; j.head.rotation.x = 0.3;
      const book = mesh(new THREE.BoxGeometry(0.2, 0.15, 0.035), mat('#b5483b', 0.6), 0, 0, 0);
      j.chest.add(book); book.position.set(0, 0.18, 0.27); book.rotation.x = -0.6; P.extras.push(book);
      break;
    }
    default: break;
  }
}
