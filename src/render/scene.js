// The world round the active lot: sky dome, sun and sky light by time of day, the ground, the street (road,
// sidewalks, curbs, street lamps, parked cars, trees) and the neighbours' houses as cheap meshes (3d_engine buildings).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildBuilding } from '../../vendor/3d_engine/buildings.js';
import { LIVE } from '../app/config.js';
import { skyAt, lightDir, hourOf } from '../app/daylight.js';
import { streetInActive, lotInActive } from '../app/hood.js';

// ------------------------------------------------------------------------------------------------ textures (canvas)
function rngOf(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function canvasTex(size, draw, repeat = 1) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); draw(g, size);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const grassTex = () => canvasTex(256, (g, s) => {
  const r = rngOf(7); g.fillStyle = '#8fcc66'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 2600; i++) { const x = r() * s, y = r() * s, l = 2 + r() * 5; const k = r(); g.strokeStyle = k < 0.5 ? 'rgba(70,130,50,0.35)' : k < 0.85 ? 'rgba(150,205,110,0.35)' : 'rgba(210,225,120,0.3)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 2, y - l); g.stroke(); }
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(60,110,40,${0.05 + r() * 0.07})`; g.beginPath(); g.arc(r() * s, r() * s, 10 + r() * 30, 0, Math.PI * 2); g.fill(); }
});
const asphaltTex = () => canvasTex(256, (g, s) => {
  const r = rngOf(3); g.fillStyle = '#5d6066'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 9000; i++) { const v = 70 + r() * 60; g.fillStyle = `rgba(${v},${v},${v + 4},0.35)`; g.fillRect(r() * s, r() * s, 1.2, 1.2); }
});
const pavementTex = () => canvasTex(256, (g, s) => {
  const r = rngOf(5); g.fillStyle = '#d9d4ca'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 5000; i++) { const v = 180 + r() * 60; g.fillStyle = `rgba(${v},${v - 4},${v - 10},0.35)`; g.fillRect(r() * s, r() * s, 1.5, 1.5); }
  g.strokeStyle = 'rgba(120,112,100,0.55)'; g.lineWidth = 2; g.strokeRect(1, 1, s - 2, s - 2);
});

// ------------------------------------------------------------------------------------------------ sky
export function createSky(scene) {
  const uni = { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, ground: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunColor: { value: new THREE.Color() }, stars: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: uni, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*p; gl_Position.z = gl_Position.w; }',
    fragmentShader: `uniform vec3 top, horizon, ground, sunColor, sunDir; uniform float stars; varying vec3 vDir;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164)))*43758.5453); }
      void main(){ vec3 d = normalize(vDir); float y = d.y;
        vec3 c = y > 0.0 ? mix(horizon, top, pow(smoothstep(0.0, 0.65, y), 0.8)) : mix(horizon, ground, smoothstep(0.0, 0.25, -y));
        float s = max(dot(d, normalize(sunDir)), 0.0);
        c += sunColor * (pow(s, 600.0) * 2.5 + pow(s, 12.0) * 0.25 + pow(s, 3.0) * 0.08);
        vec3 q = floor(d * 280.0); float st = step(0.9975, h(q)) * smoothstep(0.05, 0.4, y) * stars; c += vec3(st);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), mat); mesh.frustumCulled = false; mesh.renderOrder = -10; mesh.name = 'sky';
  scene.add(mesh);
  return { mesh, set(sky, dir, night) { uni.top.value.set(sky.top); uni.horizon.value.set(sky.horizon); uni.ground.value.set(sky.fog).multiplyScalar(0.7); uni.sunColor.value.set(sky.sun).multiplyScalar(1 - night * 0.8); uni.sunDir.value.set(...dir); uni.stars.value = night; } };
}

