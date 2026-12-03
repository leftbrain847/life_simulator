// Buy-mode harness: a small furnished room, a camera, and openBuyMode() over it (stands in for the game's view).
//   tools/preview_buy.html?device=phone&item=sofa_3&select=o3
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { itemById, placeTransform, objectElevation } from '../src/content/catalog.js';
import { buildFurniture, furnitureState, animateFurniture, forgetFurniture, setFurnitureEnvIntensity, installKits } from '../src/render/furniture.js';
import { openBuyMode } from '../src/ui/buy.js';

const P = new URLSearchParams(location.search);
const host = document.getElementById('app');
const device = P.get('device') || (innerWidth < 820 ? 'phone' : 'desktop');
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.9;
host.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#c9d3d6');
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(renderer), 0.04).texture;
installKits();
const sun = new THREE.DirectionalLight('#fff1dd', 2.4); sun.position.set(-4, 10, 6); sun.target.position.set(6, 0, 4);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10 }); sun.shadow.bias = -0.0004;
scene.add(sun, sun.target, new THREE.HemisphereLight('#fffaf0', '#a89a88', 0.5));

const lot = { id: 'lot1', w: 12, d: 9, levels: [{ walls: [{ id: 'w1', x0: 0, z0: 0, x1: 12, z1: 0 }, { id: 'w2', x0: 0, z0: 0, x1: 0, z1: 9 }, { id: 'w3', x0: 6, z0: 0, x1: 6, z1: 4 }] }] };
// floor and walls
const ftex = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#b98d62'; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 8; i++) { x.fillStyle = `rgba(0,0,0,${0.03 + (i % 3) * 0.02})`; x.fillRect(0, i * 32, 256, 31); x.fillStyle = 'rgba(0,0,0,0.12)'; x.fillRect(0, i * 32 + 31, 256, 1); x.fillRect(((i * 97) % 256), i * 32, 1, 32); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 2.25); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const floor = new THREE.Mesh(new THREE.PlaneGeometry(lot.w, lot.d), new THREE.MeshStandardMaterial({ map: ftex, roughness: 0.6 }));
floor.rotation.x = -Math.PI / 2; floor.position.set(lot.w / 2, 0, lot.d / 2); floor.receiveShadow = true; scene.add(floor);
const grass = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: '#7d9a5c', roughness: 1 }));
grass.rotation.x = -Math.PI / 2; grass.position.set(6, -0.01, 4.5); grass.receiveShadow = true; scene.add(grass);
const grid = new THREE.GridHelper(12, 12, 0xffffff, 0xffffff); grid.material.opacity = 0.12; grid.material.transparent = true; grid.position.set(6, 0.003, 6); grid.scale.set(1, 1, 0.75); grid.position.z = 4.5; scene.add(grid);
const wallMat = new THREE.MeshStandardMaterial({ color: '#efe6da', roughness: 0.9 });
for (const w of lot.levels[0].walls) {
  const len = Math.hypot(w.x1 - w.x0, w.z1 - w.z0), m = new THREE.Mesh(new THREE.BoxGeometry(len + 0.15, 2.8, 0.15), wallMat);
  m.position.set((w.x0 + w.x1) / 2, 1.4, (w.z0 + w.z1) / 2); if (w.x0 === w.x1) m.rotation.y = Math.PI / 2; m.castShadow = m.receiveShadow = true; scene.add(m);
}
// environment light per material (three 0.160 has no scene.environmentIntensity): the room now, furniture as built
setFurnitureEnvIntensity(0.35, [scene]);

const world = { t: 0, nextId: 1, objects: {} };
const household = { funds: 20000 };
const start = [['counter_kitchen', 0, 0, 0], ['sink_kitchen', 1, 0, 0], ['stove_basic', 2, 0, 0], ['fridge_basic', 3, 0, 0], ['microwave', 0, 0, 0], ['table_dining_4', 2, 2, 0],
  ['chair_dining', 2, 1, 0], ['chair_dining', 3, 1, 0], ['chair_dining', 2, 3, 2], ['chair_dining', 3, 3, 2], ['sofa_3', 8, 4, 2], ['table_coffee', 8, 2, 0], ['tv_flat', 8, 0, 0], ['lamp_floor', 7, 4, 0], ['rug_rect', 7, 1, 0], ['plant_floor', 11, 0, 0], ['painting', 10, 0, 0]];
for (const [item, x, z, rot] of start) { const id = `o${world.nextId++}`; world.objects[id] = { id, item, lot: 'lot1', x, z, level: 0, rot, color: 0, state: {} }; }

// draw objects: one mesh per instance, rebuilt when the instance changes
const meshes = new Map();
function sync(objects) {
  const keep = new Set();
  for (const o of Object.values(objects)) {
    keep.add(o.id);
    const sig = `${o.item}|${o.x}|${o.z}|${o.rot}|${o.color}`;
    let m = meshes.get(o.id);
    if (m && m.userData.sig === sig) continue;
    if (m) scene.remove(m);
    const it = itemById(o.item);
    m = buildFurniture(it, { color: o.color, device });
    const t = placeTransform(it, o.x, o.z, o.rot);
    m.position.set(t.px, objectElevation(it, o, objects), t.pz); m.rotation.y = t.ry;
    m.userData.sig = sig; m.userData.objectId = o.id;
    m.traverse((c) => { c.userData.objectId = o.id; });
    if (it.light && P.get('night')) furnitureState(m, { on: true }, it);
    scene.add(m); meshes.set(o.id, m);
  }
  for (const [id, m] of meshes) if (!keep.has(id)) { scene.remove(m); forgetFurniture(m); meshes.delete(id); }
}
sync(world.objects);

const camera = new THREE.PerspectiveCamera(device === 'phone' ? 50 : 40, innerWidth / innerHeight, 0.1, 100);
camera.position.set(device === 'phone' ? 13 : 14, device === 'phone' ? 13 : 10, device === 'phone' ? 16 : 14);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(device === 'phone' ? 5.5 : 5, 0, device === 'phone' ? 5.5 : 4.5); controls.enableDamping = true; controls.maxPolarAngle = 1.35;

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
const toNdc = (cx, cy) => { const r = renderer.domElement.getBoundingClientRect(); ndc.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); };
const view = {
  scene, camera, renderer,
  pickGround(cx, cy) { toNdc(cx, cy); return ray.ray.intersectPlane(plane, hit) ? { x: hit.x, z: hit.z } : null; },
  pickObject(cx, cy) { toNdc(cx, cy); const hits = ray.intersectObjects([...meshes.values()], true).filter((h) => h.object.visible && !h.object.material.transparent); return hits[0]?.object.userData.objectId ?? null; },
};

const buy = openBuyMode({
  world, lot, objects: world.objects, view, host, device,
  funds: () => household.funds, spend: (n) => { household.funds -= n; }, refund: (n) => { household.funds += n; },
  onObjectsChanged: sync,
  onClose: () => { window.__closed = true; },
});
window.__buy = buy; window.__world = world; window.__household = household; window.__view = view;
if (P.get('cat')) buy.state.cat = P.get('cat');
if (P.get('item')) buy.select(P.get('item'));
if (P.get('select')) buy.selectObject(P.get('select'));

const clock = new THREE.Clock();
(function frame() { controls.update(); animateFurniture(clock.getElapsedTime(), camera); renderer.render(scene, camera); requestAnimationFrame(frame); })();
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
window.__ready = true;
