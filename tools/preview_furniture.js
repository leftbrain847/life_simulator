// Furniture showroom: every catalog item in a grid under good light, for screenshots and tuning.
//   tools/preview_furniture.html?cat=seating            one category (default: all buyable)
//   &item=sofa_3                                          a single item, close up
//   &state=on,dirty,broken,fire,water,unmade              visible states
//   &night=1  &device=phone  &labels=0  &color=1  &angle=30
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CATALOG_LIST, CATEGORIES, itemById } from '../src/content/catalog.js';
import { buildFurniture, furnitureState, animateFurniture, triangleCount, setFurnitureEnvIntensity, FURNITURE } from '../src/render/furniture.js';

const P = new URLSearchParams(location.search);
const device = P.get('device') || (innerWidth < 700 ? 'phone' : 'desktop');
const night = P.get('night') === '1';
const states = (P.get('state') || '').split(',').filter(Boolean);
const showLabels = P.get('labels') !== '0';
const colorIdx = P.get('color') != null ? +P.get('color') : 0;
let cat = P.get('cat') || (P.get('item') ? null : 'seating');

const host = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = night ? 0.9 : 0.85;
renderer.outputColorSpace = THREE.SRGBColorSpace;
host.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(night ? '#1a1d24' : '#e9e5de');
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
setFurnitureEnvIntensity(night ? 0.08 : 0.35); // per material: three 0.160 has no scene.environmentIntensity

const camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.05, 200);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

const hemi = new THREE.HemisphereLight('#fff8ef', '#b9ad9c', night ? 0.05 : 0.45);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff3e0', night ? 0.05 : 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);

const floorTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#cfc6b8'; x.fillRect(0, 0, 256, 256); x.strokeStyle = 'rgba(0,0,0,0.08)'; x.lineWidth = 2; x.strokeRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
})();
const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.85 });
const wallMat = new THREE.MeshStandardMaterial({ color: '#efe9df', roughness: 0.9 });

const items = P.get('item') ? P.get('item').split(',').map(itemById).filter(Boolean)
  : CATALOG_LIST.filter((i) => (cat === 'all' ? i.category !== 'build' : i.category === cat));

// layout in rows
const placed = [];
const rowMax = P.get('item') ? 99 : Math.max(6, Math.ceil(Math.sqrt(items.reduce((s, i) => s + (i.footprint[0] + 1) * (i.footprint[1] + 1.4), 0)) * 1.4));
let x = 0, z = 0, rowD = 0, maxX = 0;
for (const it of items) {
  const [w, d] = it.footprint;
  if (x + w > rowMax && x > 0) { x = 0; z += rowD + 1.6; rowD = 0; }
  placed.push({ it, x, z });
  x += w + 1; rowD = Math.max(rowD, d); maxX = Math.max(maxX, x - 1);
}
const totalD = z + rowD;

const floor = new THREE.Mesh(new THREE.PlaneGeometry(maxX + 8, totalD + 8), floorMat);
floor.rotation.x = -Math.PI / 2; floor.position.set(maxX / 2, 0, totalD / 2); floor.receiveShadow = true;
floorTex.repeat.set(maxX + 8, totalD + 8);
scene.add(floor);

