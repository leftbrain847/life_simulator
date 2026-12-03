// Browser side of roku/scripts/render_sprites.mjs: renders every Roku sprite with three.js through one fixed
// isometric camera (true 2:1, 30 degrees down, 45 degrees around) and returns trimmed PNGs plus anchor offsets.
// Objects are rotated under the camera rather than the camera around them, so the light stays put on screen.
// Multi-tile furniture is cut into one sprite per tile ("chunks", clipped at inner tile borders) so the game can
// depth-sort tile by tile with the painter's algorithm.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CATALOG } from '../../../src/content/catalog.js';
import { buildFurniture, furnitureState } from '../../../src/render/furniture.js';
import { makePerson, pose } from './people.js';

const SS = 2; // supersampling: render at 2x, downscale in a 2D canvas
const CW = 320, CH = 560, AX = 160, AY = 470; // logical canvas and the anchor pixel inside it

let C, S, EL, renderer, scene, camera, lights, shadowCatcher;

function setup(content) {
  C = content;
  S = C.tileW / Math.SQRT2; // px per metre (horizontal)
  EL = (C.elevationDeg * Math.PI) / 180;
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(CW * SS, CH * SS);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.appendChild(renderer.domElement);
  scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
  scene.environmentIntensity = 0.45;
  camera = new THREE.OrthographicCamera(-AX / S, (CW - AX) / S, AY / S, -(CH - AY) / S, 0.1, 80);
  lights = new THREE.Group();
  const hemi = new THREE.HemisphereLight('#fff6e8', '#7d7468', 0.9);
  const key = new THREE.DirectionalLight('#fff1dc', 2.3);
  key.position.set(-3.5, 9, 5.5);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 0.5, far: 30 });
  key.shadow.bias = -0.0005;
  key.shadow.radius = 4;
  const fill = new THREE.DirectionalLight('#dbe8ff', 0.55);
  fill.position.set(6, 3, -2);
  lights.add(hemi, key, key.target, fill);
  scene.add(lights);
  shadowCatcher = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.26 }));
  shadowCatcher.rotation.x = -Math.PI / 2;
  shadowCatcher.receiveShadow = true;
  return { S, tileW: C.tileW };
}

function aim(tx, ty, tz) {
  const d = new THREE.Vector3(Math.cos(EL) * Math.SQRT1_2, Math.sin(EL), Math.cos(EL) * Math.SQRT1_2);
  camera.position.set(tx, ty, tz).addScaledVector(d, 30);
  camera.lookAt(tx, ty, tz);
  camera.updateMatrixWorld();
  lights.position.set(tx, 0, tz);
  lights.children[1].target.position.set(0, 0, 0);
}

// Render `obj` with the anchor (tx, 0, tz) at canvas pixel (AX, AY). Returns a trimmed PNG and its anchor offset.
function shoot(obj, tx, tz, { clip = [], catcher = null, opaque = false, alphaMin = 6 } = {}) {
  const root = new THREE.Group();
  root.add(obj);
  if (catcher) {
    shadowCatcher.scale.set(catcher[2], catcher[3], 1);
    shadowCatcher.position.set(catcher[0] + catcher[2] / 2, 0.002, catcher[1] + catcher[3] / 2);
    root.add(shadowCatcher);
  }
  scene.add(root);
  aim(tx, 0, tz);
  renderer.clippingPlanes = clip;
  renderer.render(scene, camera);
  renderer.clippingPlanes = [];
  scene.remove(root);
  root.remove(shadowCatcher);
  return trim(renderer.domElement, { opaque, alphaMin });
}

