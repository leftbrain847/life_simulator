// STUB (live agent): stand-in for the creator agent's src/render/people.js: createPeople(scene, {base, device}) ->
// {sync(world, dt), pickNeighbor(raycaster), figureOf(id), dispose}. Capsule people with a few poses.
import * as THREE from 'three';
const COLS = ['#e36f5a', '#4f8fc0', '#7cbf6a', '#e7b544', '#a77bd0', '#4fb7a8'];
const SKIN = ['#f1c7a5', '#d9a07a', '#a8714f', '#7a4e35'];

export function createPeople(scene, opts = {}) {
  const levelH = opts.levelHeight || 3;
  const figs = new Map(); const root = new THREE.Group(); root.name = 'people'; scene.add(root);
  const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const make = (n) => {
    const h = hash(n.id), g = new THREE.Group(); g.userData.id = n.id;
    const kid = n.age === 'child', s = kid ? 0.68 : n.age === 'teen' ? 0.9 : 1;
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.7, 6, 14), new THREE.MeshStandardMaterial({ color: n.look?.shirt || COLS[h % COLS.length], roughness: 0.7 }));
    body.position.y = 0.6; body.castShadow = true; g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 14), new THREE.MeshStandardMaterial({ color: n.look?.skin || SKIN[(h >> 3) % SKIN.length], roughness: 0.6 }));
    head.position.y = 1.32; head.castShadow = true; g.add(head);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.18, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), new THREE.MeshStandardMaterial({ color: n.look?.hair || ['#2b1d14', '#6b4226', '#c99a5b', '#1a1a1a'][(h >> 5) % 4], roughness: 0.8 }));
    hair.position.y = 1.35; g.add(hair);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), head.material); nose.position.set(0, 1.3, 0.17); g.add(nose);
    g.scale.setScalar(s); g.userData.parts = { body, head }; root.add(g); return g;
  };
  let clock = 0;
  return {
    sync(world, dt) {
      clock += dt; const seen = new Set();
      for (const n of Object.values(world.neighbors)) {
        if (n.away || !n.pos) continue; seen.add(n.id);
        const g = figs.get(n.id) || (figs.set(n.id, make(n)), figs.get(n.id));
        g.visible = true;
        const anim = n.action?.anim || 'idle';
        g.position.set(n.pos.x, (n.pos.level || 0) * levelH, n.pos.z);
        let d = (n.facing || 0) - g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); g.rotation.y += d * Math.min(1, dt * 10);
        const lie = anim === 'sleep', sit = ['sit', 'watch_tv', 'computer', 'eat', 'read', 'toilet'].includes(anim);
        g.rotation.x = 0; g.rotation.z = lie ? Math.PI / 2 : 0;
        g.position.y += lie ? 0.55 : sit ? -0.2 : (anim === 'walk' ? Math.abs(Math.sin(clock * 9)) * 0.06 : 0) + (anim === 'dance' ? Math.abs(Math.sin(clock * 6)) * 0.15 : 0);
        g.userData.parts.head.position.y = 1.32 + (anim === 'talk' || anim === 'laugh' ? Math.sin(clock * 8) * 0.02 : 0);
      }
      for (const [id, g] of figs) if (!seen.has(id)) g.visible = false;
    },
    pickNeighbor(raycaster) {
      const hits = raycaster.intersectObjects([...figs.values()].filter((g) => g.visible), true);
      for (const h of hits) { let o = h.object; while (o && !o.userData.id) o = o.parent; if (o) return o.userData.id; }
      return null;
    },
    figureOf: (id) => figs.get(id) || null,
    dispose() { scene.remove(root); root.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); figs.clear(); },
  };
}
