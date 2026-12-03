// Build preview harness: a minimal stand-in for the live view (orbit camera, sun, sky, street) to develop and
// screenshot the lot view and build mode against. Not shipped with the game. URL params:
//   ?lot=0..3 (3 = an empty lot) &walls=up|cutaway|down &level=0|1 &build=1 &az=deg &el=deg &dist=m &device=phone
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { makeComposer, LOOK } from '../vendor/3d_engine/look.js';
import { starterHomes, emptyLots, itemOf, footprintRect, LOT } from '../src/lot/index.js';
import { createMaterials } from '../src/render/materials.js';
import { createLotView } from '../src/render/lot_view.js';
import { openBuildMode } from '../src/ui/build.js';

const q = new URLSearchParams(location.search);
const device = q.get('device') || (matchMedia('(max-width: 820px)').matches ? 'phone' : 'desktop');
const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, device === 'phone' ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, 1, 0.3, 600);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.47;
controls.minDistance = 6; controls.maxDistance = 90;

// sky: a gradient dome, light haze
const skyGeo = new THREE.SphereGeometry(400, 32, 16);
const sky = new THREE.Mesh(skyGeo, new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false,
  uniforms: { top: { value: new THREE.Color('#5d93c9') }, mid: { value: new THREE.Color('#a9cbe6') }, bot: { value: new THREE.Color('#e9eef0') } },
  vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform vec3 top, mid, bot; varying vec3 vP; void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(mid, top, pow(h, 0.6)) : bot; c = mix(bot, c, smoothstep(-0.02, 0.12, h)); gl_FragColor = vec4(c, 1.0); }',
}));
scene.add(sky);
scene.fog = new THREE.Fog('#dde8ef', 90, 260);

// image-based light from the sky dome itself (soft, blue from above, warm from the ground)
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
const envSky = sky.clone();
envSky.material = sky.material.clone();
envSky.material.uniforms.top.value = new THREE.Color('#8db0d4');
envSky.material.uniforms.mid.value = new THREE.Color('#c9d8e4');
envSky.material.uniforms.bot.value = new THREE.Color('#9a9580');
envScene.add(envSky);
scene.environment = pmrem.fromScene(envScene, 0.02).texture;
void RoomEnvironment;

const hemi = new THREE.HemisphereLight('#dfeaf5', '#7a7458', 0.5);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffeed6', 2.6);
sun.castShadow = true;
const sh = device === 'phone' ? 1024 : 4096;
sun.shadow.mapSize.set(sh, sh);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
sun.shadow.radius = 3;
scene.add(sun, sun.target);

const mats = createMaterials({ device, texBase: '/assets/tex/', ...(q.get('photo') === '0' ? { photo: false } : {}) });