function trim(src, { opaque = false, alphaMin = 6 } = {}) {
  const c = document.createElement('canvas');
  c.width = CW; c.height = CH;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = true;
  x.imageSmoothingQuality = 'high';
  x.drawImage(src, 0, 0, CW, CH);
  const img = x.getImageData(0, 0, CW, CH), d = img.data;
  let x0 = CW, y0 = CH, x1 = -1, y1 = -1;
  for (let y = 0; y < CH; y++) for (let i = 0; i < CW; i++) {
    const k = (y * CW + i) * 4;
    if (opaque) { d[k + 3] = d[k + 3] >= 128 ? 255 : 0; }
    if (d[k + 3] >= alphaMin) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    else d[k + 3] = 0;
  }
  x.putImageData(img, 0, 0);
  if (x1 < 0) return null;
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const o = document.createElement('canvas');
  o.width = w; o.height = h;
  o.getContext('2d').drawImage(c, x0, y0, w, h, 0, 0, w, h);
  return { png: o.toDataURL('image/png'), w, h, ax: AX - x0, ay: AY - y0 };
}

// ---------- furniture ----------
const clipX0 = (v) => new THREE.Plane(new THREE.Vector3(1, 0, 0), -v);
const clipX1 = (v) => new THREE.Plane(new THREE.Vector3(-1, 0, 0), v);
const clipZ0 = (v) => new THREE.Plane(new THREE.Vector3(0, 0, 1), -v);
const clipZ1 = (v) => new THREE.Plane(new THREE.Vector3(0, 0, -1), v);

function itemObject(id, state) {
  const comp = C.composites[id];
  if (comp) {
    const g = new THREE.Group();
    g.add(buildFurniture(CATALOG[comp.base], { animate: false }));
    const base = CATALOG[comp.base];
    for (const on of comp.on) {
      const o = buildFurniture(CATALOG[on.item], { animate: false });
      const it = CATALOG[on.item], rr = on.ry || 0;
      o.rotation.y = (rr * Math.PI) / 2;
      const [w, d] = it.footprint;
      o.position.set(on.x + [0, 0, w, d][rr], on.onTop ? base.surfaceHeight || 0 : 0, on.z + [0, w, d, 0][rr]);
      g.add(o);
    }
    return { obj: g, fp: comp.footprint || base.footprint };
  }
  const item = CATALOG[id];
  const obj = buildFurniture(item, { animate: false });
  if (state) furnitureState(obj, { [state]: true });
  return { obj, fp: item.footprint };
}

// Every chunk of one item at the 4 screen rotations: [{ name, rot, i, j, ...shot }]
function renderItem(id, state) {
  const out = [];
  for (let r = 0; r < 4; r++) {
    const { obj, fp } = itemObject(id, state);
    const [w, d] = fp;
    const W = r % 2 ? d : w, D = r % 2 ? w : d;
    const g = new THREE.Group();
    obj.rotation.y = (r * Math.PI) / 2;
    obj.position.set([0, 0, w, d][r], 0, [0, w, d, 0][r]);
    g.add(obj);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
    for (let i = 0; i < W; i++) for (let j = 0; j < D; j++) {
      const clip = [];
      if (i > 0) clip.push(clipX0(i));
      if (i < W - 1) clip.push(clipX1(i + 1));
      if (j > 0) clip.push(clipZ0(j));
      if (j < D - 1) clip.push(clipZ1(j + 1));
      const pad = 0.12;
      const cx0 = i === 0 ? i - pad : i, cx1 = i === W - 1 ? i + 1 + pad : i + 1;
      const cz0 = j === 0 ? j - pad : j, cz1 = j === D - 1 ? j + 1 + pad : j + 1;
      const shot = shoot(g, i + 0.5, j + 0.5, { clip, catcher: [cx0, cz0, cx1 - cx0, cz1 - cz0] });
      const name = `${id}${state ? '~' + state : ''}_r${r}_${i}${j}`;
      if (shot) out.push({ name, rot: r, i, j, W, D, ...shot });
    }
  }
  return out;
}