// ------------------------------------------------------------------------------------------------ lights
export function createLighting(scene, { shadowSize = 2048, span = LIVE.render.shadowSpan } = {}) {
  const hemi = new THREE.HemisphereLight('#ffffff', '#806a50', 1); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffffff', 3); sun.castShadow = true;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  const sc = sun.shadow.camera; sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span; sc.near = 1; sc.far = LIVE.sun.distance * 2.2;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight('#bcd3ff', 0.25); scene.add(fill); // soft cool bounce from the opposite side
  return {
    sun, hemi,
    update(t, focus, sky) {
      const { dir } = lightDir(hourOf(t));
      sun.color.set(sky.sun); sun.intensity = sky.sunI;
      sun.position.set(focus.x + dir[0] * LIVE.sun.distance, dir[1] * LIVE.sun.distance, focus.z + dir[2] * LIVE.sun.distance);
      sun.target.position.set(focus.x, 0, focus.z); sun.target.updateMatrixWorld();
      // snap the shadow box to texels so shadows don't shimmer while the camera glides
      hemi.color.set(sky.hemiSky); hemi.groundColor.set(sky.hemiGround); hemi.intensity = sky.hemiI;
      fill.position.set(focus.x - dir[0] * 20, 12, focus.z - dir[2] * 20); fill.target.position.set(focus.x, 0, focus.z); fill.target.updateMatrixWorld();
      fill.intensity = 0.25 * (1 - sky.night * 0.6);
      return dir;
    },
  };
}

// ------------------------------------------------------------------------------------------------ surroundings
const matCache = new Map();
const std = (hex, o = {}) => { const k = hex + JSON.stringify(o); if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color: hex, roughness: 0.85, ...o })); return matCache.get(k); };
/**
 * Merge a static group's meshes that share a material (and shadow flags and vertex layout) into one mesh each, in the
 * group's own space: the neighbouring houses, hedges, paths and lamps become a handful of draws instead of a hundred.
 * Leaves instanced, skinned, multi-material, mirrored and hidden meshes, and any mesh keep(o) is true for. Materials
 * stay shared (window glow and lamp heads still change at night). Returns how many draws were saved.
 */
export function mergeStatic(root, keep = () => false) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), m = new THREE.Matrix4(), buckets = new Map();
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material) || !o.visible || keep(o)) return;
    if (o.matrixWorld.determinant() < 0 || Object.keys(o.geometry.morphAttributes || {}).length) return;
    const g = o.geometry, layout = Object.keys(g.attributes).sort().join(',') + (g.index ? '|i' : '|n');
    const k = `${o.material.uuid}|${o.castShadow}|${o.receiveShadow}|${layout}`;
    if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(o);
  });
  let saved = 0;
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    const parts = list.map((o) => o.geometry.clone().applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld)));
    const merged = mergeGeometries(parts, false); for (const p of parts) p.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, list[0].material); mesh.name = 'merged';
    mesh.castShadow = list[0].castShadow; mesh.receiveShadow = list[0].receiveShadow;
    for (const o of list) o.parent.remove(o);
    root.add(mesh); saved += list.length - 1;
  }
  return saved;
}

const hashStr = (s) => [...String(s)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 2166136261);

/** Wall bounding box of a lot's ground level (lot metres), or null for an empty lot. */
export function houseBox(lot) {
  const walls = lot.levels?.[0]?.walls || [];
  if (!walls.length) return null;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const w of walls) { minX = Math.min(minX, w.x0, w.x1); maxX = Math.max(maxX, w.x0, w.x1); minZ = Math.min(minZ, w.z0, w.z1); maxZ = Math.max(maxZ, w.z0, w.z1); }
  return { minX, maxX, minZ, maxZ, w: maxX - minX, d: maxZ - minZ };
}

const WALL_KIND = (m = '') => (m.startsWith('brick') ? 'brick' : m.startsWith('siding') ? 'clapboard' : 'stucco');
const SIDING = { siding_white: '#eeeae2', siding_blue: '#a9c0d2', siding_grey: '#b3b7ba', brick_red: '#a9553f' };

