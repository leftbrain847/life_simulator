// Picking: what is under a tap or the mouse: a neighbor, an object, or a spot on the ground of the active level.
// Coordinates come back in lot space (the active lot sits at the scene origin).
import * as THREE from 'three';
import { toNdc, pickColumn, pickGround as enginePickGround, PICK } from '../../vendor/3d_engine/pick.js';

// Reuses 3d_engine pick.js: toNdc, pickGround (the ground plane) and pickColumn (people as columns, when the people
// module has no pickNeighbor of its own). The game adds objects (raycast on their meshes) and levels.
export function createPicker({ camera, canvas, getPeople, getObjects, getColumns = () => [], levelHeight = 2.8, maxDist = 400 }) {
  const cfg = { ...PICK, maxDist };
  const ray = new THREE.Raycaster(), v2 = new THREE.Vector2();
  ray.layers.enableAll(); // batched furniture keeps its originals on a pick-only layer
  const aim = (cx, cy) => { const n = toNdc(cx, cy, canvas.getBoundingClientRect()); v2.set(n.x, n.y); camera.updateMatrixWorld(); ray.setFromCamera(v2, camera); return ray; };
  const ground = (cx, cy, level = 0) => {
    const g = enginePickGround(camera, toNdc(cx, cy, canvas.getBoundingClientRect()), level * levelHeight, cfg);
    return g ? { kind: 'ground', x: g.x, z: g.z, level } : null;
  };
  const object = (cx, cy) => {
    aim(cx, cy);
    const roots = getObjects(); // Map id -> group
    const list = [...roots.values()].filter((g) => g.visible);
    const hits = ray.intersectObjects(list, true);
    for (const h of hits) { if (!h.object.visible) continue; /* a hidden ceiling fixture's body */ let o = h.object; while (o && o.userData.objectId == null) o = o.parent; if (o) return { kind: 'object', id: o.userData.objectId, x: h.point.x, z: h.point.z }; }
    return null;
  };
  const neighbor = (cx, cy) => {
    const p = getPeople();
    if (p?.pickNeighbor) { aim(cx, cy); const id = p.pickNeighbor(ray); if (id) return { kind: 'neighbor', id }; }
    const c = pickColumn(camera, getColumns(), toNdc(cx, cy, canvas.getBoundingClientRect()), cfg);
    return c ? { kind: 'neighbor', id: c.id } : null;
  };
  return {
    ray: (cx, cy) => aim(cx, cy),
    pick(cx, cy, level = 0) { return neighbor(cx, cy) || object(cx, cy) || ground(cx, cy, level) || { kind: 'none' }; },
    pickGround: ground,
    pickObject: object,
    pickNeighbor: neighbor,
  };
}