// ---------- canvas textures ----------
function noiseCanvas(w, h, base, spread, seed, grain = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); x.fillStyle = base; x.fillRect(0, 0, w, h);
  let s = seed >>> 0; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < w * h * 0.08 * grain; i++) {
    const v = (r() - 0.5) * spread;
    x.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`;
    x.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
  }
  return { c, x, r };
}
const tex = (c, srgb = true) => { const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };

const FLOORS = {
  oak(seed = 1) {
    const { c, x, r } = noiseCanvas(512, 512, '#c79a68', 0.12, seed);
    const plank = 512 / 5;
    for (let p = 0; p < 5; p++) {
      const off = ((p * 37) % 5) / 5 * 512;
      const tone = 0.85 + r() * 0.3;
      x.fillStyle = `rgba(${120 * tone | 0},${78 * tone | 0},${40 * tone | 0},0.18)`; x.fillRect(0, p * plank, 512, plank);
      for (let g = 0; g < 14; g++) { x.strokeStyle = `rgba(90,55,25,${0.05 + r() * 0.08})`; x.lineWidth = 1 + r() * 2; const y = p * plank + r() * plank; x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(170, y + r() * 6 - 3, 340, y + r() * 6 - 3, 512, y); x.stroke(); }
      x.fillStyle = 'rgba(70,40,20,0.55)'; x.fillRect(0, p * plank, 512, 2.5);
      x.fillRect(off, p * plank, 3, plank);
    }
    return c;
  },
  bath() {
    const { c, x } = noiseCanvas(512, 512, '#e8eeec', 0.05, 3);
    const n = 4, s = 512 / n;
    for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) { x.fillStyle = (i + k) % 2 ? 'rgba(120,170,175,0.10)' : 'rgba(255,255,255,0.12)'; x.fillRect(i * s, k * s, s, s); }
    x.fillStyle = 'rgba(110,125,130,0.55)';
    for (let i = 0; i <= n; i++) { x.fillRect(i * s - 2, 0, 4, 512); x.fillRect(0, i * s - 2, 512, 4); }
    return c;
  },
  kitchen() {
    const { c, x } = noiseCanvas(512, 512, '#efe7d6', 0.06, 5);
    const n = 2, s = 512 / n;
    for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) if ((i + k) % 2) { x.fillStyle = '#6f8f7d'; x.fillRect(i * s, k * s, s, s); }
    x.fillStyle = 'rgba(60,60,55,0.35)';
    for (let i = 0; i <= n; i++) { x.fillRect(i * s - 2, 0, 4, 512); x.fillRect(0, i * s - 2, 512, 4); }
    return c;
  },
  carpet() { const { c, x } = noiseCanvas(512, 512, '#b9a7c4', 0.16, 9, 3); x.fillStyle = 'rgba(255,255,255,0.04)'; for (let i = 0; i < 512; i += 8) x.fillRect(0, i, 512, 3); return c; },
  grass(seed) {
    const { c, x, r } = noiseCanvas(512, 512, '#6aa84f', 0.16, 11 + seed * 7, 2);
    for (let i = 0; i < 900; i++) { const g = 120 + r() * 80 | 0; x.strokeStyle = `rgba(${40 + r() * 30 | 0},${g},${40 + r() * 20 | 0},0.6)`; x.lineWidth = 1.5; const px = r() * 512, py = r() * 512; x.beginPath(); x.moveTo(px, py); x.lineTo(px + r() * 6 - 3, py - 6 - r() * 10); x.stroke(); }
    if (seed === 2) for (let i = 0; i < 6; i++) { x.fillStyle = ['#fff7c2', '#ffffff', '#f6b0c0'][i % 3]; const px = r() * 512, py = r() * 512; for (let k = 0; k < 5; k++) { x.beginPath(); x.arc(px + Math.cos(k * 1.26) * 6, py + Math.sin(k * 1.26) * 6, 5, 0, 7); x.fill(); } x.fillStyle = '#f2c14e'; x.beginPath(); x.arc(px, py, 4, 0, 7); x.fill(); }
    return c;
  },
  patio() {
    const { c, x, r } = noiseCanvas(512, 512, '#cfc6b8', 0.12, 13);
    const rows = [[0, 300, 512], [300, 212, 512]];
    x.fillStyle = 'rgba(80,72,62,0.5)';
    x.fillRect(0, 0, 512, 5); x.fillRect(0, 256, 512, 5); x.fillRect(0, 0, 5, 512); x.fillRect(300, 0, 5, 256); x.fillRect(180, 256, 5, 256);
    for (let i = 0; i < 4; i++) { x.fillStyle = `rgba(${150 + r() * 40 | 0},${140 + r() * 30 | 0},${120 + r() * 30 | 0},0.18)`; x.fillRect(r() * 400, r() * 400, 120, 120); }
    return rows && c;
  },
  sidewalk() { const { c, x } = noiseCanvas(512, 512, '#c9c9c4', 0.1, 17); x.fillStyle = 'rgba(90,90,90,0.45)'; x.fillRect(0, 0, 512, 4); x.fillRect(0, 0, 4, 512); return c; },
  road() {
    const { c, x } = noiseCanvas(512, 512, '#55575c', 0.14, 19, 2);
    x.fillStyle = '#f2d16b'; x.fillRect(0, 496, 300, 16);
    return c;
  },
  curb() { const { c, x } = noiseCanvas(512, 512, '#55575c', 0.14, 23, 2); x.fillStyle = '#d9d6cf'; x.fillRect(0, 0, 512, 60); x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(0, 60, 512, 8); return c; },
};

function floorTile(kind, r) {
  const k = kind.startsWith('grass') ? 'grass' : kind;
  const c = k === 'grass' ? FLOORS.grass(Number(kind.slice(5))) : FLOORS[k]();
  const m = new THREE.MeshStandardMaterial({ map: tex(c), roughness: 0.85 });
  const ext = 1.04;
  const p = new THREE.Mesh(new THREE.PlaneGeometry(ext, ext), m);
  p.rotation.order = 'YXZ';
  p.rotation.x = -Math.PI / 2;
  p.rotation.y = (r * Math.PI) / 2;
  p.position.set(0.5, 0, 0.5);
  return shoot(p, 0.5, 0.5, { opaque: true });
}

// ---------- walls ----------
function wallFaceCanvas(face) {
  const H = C.walls.height, px = 160; // px per metre
  const w = px, h = Math.round(H * px);
  const col = C.walls.faces[face];
  const { c, x, r } = noiseCanvas(w, h, col, 0.05, face.length * 31);
  if (face === 'out') {
    for (let y = h; y > 0; y -= px * 0.2) { x.fillStyle = 'rgba(40,60,75,0.35)'; x.fillRect(0, y - 3, w, 3); x.fillStyle = 'rgba(255,255,255,0.12)'; x.fillRect(0, y - px * 0.2, w, 4); }
    x.fillStyle = '#8b8781'; x.fillRect(0, h - px * 0.28, w, px * 0.28);
    for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(0,0,0,${r() * 0.12})`; x.fillRect(r() * w, h - px * 0.28 + r() * px * 0.26, 8, 4); }
  } else {
    if (face === 'bath') {
      const t = px * 0.2, top = h - px * 1.2;
      x.fillStyle = '#f3f7f6'; x.fillRect(0, top, w, px * 1.2);
      x.fillStyle = 'rgba(100,140,140,0.45)';
      for (let y = top; y < h; y += t) x.fillRect(0, y, w, 2);
      for (let i = 0; i < w; i += t) x.fillRect(i, top, 2, px * 1.2);
      x.fillStyle = '#7fb3b0'; x.fillRect(0, top - 6, w, 8);
    } else {
      x.fillStyle = 'rgba(255,255,255,0.10)'; x.fillRect(0, 0, w, h * 0.5);
    }
    x.fillStyle = '#f7f3ea'; x.fillRect(0, h - px * 0.12, w, px * 0.12);
    x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(0, h - px * 0.12, w, 2);
  }
  return c;
}