export function createSurroundings(scene, { device = 'desktop' } = {}) {
  const root = new THREE.Group(); root.name = 'surroundings'; scene.add(root);
  const tex = { grass: grassTex(), asphalt: asphaltTex(), pave: pavementTex() };
  const glass = new THREE.MeshStandardMaterial({ color: '#3d5566', roughness: 0.15, metalness: 0.1, emissive: '#ffc777', emissiveIntensity: 0 });
  const lampHead = new THREE.MeshStandardMaterial({ color: '#fff6dc', emissive: '#ffd27a', emissiveIntensity: 0 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), cloudShadowed(new THREE.MeshStandardMaterial({ map: tex.grass, color: '#eef5dc', roughness: 1 })));
  tex.grass.repeat.set(140, 140); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; ground.receiveShadow = true; root.add(ground);
  let street = null, disposables = [];
  const lampLights = [];

  const lawnMat = cloudShadowed(new THREE.MeshStandardMaterial({ map: tex.grass, color: '#d6e8b8', roughness: 1 }));
  function build({ world, plan, activeId }) {
    if (street) { root.remove(street); for (const d of disposables) d(); disposables = []; }
    lampLights.length = 0;
    street = new THREE.Group(); root.add(street);
    const S = LIVE.street, active = plan[activeId];
    const inActive = active ? streetInActive(active) : { x: 0, z: 0, rotY: 0 };
    const road = new THREE.Group(); road.position.set(inActive.x, 0, inActive.z); road.rotation.y = inActive.rotY; street.add(road);
    const L = S.length, half = S.road / 2;
    // the carriageway with dashed centre line
    const asphalt = tex.asphalt.clone(); asphalt.needsUpdate = true; asphalt.repeat.set(L / 6, S.road / 6);
    const r = new THREE.Mesh(new THREE.PlaneGeometry(L, S.road), new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.92 }));
    r.rotation.x = -Math.PI / 2; r.position.y = 0.01; r.receiveShadow = true; road.add(r);
    const dash = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.2, 0.14), std('#f3e6b8', { roughness: 0.6 }), Math.floor(L / 5));
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), one = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < dash.count; i++) dash.setMatrixAt(i, m4.compose(new THREE.Vector3(-L / 2 + i * 5 + 2.5, 0.02, 0), q, one));
    dash.receiveShadow = true; road.add(dash);
    for (const sgn of [-1, 1]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(L, S.curb, 0.22), std('#cfcac0')); curb.position.set(0, S.curb / 2, sgn * (half + 0.11)); curb.receiveShadow = curb.castShadow = true; road.add(curb);
      const pt = tex.pave.clone(); pt.needsUpdate = true; pt.repeat.set(L / S.sidewalk, 1);
      const walk = new THREE.Mesh(new THREE.BoxGeometry(L, S.curb, S.sidewalk), new THREE.MeshStandardMaterial({ map: pt, roughness: 0.9 })); walk.position.set(0, S.curb / 2, sgn * (half + 0.22 + S.sidewalk / 2)); walk.receiveShadow = true; road.add(walk);
    }
    // street lamps, alternating sides
    const lampLocal = [];
    const poleG = new THREE.CylinderGeometry(0.06, 0.09, 4.2, 8); poleG.translate(0, 2.1, 0);
    const headG = new THREE.SphereGeometry(0.24, 16, 10); disposables.push(() => { poleG.dispose(); headG.dispose(); });
    for (let x = -L / 2 + 9, k = 0; x < L / 2; x += 16, k++) {
      const sgn = k % 2 ? 1 : -1, z = sgn * (half + 0.6);
      const pole = new THREE.Mesh(poleG, std('#3c4148', { metalness: 0.4, roughness: 0.5 })); pole.position.set(x, 0, z); pole.castShadow = true; road.add(pole);
      const head = new THREE.Mesh(headG, lampHead); head.position.set(x, 4.25, z); road.add(head);
      lampLocal.push(new THREE.Vector3(x, 4.1, z));
    }
    // parked cars (toy-like: body, cabin, wheels)
    const rand = rngOf(hashStr(activeId || 'x'));
    for (let i = 0; i < 4; i++) { const x = -40 + rand() * 80, sgn = rand() < 0.5 ? -1 : 1; road.add(toyCar(['#d9534f', '#3e7cb1', '#f0c35a', '#5aa36b', '#eeeeee', '#5b5f97'][Math.floor(rand() * 6)], x, sgn * (half - 1.2), sgn < 0 ? 0 : Math.PI)); }
    // trees: along the verges between the sidewalk and the lots, and a far ring to fill the horizon
    const trees = [];
    for (let x = -L / 2 + 4; x < L / 2; x += 11 + rand() * 6) for (const sgn of [-1, 1]) if (rand() < 0.7) trees.push([x + rand() * 2, sgn * (half + S.sidewalk + 0.5 + S.verge * 0.2), 0.8 + rand() * 0.4]);
    for (let i = 0; i < (device === 'phone' ? 70 : 140); i++) { const a = rand() * Math.PI * 2, d = 55 + rand() * 120; trees.push([Math.cos(a) * d, Math.sin(a) * d * 0.8, 0.9 + rand() * 0.8]); }
    road.add(forest(trees, rand));
    // the other lots: lawns, hedges, houses
    for (const [id, tf] of Object.entries(plan)) {
      const lot = world.lots[id]; if (!lot) continue;
      if (id === activeId) continue;
      const pl = active ? lotInActive(active, tf) : tf;
      const g = new THREE.Group(); g.position.set(pl.x, 0, pl.z); g.rotation.y = pl.rot; street.add(g);
      const lawn = new THREE.Mesh(new THREE.PlaneGeometry(lot.w, lot.d), lawnMat); lawn.rotation.x = -Math.PI / 2; lawn.position.set(lot.w / 2, 0.004, lot.d / 2); lawn.receiveShadow = true; g.add(lawn);
      const box = houseBox(lot);
      if (box) g.add(house(lot, box, glass, device));
      else g.add(forSale(lot));
      // a path from the front door area to the sidewalk
      const cx = box ? box.minX + box.w * 0.62 : lot.w / 2, z0 = box ? box.maxZ : lot.d - 1;
      const path = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.04, lot.d - z0 + S.verge), std('#cbbfae')); path.position.set(cx, 0.02, (z0 + lot.d + S.verge) / 2); path.receiveShadow = true; g.add(path);
      // a low hedge along the side boundaries
      for (const sx of [0.3, lot.w - 0.3]) { const h = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.7, lot.d * 0.8), std('#4c8a3e', { roughness: 1 })); h.position.set(sx, 0.35, lot.d * 0.45); h.castShadow = h.receiveShadow = true; g.add(h); }
    }
    road.updateMatrixWorld(true); for (const v of lampLocal) lampLights.push(road.localToWorld(v.clone()));
    // the active lot's own walk to the sidewalk and a mailbox
    if (active) { const lot = world.lots[activeId]; if (lot) {
      const walk = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.04, S.verge + 0.2), std('#cbbfae')); walk.position.set(lot.w * 0.6, 0.02, lot.d + S.verge / 2); walk.receiveShadow = true; street.add(walk);
      const mb = mailbox(); mb.position.set(lot.w * 0.6 + 1.3, 0, lot.d + S.verge * 0.7); street.add(mb);
    } }
    // everything on the street is still: one draw per material instead of one per part
    street.userData.mergedDraws = mergeStatic(street);
    disposables.push(() => street?.traverse((o) => { if (o.name === 'merged') o.geometry.dispose(); }));
  }

  return {
    root, build,
    /** Night factor 0..1: window glow and street lamps. */
    setNight(n) { glass.emissiveIntensity = n * 1.4; lampHead.emissiveIntensity = n * 3; MOTION.clouds.value = 1 - n; },
    /** Ambient motion clock (seconds): swaying trees, drifting cloud shadows. */
    tick(seconds) { MOTION.time.value = seconds % 100000; },
    get lampPoints() { return lampLights; },
    dispose() { scene.remove(root); for (const d of disposables) d(); root.traverse((o) => o.geometry?.dispose?.()); for (const t of Object.values(tex)) t.dispose(); },
  };
}