// surroundings: lawn beyond the lot, the street and its sidewalk on the south side
const site = new THREE.Group();
scene.add(site);
function buildSurroundings(lot) {
  site.clear();
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshStandardMaterial({ color: '#5f7f45', roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(lot.w / 2, -0.02, lot.d / 2); ground.receiveShadow = true;
  const walk = new THREE.Mesh(new THREE.BoxGeometry(300, 0.12, 1.8), mats.floor('concrete'));
  walk.position.set(lot.w / 2, 0.0, lot.d + 0.9); walk.receiveShadow = true;
  const curb = new THREE.Mesh(new THREE.BoxGeometry(300, 0.16, 0.2), new THREE.MeshStandardMaterial({ color: '#c9c6bf', roughness: 0.9 }));
  curb.position.set(lot.w / 2, 0.0, lot.d + 1.9);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(300, 8), new THREE.MeshStandardMaterial({ color: '#4a4d52', roughness: 0.95 }));
  road.rotation.x = -Math.PI / 2; road.position.set(lot.w / 2, -0.01, lot.d + 6); road.receiveShadow = true;
  const line = new THREE.Mesh(new THREE.PlaneGeometry(300, 0.14), new THREE.MeshStandardMaterial({ color: '#e8d48a', roughness: 0.8 }));
  line.rotation.x = -Math.PI / 2; line.position.set(lot.w / 2, 0.0, lot.d + 6);
  for (const m of [ground, walk, curb, road, line]) { m.receiveShadow = true; site.add(m); }
}

// stand-in furniture: soft boxes in category colours (the furniture agent supplies the real meshes)
const COLORS = { seating: '#7d8fa3', surfaces: '#b98d62', beds: '#e9e4da', appliances: '#e6e6e3', plumbing: '#f4f4f2', electronics: '#2d3035', decor: '#6f9a63', lighting: '#f1d9a6', hobbies: '#a56c55', kids: '#e3a35b' };
const furn = new THREE.Group();
scene.add(furn);
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const furnMats = new Map();
function buildFurniture(objects) {
  furn.clear();
  for (const o of objects) {
    const it = itemOf(o.item);
    if (!it) continue;
    const R = footprintRect(it, o);
    const tags = new Set(it.tags || []);
    if (tags.has('ceiling')) continue;
    const h = tags.has('rug') ? 0.02 : it.wallMounted ? 0.5 : Math.min(it.height || 0.8, 2.0);
    const c = tags.has('rug') ? '#c7b9a3' : COLORS[it.category] || '#999';
    if (!furnMats.has(c)) furnMats.set(c, new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 }));
    const m = new THREE.Mesh(boxGeo, furnMats.get(c));
    const inset = tags.has('rug') ? 0.05 : 0.08;
    let w = R.x1 - R.x0 - inset * 2, d = R.z1 - R.z0 - inset * 2;
    const y0 = (o.level || 0) * LOT.levelHeight + (it.onSurface ? 0.78 : it.wallMounted ? 1.3 : 0.016);
    let cx = (R.x0 + R.x1) / 2, cz = (R.z0 + R.z1) / 2;
    if (it.wallMounted) {
      // thin against the back wall
      const back = [[0, -1], [-1, 0], [0, 1], [1, 0]][o.rot % 4];
      if (back[0]) { cx += back[0] * (0.5 - 0.1); w = 0.06; } else { cz += back[1] * (0.5 - 0.1); d = 0.06; }
    }
    if (it.onSurface) { w *= 0.5; d *= 0.5; }
    m.scale.set(Math.max(0.05, w), h, Math.max(0.05, d));
    m.position.set(cx, y0 + h / 2, cz);
    m.castShadow = m.receiveShadow = true;
    m.userData.level = o.level || 0;
    furn.add(m);
  }
}

const lots = [...starterHomes(), emptyLots()[1]];
let lotIndex = Math.min(+(q.get('lot') || 0), lots.length - 1);
let lot = lots[lotIndex];
let objects = lot.objects || [];
let view = null;
let funds = 50000;

function setSun(lotRef) {
  const az = THREE.MathUtils.degToRad(+(q.get('sunAz') || 35)), el = THREE.MathUtils.degToRad(+(q.get('sunEl') || 48));
  const c = new THREE.Vector3(lotRef.w / 2, 0, lotRef.d / 2);
  sun.position.set(c.x + Math.sin(az) * Math.cos(el) * 60, Math.sin(el) * 60, c.z + Math.cos(az) * Math.cos(el) * 60);
  sun.target.position.copy(c);
  const s = Math.max(lotRef.w, lotRef.d) * 0.75;
  Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 160 });
  sun.shadow.camera.updateProjectionMatrix();
}

function loadLot(i) {
  lotIndex = i;
  lot = lots[i];
  objects = lot.objects || [];
  if (view) { view.dispose(); }
  view = createLotView(lot, { materials: mats, device });
  scene.add(view.group);
  view.setWalls(q.get('walls') || 'cutaway');
  view.setLevel(+(q.get('level') || (lot.levels.length - 1)));
  buildSurroundings(lot);
  buildFurniture(objects);
  applyLevelToFurniture();
  setSun(lot);
  const az = THREE.MathUtils.degToRad(+(q.get('az') || 28)), el = THREE.MathUtils.degToRad(+(q.get('el') || 40)), dist = +(q.get('dist') || (device === 'phone' ? 46 : 34));
  controls.target.set(lot.w / 2, 1, lot.d / 2 + 0.5);
  camera.position.set(controls.target.x + Math.sin(az) * Math.cos(el) * dist, Math.sin(el) * dist, controls.target.z + Math.cos(az) * Math.cos(el) * dist);
  controls.update();
  renderBar();
}
function applyLevelToFurniture() { for (const m of furn.children) m.visible = m.userData.level <= view.level; }