const faceMats = {};
function faceMat(face) { return (faceMats[face] ||= new THREE.MeshStandardMaterial({ map: tex(wallFaceCanvas(face)), roughness: 0.9 })); }
const capMat = () => (faceMats._cap ||= new THREE.MeshStandardMaterial({ color: C.walls.cap, roughness: 0.8 }));
const endMat = () => (faceMats._end ||= new THREE.MeshStandardMaterial({ color: '#e8ddd0', roughness: 0.9 }));

// A box from (x0,y0) to (x1,y1) along the wall (x) and height (y), wall thickness centred on z=0. UVs are in
// wall metres so the face texture lines up across pieces.
function wallBox(x0, x1, y0, y1, face) {
  const t = C.walls.thickness, H = C.walls.height;
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, t);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, 0);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), p.getY(i) / H);
  const m = [endMat(), endMat(), capMat(), capMat(), faceMat(face), faceMat('out')];
  const o = new THREE.Mesh(g, m);
  o.castShadow = true;
  return o;
}

function wallPiece(kind, full, face) {
  const t = C.walls.thickness, H = full ? C.walls.height : C.walls.stub, e = t / 2;
  const g = new THREE.Group();
  if (kind === 'wall') g.add(wallBox(-e, 1 + e, 0, H, face));
  else {
    const item = CATALOG[kind === 'door' ? 'door_basic' : 'window_basic'];
    const op = item.opening, a = 0.5 - op.width / 2, b = 0.5 + op.width / 2;
    g.add(wallBox(-e, a, 0, H, face), wallBox(b, 1 + e, 0, H, face));
    if (op.sill > 0) g.add(wallBox(a, b, 0, Math.min(H, op.sill), face));
    if (full && op.sill + op.height < H) g.add(wallBox(a, b, op.sill + op.height, H, face));
    if (full) {
      const o = buildFurniture(item, { animate: false });
      const bb = new THREE.Box3().setFromObject(o);
      o.position.set(0.5 - (bb.min.x + bb.max.x) / 2, 0, -(bb.min.z + bb.max.z) / 2);
      g.add(o);
    } else if (kind === 'door') {
      const sill = new THREE.Mesh(new THREE.BoxGeometry(op.width, 0.03, t), capMat()); sill.position.set(0.5, 0.015, 0); g.add(sill);
    }
  }
  return g;
}