function house(lot, box, glass, device) {
  const h = hashStr(lot.id);
  const C = LIVE.hood;
  const outside = lot.levels[0].walls[0]?.outside || 'siding_white';
  const kind = WALL_KIND(outside);
  const tint = SIDING[outside] || C.houseColors[h % C.houseColors.length];
  const mats = { [kind]: std(tint, { roughness: 0.9 }), glass, door: std(C.doorColors[h % C.doorColors.length], { roughness: 0.6 }) };
  const spec = {
    footprint: { w: Math.max(4, box.w), d: Math.max(4, box.d) }, floors: Math.max(1, Math.min(3, lot.levels.length)), ground_height: 3, floor_height: 2.8,
    wall: kind, trim: '#fbf8f2',
    roof: { shape: lot.roof?.style === 'flat' ? 'flat' : lot.roof?.style === 'hip' ? 'hip' : 'gable', pitch: 30, ridge: 'across', overhang: 0.45, parapet: 0.3, color: lot.roof?.color || C.roofColors[h % C.roofColors.length] },
    facade: { bays: Math.max(2, Math.round(box.w / 3)), side_bays: Math.max(1, Math.round(box.d / 3.5)), back_windows: true, window_style: h % 3 ? 'sash' : 'paired', storefront: false, cornice: 'none', door_side: 'front', door_bay: Math.max(1, Math.round(box.w / 3) - 1), door_width: 1.0, awning: { on: false }, sign: { text: '' } },
  };
  const b = buildBuilding(spec, mats, h, { device });
  b.group.position.set(box.minX + box.w / 2, 0, box.minZ + box.d / 2);
  b.group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return b.group;
}