// top bar
const bar = document.getElementById('bar');
function btn(label, on, fn) { const b = document.createElement('button'); b.textContent = label; if (on) b.className = 'on'; b.onclick = fn; bar.appendChild(b); }
let build = null;
function renderBar() {
  bar.innerHTML = '';
  ['Maple', 'Linden', 'Juniper', 'Empty'].forEach((n, i) => btn(n, i === lotIndex, () => { if (build) { build.close(); build = null; } loadLot(i); }));
  for (const m of ['up', 'cutaway', 'down']) btn(m === 'up' ? 'Walls up' : m === 'down' ? 'Walls down' : 'Cutaway', view.mode === m, () => { view.setWalls(m); renderBar(); });
  for (let l = 0; l < LOT.maxLevels; l++) btn(`Floor ${l + 1}`, view.level === l, () => { view.setLevel(l); applyLevelToFurniture(); renderBar(); });
  btn(build ? 'Close build' : 'Build', !!build, () => { toggleBuild(); });
  document.getElementById('funds').textContent = `$${funds.toLocaleString('en-US')}`;
}

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const viewApi = {
  scene, camera, renderer, controls,
  get lotView() { return view; },
  pickGround(clientX, clientY, level = view?.level || 0) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const y = level * LOT.levelHeight;
    const t = (y - raycaster.ray.origin.y) / raycaster.ray.direction.y;
    if (!(t > 0)) return null;
    const p = raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, t);
    return { x: p.x, z: p.z };
  },
  raycaster(clientX, clientY) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    return raycaster;
  },
  setLevel(n) { view.setLevel(n); applyLevelToFurniture(); renderBar(); },
};
function toggleBuild() {
  if (build) { build.close(); build = null; renderBar(); return; }
  const world = { objects: Object.fromEntries(objects.map((o) => [o.id, o])) };
  build = openBuildMode({
    world, lot, view: viewApi, lotView: view, host: document.getElementById('build-host'),
    funds: () => funds,
    spend: (n) => { if (n > funds) return false; funds -= n; renderBar(); return true; },
    onLotChanged: (l) => { lot = l; lots[lotIndex] = { ...l, objects }; renderBar(); },
  });
  renderBar();
}

let composer = null;
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  if (device !== 'phone' && q.get('post') !== '0') {
    const pr = renderer.getPixelRatio();
    composer = makeComposer(renderer, scene, camera, w * pr, h * pr, { ao: q.get('ao') !== '0' }, { ...LOOK, bloom: { strength: 0.06, radius: 0.4, threshold: 0.97 }, ao: { ...LOOK.ao, radius: 0.9, scale: 2.2 }, grade: { ...LOOK.grade, sat: 1.0, vig: 0.22 } });
  }
}
addEventListener('resize', resize);
loadLot(lotIndex);
resize();
if (q.get('build') === '1') toggleBuild();

let frames = 0;
const clock = new THREE.Clock();
function loop() {
  controls.update();
  view.update(camera, Math.min(clock.getDelta(), 0.1));
  if (composer) composer.render(); else renderer.render(scene, camera);
  frames++;
  requestAnimationFrame(loop);
}
loop();

window.__preview = {
  get frames() { return frames; },
  get lot() { return lot; },
  view: () => view, viewApi, renderer, scene, camera, controls,
  orbit(azDeg, elDeg, dist) {
    const az = THREE.MathUtils.degToRad(azDeg), el = THREE.MathUtils.degToRad(elDeg);
    camera.position.set(controls.target.x + Math.sin(az) * Math.cos(el) * dist, controls.target.y + Math.sin(el) * dist, controls.target.z + Math.cos(az) * Math.cos(el) * dist);
    controls.update();
  },
  info() { return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geos: renderer.info.memory.geometries, tex: renderer.info.memory.textures }; },
  build: () => build,
  toggleBuild,
  loadLot,
};
