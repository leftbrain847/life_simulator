// STUB (live agent): stand-in for the furniture agent's src/render/furniture.js. buildFurniture(item, {color, device})
// returns a group with its origin at the footprint's NW corner (rot 0), floor at y = 0, front facing +z, as the real
// module does (catalog placeTransform). furnitureState(obj, state) tints it.
import * as THREE from 'three';
const cache = new Map();
const mat = (hex, e) => { const k = hex + (e || ''); if (!cache.has(k)) cache.set(k, new THREE.MeshStandardMaterial({ color: hex, roughness: 0.6, emissive: e || '#000000', emissiveIntensity: e ? 1.2 : 0 })); return cache.get(k); };

export function buildFurniture(item, { color = 0 } = {}) {
  const g = new THREE.Group();
  const [w, d] = item.footprint || [1, 1]; const h = Math.max(0.03, item.height || 1);
  const hex = (item.colors || ['#ccc'])[color] || item.colors?.[0] || '#ccc';
  const lamp = item.tags?.includes('lamp');
  const body = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, lamp ? h * 0.85 : h, d * 0.86, 1, 1, 1), mat(lamp ? '#7b7f86' : hex));
  if (lamp) body.scale.set(0.12, 1, 0.12);
  body.position.y = (lamp ? h * 0.85 : h) / 2; body.castShadow = body.receiveShadow = true; g.add(body);
  if (lamp) { const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 0.3, 16), mat('#fff3d6', '#ffcf7a')); shade.position.y = h - 0.15; g.add(shade); g.userData.light = { y: h - 0.2, color: '#ffcf8a' }; }
  if (item.id.startsWith('tv') || item.id.startsWith('computer')) { const s = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.7, h * 0.4), mat('#1a2a3a', '#2b4a6a')); s.position.set(0, h * 0.7, d * 0.44); g.add(s); }
  for (const c of g.children) { c.position.x += w / 2; c.position.z += d / 2; }
  if (g.userData.light) Object.assign(g.userData.light, { x: w / 2, z: d / 2 });
  return g;
}
export function furnitureState(obj, state = {}) { obj.traverse((o) => { if (o.isMesh && o.material?.emissive) o.material = o.material; }); obj.userData.state = state; }