function forSale(lot) {
  const g = new THREE.Group();
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.3, 0.1), std('#f4efe6')); post.position.set(lot.w / 2 - 2, 0.65, lot.d - 1.2); post.castShadow = true;
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 0.05), std('#ff7a59', { roughness: 0.5 })); board.position.set(lot.w / 2 - 2, 1.15, lot.d - 1.15); board.castShadow = true;
  g.add(post, board);
  return g;
}

function mailbox() {
  const g = new THREE.Group();
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.0, 0.08), std('#6b4f3a')); post.position.y = 0.5;
  const box = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.3, 4, 10), std('#2f5d62', { roughness: 0.5 })); box.rotation.x = Math.PI / 2; box.position.y = 1.05;
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.16, 0.06), std('#e5484d')); flag.position.set(0.16, 1.15, 0.05);
  for (const m of [post, box, flag]) { m.castShadow = true; g.add(m); }
  return g;
}

function toyCar(color, x, z, rot) {
  const g = new THREE.Group();
  const paint = std(color, { roughness: 0.35, metalness: 0.2 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.7, 1.75), paint); body.position.y = 0.6;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.62, 1.6), std('#2b3a48', { roughness: 0.2, metalness: 0.3 })); cabin.position.set(-0.2, 1.2, 0);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 1.62), paint); roof.position.set(-0.2, 1.53, 0);
  g.add(body, cabin, roof);
  const wg = new THREE.CylinderGeometry(0.34, 0.34, 0.26, 14); wg.rotateX(Math.PI / 2);
  for (const [wx, wz] of [[1.3, 0.82], [-1.3, 0.82], [1.3, -0.82], [-1.3, -0.82]]) { const w = new THREE.Mesh(wg, std('#1d1f22')); w.position.set(wx, 0.34, wz); g.add(w); }
  for (const sx of [-1, 1]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.3), std('#fff7d6', { emissive: '#fff1c0', emissiveIntensity: 0.2 })); l.position.set(2.0, 0.7, sx * 0.6); g.add(l); }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.position.set(x, 0, z); g.rotation.y = rot;
  return g;
}

/** Trees as instanced trunks and canopies (rounded, toy-like). list: [[x, z, scale]]. */
// ------------------------------------------------------------------ ambient motion (shared uniforms, one tick a frame)
// Tree crowns sway in the wind and cloud shadows drift over the grass: both in the vertex / fragment shader, no extra
// draw calls, so phones keep their frame rate.
const MOTION = { time: { value: 0 }, clouds: { value: 1 } };

/** Make a crown material sway: the top of each instance leans with a slow, per-tree wind. */
export function swaying(mat, cfg = LIVE.render.motion) {
  if (mat.userData.nbMotion) return mat;
  mat.userData.nbMotion = 'sway';
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = MOTION.time;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 ip = instanceMatrix[3].xyz;
        float ph = ip.x * 0.37 + ip.z * 0.23;
        float lean = (transformed.y + 1.0) * ${cfg.sway.toFixed(3)};
        transformed.x += lean * sin(uTime * ${cfg.swaySpeed.toFixed(3)} + ph);
        transformed.z += lean * 0.6 * sin(uTime * ${(cfg.swaySpeed * 0.77).toFixed(3)} + ph * 1.7);
      #else
        vec3 mp = modelMatrix[3].xyz;
        float ph = mp.x * 0.37 + mp.z * 0.23;
        float lean = (transformed.y + 1.0) * ${(cfg.sway * 0.5).toFixed(3)};
        transformed.x += lean * sin(uTime * ${cfg.swaySpeed.toFixed(3)} + ph);
        transformed.z += lean * 0.6 * sin(uTime * ${(cfg.swaySpeed * 0.77).toFixed(3)} + ph * 1.7);
      #endif`);
  };
  mat.customProgramCacheKey = () => 'nb-sway';
  return mat;
}