function renderWall(kind, full, face, axis) {
  const g = wallPiece(kind, full, face);
  if (axis === 'b') { g.rotation.y = Math.PI / 2; g.position.z = 1; return shoot(g, 0, 0.5); }
  return shoot(g, 0.5, 0);
}

// ---------- props ----------
function prop(name, r) {
  const g = new THREE.Group();
  const M = (c, rough = 0.8) => new THREE.MeshStandardMaterial({ color: c, roughness: rough });
  const add = (geo, m, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; g.add(o); return o; };
  let fp = [1, 1];
  if (name === 'tree') {
    add(new THREE.CylinderGeometry(0.09, 0.14, 1.4, 12), M('#7a5434'), 0.5, 0.7, 0.5);
    const leaf = M('#4f8f3a', 0.9), leaf2 = M('#67a845', 0.9);
    add(new THREE.IcosahedronGeometry(0.75, 2), leaf, 0.5, 1.9, 0.5);
    add(new THREE.IcosahedronGeometry(0.55, 2), leaf2, 0.2, 2.25, 0.65);
    add(new THREE.IcosahedronGeometry(0.5, 2), leaf2, 0.8, 2.35, 0.35);
    add(new THREE.IcosahedronGeometry(0.45, 2), leaf, 0.5, 2.7, 0.5);
  } else if (name === 'bush') {
    const a = M('#4b8a3c', 0.9), b = M('#5f9f48', 0.9);
    add(new THREE.IcosahedronGeometry(0.36, 2), a, 0.5, 0.3, 0.5, 1, 0.85, 1);
    add(new THREE.IcosahedronGeometry(0.26, 2), b, 0.25, 0.28, 0.62);
    add(new THREE.IcosahedronGeometry(0.24, 2), b, 0.75, 0.3, 0.38);
    for (let i = 0; i < 5; i++) add(new THREE.SphereGeometry(0.035, 8, 6), M('#f28fa6', 0.6), 0.3 + (i * 0.13) % 0.45, 0.45 + (i % 2) * 0.12, 0.7 - (i * 0.07) % 0.3);
  } else if (name === 'mailbox') {
    add(new THREE.BoxGeometry(0.08, 1.0, 0.08), M('#6b4a32'), 0.5, 0.5, 0.5);
    add(new THREE.CapsuleGeometry(0.13, 0.3, 6, 16), M('#2f6f73', 0.5), 0.5, 1.08, 0.5).rotation.x = Math.PI / 2;
    add(new THREE.BoxGeometry(0.03, 0.18, 0.06), M('#e0533d', 0.5), 0.66, 1.2, 0.42);
  } else if (name === 'car') {
    fp = [4, 2];
    const body = M('#f2b134', 0.35), glass = M('#2c3e50', 0.15), tyre = M('#1f1f22', 0.8), trim = M('#e9e4da', 0.4);
    const bodyG = new THREE.CapsuleGeometry(0.55, 2.6, 8, 24);
    const bo = add(bodyG, body, 2, 0.62, 1, 1, 0.62, 1.35); bo.rotation.z = Math.PI / 2;
    add(new THREE.SphereGeometry(0.9, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), glass, 2.1, 0.88, 1, 1.25, 0.62, 0.78);
    add(new THREE.BoxGeometry(0.6, 0.08, 0.25), trim, 2.1, 1.48, 1);
    for (const [x, z] of [[1.1, 0.35], [2.9, 0.35], [1.1, 1.65], [2.9, 1.65]]) add(new THREE.CylinderGeometry(0.3, 0.3, 0.22, 18), tyre, x, 0.3, z).rotation.x = Math.PI / 2;
    add(new THREE.SphereGeometry(0.09, 10, 8), M('#fff6c8', 0.2), 3.75, 0.7, 0.55); add(new THREE.SphereGeometry(0.09, 10, 8), M('#fff6c8', 0.2), 3.75, 0.7, 1.45);
  }
  const [w, d] = fp;
  const outer = new THREE.Group();
  g.rotation.y = (r * Math.PI) / 2;
  g.position.set([0, 0, w, d][r], 0, [0, w, d, 0][r]);
  outer.add(g);
  const W = r % 2 ? d : w, D = r % 2 ? w : d;
  return shoot(outer, W / 2, D / 2, { catcher: [-0.2, -0.2, W + 0.4, D + 0.4] });
}

