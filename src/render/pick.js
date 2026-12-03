// Picking: what is under a tap or the mouse: a neighbor, an object, or a spot on the ground of the active level.
// Coordinates come back in lot space (the active lot sits at the scene origin).
import * as THREE from 'three';
import { toNdc } from '../../vendor/3d_engine/pick.js';

export function createPicker({ camera, canvas, getPeople, getObjects, levelHeight = 2.8 }) {
  const ray = new THREE.Raycaster(), v2 = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  const aim = (cx, cy) => { const n = toNdc(cx, cy, canvas.getBoundingClientRect()); v2.set(n.x, n.y); camera.updateMatrixWorld(); ray.setFromCamera(v2, camera); return ray; };
  const ground = (cx, cy, level = 0) => {
    aim(cx, cy); plane.constant = -level * levelHeight;
    if (!ray.ray.intersectPlane(plane, hit)) return null;
    return { kind: 'ground', x: hit.x, z: hit.z, level };
  };
  const object = (cx, cy) => {
    aim(cx, cy);
    const roots = getObjects(); // Map id -> group
    const list = [...roots.values()].filter((g) => g.visible);
    const hits = ray.intersectObjects(list, true);
    for (const h of hits) { let o = h.object; while (o && o.userData.objectId == null) o = o.parent; if (o) return { kind: 'object', id: o.userData.objectId, x: h.point.x, z: h.point.z }; }
    return null;
  };
  const neighbor = (cx, cy) => {
    const p = getPeople(); if (!p?.pickNeighbor) return null;
    aim(cx, cy); const id = p.pickNeighbor(ray);
    return id ? { kind: 'neighbor', id } : null;
  };
  return {
    ray: (cx, cy) => aim(cx, cy),
    pick(cx, cy, level = 0) { return neighbor(cx, cy) || object(cx, cy) || ground(cx, cy, level) || { kind: 'none' }; },
    pickGround: ground,
    pickObject: object,
    pickNeighbor: neighbor,
  };
}