/** Soft cloud shadows drifting over a ground material (world-space value noise, darker by `strength`). */
export function cloudShadowed(mat, cfg = LIVE.render.motion.clouds) {
  if (mat.userData.nbMotion) return mat;
  mat.userData.nbMotion = 'clouds';
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = MOTION.time; sh.uniforms.uClouds = MOTION.clouds;
    sh.vertexShader = 'varying vec3 vWPos;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = `uniform float uTime; uniform float uClouds; varying vec3 vWPos;
      float nbHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float nbNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(nbHash(i), nbHash(i + vec2(1, 0)), f.x), mix(nbHash(i + vec2(0, 1)), nbHash(i + vec2(1, 1)), f.x), f.y); }
      ` + sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      vec2 cp = vWPos.xz * ${cfg.scale.toFixed(4)} + vec2(${cfg.wind[0].toFixed(3)}, ${cfg.wind[1].toFixed(3)}) * uTime * ${cfg.speed.toFixed(4)};
      float cn = nbNoise(cp) * 0.65 + nbNoise(cp * 2.3 + 7.1) * 0.35;
      float shade = smoothstep(${cfg.cover.toFixed(3)}, ${(cfg.cover + cfg.soft).toFixed(3)}, cn);
      gl_FragColor.rgb *= 1.0 - shade * ${cfg.strength.toFixed(3)} * uClouds;`);
  };
  mat.customProgramCacheKey = () => 'nb-clouds';
  return mat;
}

/**
 * Give a lot view the same ambient motion: cloud shadows on its lawn ('terrain' meshes) and swaying leaves (the
 * material library's leaves). Patches shared materials once; harmless to call again.
 */
export function animateLotView(group, lib) {
  group?.traverse((o) => { if (o.isMesh && o.name === 'terrain' && o.material?.isMeshStandardMaterial) { cloudShadowed(o.material); o.material.needsUpdate = true; } });
  for (const m of lib?.leaves || []) { if (!m.userData.nbMotion) { swaying(m); m.needsUpdate = true; } }
}

function forest(list, rand) {
  const g = new THREE.Group();
  const trunkG = new THREE.CylinderGeometry(0.12, 0.18, 1.6, 7); trunkG.translate(0, 0.8, 0);
  const crownG = new THREE.IcosahedronGeometry(1, 2);
  const trunks = new THREE.InstancedMesh(trunkG, std('#7a5a3f'), list.length);
  const crowns = new THREE.InstancedMesh(crownG, swaying(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 })), list.length * 3);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
  let k = 0;
  list.forEach(([x, z, sc], i) => {
    trunks.setMatrixAt(i, m.compose(p.set(x, 0, z), q.identity(), s.set(sc, sc, sc)));
    const green = LIVE.hood.treeGreens[Math.floor(rand() * LIVE.hood.treeGreens.length)];
    for (let j = 0; j < 3; j++) {
      const r = sc * (j === 0 ? 1.25 : 0.85 + rand() * 0.2);
      p.set(x + (j ? (rand() - 0.5) * 1.2 * sc : 0), sc * (j === 0 ? 2.3 : 1.9 + rand() * 0.9), z + (j ? (rand() - 0.5) * 1.2 * sc : 0));
      crowns.setMatrixAt(k, m.compose(p, q.identity(), s.set(r, r * 0.9, r)));
      crowns.setColorAt(k, col.set(green).offsetHSL(0, 0, (rand() - 0.5) * 0.06)); k++;
    }
  });
  trunks.castShadow = crowns.castShadow = true; crowns.receiveShadow = true;
  g.add(trunks, crowns);
  return g;
}

export { skyAt };