// ---------- people ----------
function renderPerson(spec, poseName, r) {
  const P = makePerson(spec);
  pose(P, poseName);
  P.root.rotation.y = (r * Math.PI) / 2;
  return shoot(P.root, 0, 0);
}

// ---------- 2D UI sprites ----------
function ui(name) {
  const tw = C.tileW, th = tw / 2;
  const c = document.createElement('canvas'), x = c.getContext('2d');
  const diamond = (pad) => { x.beginPath(); x.moveTo(tw / 2 + pad, pad); x.lineTo(tw + pad, th / 2 + pad); x.lineTo(tw / 2 + pad, th + pad); x.lineTo(pad, th / 2 + pad); x.closePath(); };
  if (name.startsWith('cursor')) {
    const col = { cursor: [255, 214, 90], cursor_ok: [96, 220, 150], cursor_bad: [255, 96, 86], cursor_grid: [255, 255, 255] }[name];
    c.width = tw + 8; c.height = th + 8;
    diamond(4);
    x.fillStyle = `rgba(${col},${name === 'cursor_grid' ? 0 : 0.28})`; x.fill();
    x.lineWidth = name === 'cursor_grid' ? 1.2 : 3; x.strokeStyle = `rgba(${col},${name === 'cursor_grid' ? 0.35 : 0.95})`; x.stroke();
    return { png: c.toDataURL(), w: c.width, h: c.height, ax: tw / 2 + 4, ay: th / 2 + 4 };
  }
  if (name === 'ring') {
    c.width = 76; c.height = 40;
    x.lineWidth = 4; x.strokeStyle = 'rgba(64,224,208,0.95)'; x.beginPath(); x.ellipse(38, 20, 32, 15, 0, 0, 7); x.stroke();
    x.lineWidth = 2; x.strokeStyle = 'rgba(255,255,255,0.8)'; x.beginPath(); x.ellipse(38, 20, 26, 11, 0, 0, 7); x.stroke();
    return { png: c.toDataURL(), w: 76, h: 40, ax: 38, ay: 20 };
  }
  if (name === 'blob') {
    c.width = 60; c.height = 30;
    const g = x.createRadialGradient(30, 15, 2, 30, 15, 28); g.addColorStop(0, 'rgba(20,15,10,0.38)'); g.addColorStop(1, 'rgba(20,15,10,0)');
    x.fillStyle = g; x.save(); x.scale(1, 0.5); x.beginPath(); x.arc(30, 30, 28, 0, 7); x.restore(); x.fill();
    return { png: c.toDataURL(), w: 60, h: 30, ax: 30, ay: 15 };
  }
  if (name === 'privacy') {
    c.width = 84; c.height = 120;
    let s = 5; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 60; i++) {
      const px = 14 + r() * 56, py = 14 + r() * 92, rad = 10 + r() * 12;
      const g = x.createRadialGradient(px, py, 1, px, py, rad);
      const tint = ['232,244,250', '214,236,246', '245,240,252'][i % 3];
      g.addColorStop(0, `rgba(${tint},0.85)`); g.addColorStop(1, `rgba(${tint},0)`);
      x.fillStyle = g; x.beginPath(); x.arc(px, py, rad, 0, 7); x.fill();
    }
    return { png: c.toDataURL(), w: 84, h: 120, ax: 42, ay: 112 };
  }
  if (name === 'bubble' || name === 'heart' || name === 'spark') {
    c.width = 40; c.height = 36;
    if (name === 'bubble') {
      x.fillStyle = '#ffffff'; x.strokeStyle = 'rgba(40,50,60,0.6)'; x.lineWidth = 2;
      x.beginPath(); x.roundRect(3, 3, 34, 22, 9); x.fill(); x.stroke();
      x.beginPath(); x.moveTo(12, 24); x.lineTo(10, 33); x.lineTo(19, 24); x.fill();
      x.fillStyle = '#3d5a80'; for (let i = 0; i < 3; i++) { x.beginPath(); x.arc(12 + i * 8, 14, 2.6, 0, 7); x.fill(); }
    } else if (name === 'heart') {
      x.fillStyle = '#ef5d7a'; x.beginPath(); x.moveTo(20, 32); x.bezierCurveTo(-6, 14, 8, -4, 20, 10); x.bezierCurveTo(32, -4, 46, 14, 20, 32); x.fill();
      x.fillStyle = 'rgba(255,255,255,0.6)'; x.beginPath(); x.arc(13, 11, 3, 0, 7); x.fill();
    } else {
      x.fillStyle = '#ffd23f'; x.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, rr = i % 2 ? 6 : 16; x.lineTo(20 + Math.cos(a) * rr, 18 + Math.sin(a) * rr); } x.fill();
    }
    return { png: c.toDataURL(), w: 40, h: 36, ax: 20, ay: 36 };
  }
  if (name === 'panel') {
    c.width = 48; c.height = 48;
    x.fillStyle = '#ffffff'; x.beginPath(); x.roundRect(0, 0, 48, 48, 16); x.fill();
    return { png: c.toDataURL(), w: 48, h: 48, ax: 0, ay: 0 };
  }
  if (name === 'pointer') {
    c.width = 28; c.height = 28;
    x.fillStyle = 'rgba(255,255,255,0.95)'; x.strokeStyle = 'rgba(30,40,50,0.8)'; x.lineWidth = 2;
    x.beginPath(); x.arc(14, 14, 7, 0, 7); x.fill(); x.stroke();
    x.fillStyle = '#ffb703'; x.beginPath(); x.arc(14, 14, 3.5, 0, 7); x.fill();
    return { png: c.toDataURL(), w: 28, h: 28, ax: 14, ay: 14 };
  }
  return null;
}

window.API = {
  setup,
  item: (id, state) => renderItem(id, state),
  floor: (kind, r) => floorTile(kind, r),
  wall: (kind, full, face, axis) => renderWall(kind, full, face, axis),
  prop: (name, r) => prop(name, r),
  person: (spec, p, r) => renderPerson(spec, p, r),
  ui,
};
window.READY = true;
