// STUB (live agent): stand-in for the build agent's src/render/lot_view.js (createLotView(lot, {materials, device})
// -> {group, setWalls, setLevel, update(camera), rebuild, dispose}). Box walls with a cutaway, flat floors, a lawn.
import * as THREE from 'three';
import { WALL_COLORS, FLOOR_COLORS } from './materials.js';

const mats = new Map();
const mat = (hex, o = {}) => { const k = hex + JSON.stringify(o); if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color: hex, roughness: 0.85, ...o })); return mats.get(k); };

export function createLotView(lot, { device } = {}) {
  const group = new THREE.Group(); group.name = 'lot';
  let mode = 'cutaway', level = 0, walls = [];
  const build = () => {
    for (const c of [...group.children]) { group.remove(c); c.traverse((o) => o.geometry?.dispose()); }
    walls = [];
    const lawn = new THREE.Mesh(new THREE.PlaneGeometry(lot.w, lot.d), mat('#86c062'));
    lawn.rotation.x = -Math.PI / 2; lawn.position.set(lot.w / 2, 0.005, lot.d / 2); lawn.receiveShadow = true; group.add(lawn);
    lot.levels.forEach((L, li) => {
      const y = li * 2.8;
      for (const [k, m] of Object.entries(L.floors || {})) {
        const [x, z] = k.split(',').map(Number);
        const f = new THREE.Mesh(new THREE.BoxGeometry(1, 0.08, 1), mat(FLOOR_COLORS[m] || '#bbb'));
        f.position.set(x + 0.5, y + 0.04, z + 0.5); f.receiveShadow = true; group.add(f);
      }
      for (const w of L.walls) {
        const len = Math.hypot(w.x1 - w.x0, w.z1 - w.z0);
        const g = new THREE.BoxGeometry(len + 0.15, 1, 0.15); g.translate(0, 0.5, 0);
        const m = new THREE.Mesh(g, [mat(WALL_COLORS[w.outside] || '#ddd'), mat(WALL_COLORS[w.outside] || '#ddd'), mat('#f5f1ea'), mat('#f5f1ea'), mat(WALL_COLORS[w.inside] || '#eee'), mat(WALL_COLORS[w.outside] || '#ddd')]);
        m.position.set((w.x0 + w.x1) / 2, y + 0.08, (w.z0 + w.z1) / 2); m.rotation.y = -Math.atan2(w.z1 - w.z0, w.x1 - w.x0);
        m.castShadow = m.receiveShadow = true; m.userData = { wall: w, level: li, h: w.height || 2.8 };
        group.add(m); walls.push(m);
        for (const op of (L.openings || []).filter((o) => o.wall === w.id)) {
          const door = op.kind === 'door';
          const p = new THREE.Mesh(new THREE.BoxGeometry(door ? 0.9 : 1.1, door ? 2.1 : 1.1, 0.2), door ? mat('#7a5638') : mat('#bfe3f2', { emissive: '#ffd58a', emissiveIntensity: 0, roughness: 0.1 }));
          const t = op.at / len; p.position.set(w.x0 + (w.x1 - w.x0) * t, y + (door ? 1.05 : 1.5), w.z0 + (w.z1 - w.z0) * t); p.rotation.y = m.rotation.y;
          p.userData = { opening: true, level: li, window: !door, y0: door ? 2.1 : 2.05 }; group.add(p); walls.push(p);
        }
      }
    });
    apply(null);
  };
  const v = new THREE.Vector3();
  const apply = (camera) => {
    for (const m of walls) {
      const L = m.userData.level, above = L > level;
      let h = m.userData.opening ? 1 : m.userData.h;
      let show = !above;
      if (mode === 'down') h = m.userData.opening ? 0 : 0.3;
      else if (mode === 'cutaway' && camera && !m.userData.opening) {
        // lower walls whose outside faces the camera and sit between the camera and the lot centre
        v.set(lot.w / 2, 0, lot.d / 2).sub(m.position); const toCam = camera.position.clone().sub(m.position);
        const n = new THREE.Vector3(0, 0, 1).applyQuaternion(m.quaternion);
        const facing = Math.sign(n.dot(toCam)) !== Math.sign(n.dot(v)) && Math.abs(n.dot(v)) > 0.5;
        if (facing) h = 0.3;
      }
      if (m.userData.opening) { m.visible = show && mode !== 'down'; continue; }
      m.visible = show; m.scale.y = h;
    }
  };
  build();
  return {
    group,
    setWalls(m) { mode = m; apply(null); },
    setLevel(n) { level = n; apply(null); },
    update(camera) { apply(camera); },
    rebuild(next) { if (next) lot = next; build(); },
    setNight(n) { for (const m of walls) if (m.userData.window) m.material.emissiveIntensity = n * 1.3; },
    dispose() { group.traverse((o) => o.geometry?.dispose()); },
  };
}