const tags = [];
let tris = 0;
for (const { it, x, z } of placed) {
  const obj = buildFurniture(it, { device, color: colorIdx });
  const opening = !!it.opening;
  if (opening) {
    // a wall with a hole for doors and windows: the opening's centre on the wall line z + 0.5
    const { width, height, sill } = it.opening, wt = FURNITURE.openingWall, wx = x + it.footprint[0] / 2, wz = z + 0.5, W = it.footprint[0] + 0.8, H = 2.8;
    const add = (w, h, px, py) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, wt), wallMat); m.position.set(px, py, wz); m.castShadow = m.receiveShadow = true; scene.add(m); };
    add((W - width) / 2, H, wx - width / 2 - (W - width) / 4, H / 2);
    add((W - width) / 2, H, wx + width / 2 + (W - width) / 4, H / 2);
    add(width, H - sill - height, wx, sill + height + (H - sill - height) / 2);
    if (sill > 0) add(width, sill, wx, sill / 2);
    obj.position.set(wx, 0, wz);
  } else {
    obj.position.set(x, 0, z);
    if (it.wallMounted) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(it.footprint[0] + 0.6, 2.8, 0.15), wallMat);
      m.position.set(x + it.footprint[0] / 2, 1.4, z - 0.075 + 0.0); m.receiveShadow = true; scene.add(m);
    }
    if (it.onSurface) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(it.footprint[0] * 0.98, 0.75, 0.6), new THREE.MeshStandardMaterial({ color: '#cbb79a', roughness: 0.6 }));
      t.position.set(x + it.footprint[0] / 2, 0.375, z + 0.3); t.castShadow = t.receiveShadow = true; scene.add(t);
      obj.position.y = 0.75;
    }
  }
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = o.castShadow !== false && !o.material.transparent; o.receiveShadow = true; } });
  scene.add(obj);
  const st = {};
  for (const s of states) st[s] = true;
  if (night && it.light) st.on = true;
  if (Object.keys(st).length) furnitureState(obj, st, it);
  tris += triangleCount(obj);
  if (showLabels) {
    const el = document.createElement('div'); el.className = 'tag'; el.textContent = `${it.name} · $${it.price}`;
    document.body.appendChild(el);
    tags.push({ el, p: new THREE.Vector3(x + it.footprint[0] / 2, 0, z + it.footprint[1] + 0.25) });
  }
}

// frame the camera on the objects' bounds
scene.updateMatrixWorld(true);
const bb = new THREE.Box3();
scene.traverse((o) => { if (o.isMesh && o !== floor) bb.expandByObject(o); });
const sphere = bb.getBoundingSphere(new THREE.Sphere());
const cx = sphere.center.x, cz = sphere.center.z, span = Math.max(maxX, totalD, 1.5);
const ang = (+(P.get('angle') || 30)) * Math.PI / 180, yaw = (+(P.get('yaw') || 18)) * Math.PI / 180;
const fit = sphere.radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2) * Math.min(1, camera.aspect)) * (+(P.get('zoom') || 1)) * 0.72;
camera.position.set(cx + Math.sin(yaw) * Math.cos(ang) * fit, sphere.center.y + Math.sin(ang) * fit, cz + Math.cos(yaw) * Math.cos(ang) * fit);
controls.target.copy(sphere.center);
sun.position.set(cx - 6, 12, cz + 8); sun.target.position.set(cx, 0, cz);
const sc = sun.shadow.camera; sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span; sc.near = 1; sc.far = 40; sc.updateProjectionMatrix();

// bar: category buttons
const bar = document.getElementById('bar');
for (const c of [...CATEGORIES, { id: 'all', label: 'All' }]) {
  const b = document.createElement('button'); b.textContent = c.label; if (c.id === cat) b.className = 'on';
  b.onclick = () => { P.set('cat', c.id); P.delete('item'); location.search = P.toString(); };
  bar.appendChild(b);
}
for (const [label, key, val] of [['Night', 'night', '1'], ['Dirty', 'state', 'dirty'], ['Broken', 'state', 'broken'], ['Fire', 'state', 'fire'], ['On', 'state', 'on'], ['Water', 'state', 'water'], ['Unmade', 'state', 'unmade']]) {
  const b = document.createElement('button'); b.textContent = label;
  const on = key === 'night' ? night : states.includes(val); if (on) b.className = 'on';
  b.onclick = () => {
    if (key === 'night') { if (night) P.delete('night'); else P.set('night', '1'); }
    else { const s = new Set(states); if (s.has(val)) s.delete(val); else s.add(val); if (s.size) P.set('state', [...s].join(',')); else P.delete('state'); }
    location.search = P.toString();
  };
  bar.appendChild(b);
}
document.getElementById('stats').textContent = `${items.length} items · ${device} · ${Math.round(tris).toLocaleString()} tris · avg ${Math.round(tris / Math.max(1, items.length))}`;

const v = new THREE.Vector3();
const clock = new THREE.Clock();
function frame() {
  controls.update();
  animateFurniture(clock.getElapsedTime(), camera);
  renderer.render(scene, camera);
  for (const t of tags) {
    v.copy(t.p).project(camera);
    const vis = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
    t.el.style.display = vis ? '' : 'none';
    if (vis) { t.el.style.left = `${(v.x + 1) / 2 * innerWidth}px`; t.el.style.top = `${(1 - v.y) / 2 * innerHeight}px`; }
  }
  requestAnimationFrame(frame);
}
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
frame();
window.__ready = true;
