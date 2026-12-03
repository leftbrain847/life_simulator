// The creator's 3D stage: one Neighbor large on a soft disc, turning. Drag to turn, pinch or wheel to zoom; the camera
// eases to the face on the face and hair tabs. Adapted from world_builder web/character/stage3d.js (commit a5d559c):
// its camera framing (the head bone's height each frame), drag/pinch/wheel, idle spin and face-tab hold are kept; the
// figure is ours (src/render/people/figure.js, reshaped in place), it can strike a pose through world_builder's body
// layers (vendor/world_builder/body_pose.js + people/poses.js), and the canvas is transparent over the page's own look.
import * as THREE from 'three';
import { buildFigure } from '../render/people/figure.js';
import { toSpec, stableKey } from '../render/people/spec.js';
import { createBodies } from '../../vendor/world_builder/body_pose.js';
import { extendBodies } from '../render/people/poses.js';
import { behaviourOf, itemFor } from '../render/people/behaviours.js';

export const STAGE = {
  camera: { fov: 28, body: { y: 0.92, dist: 4.0 }, face: { y: 1.6, dist: 1.05 }, faceUp: 0.05, ease: 0.12, zoom: [0.35, 1.8] },
  faceTabs: ['face', 'hair'],
  spin: { idle: 0.3, after: 3 },
  disc: { radius: 1.05, color: '#ffffff', opacity: 0.55 },
  light: { hemi: [0xfff8ef, 0x5b6475, 1.5], key: [0xffffff, 2.3, [1.8, 3.4, 2.8]], rim: [0xbcd2ff, 1.4, [-2.4, 2.6, -2.2]] },
  maxPixelRatio: 2,
  /** stand-alone poses that read well on an empty stage */
  poses: ['idle', 'wave', 'laugh', 'think', 'dance', 'phone', 'exercise'],
};

/**
 * host: the element the canvas fills. o: { base: 'assets/' }. Returns { show(look, { age, outfit }), set({ tab, pose,
 * yaw }), busy, dispose() }.
 */
export function createStage(host, o = {}) {
  const C = STAGE, base = o.base ?? 'assets/';
  let alive = true, raf = 0, last = 0, idleT = 0, yaw = 0.3, camY = C.camera.body.y, camD = C.camera.body.dist, zoom = 1, t = 0;
  let fig = null, body = null, tab = 'body', pose = 'idle', want = null, wantKey = '', shownKey = '', working = false, seq = 0;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, C.maxPixelRatio)); renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const cv = renderer.domElement; cv.className = 'cn-canvas'; host.prepend(cv);
  const scene = new THREE.Scene();
  const [hs, hg, hi] = C.light.hemi; scene.add(new THREE.HemisphereLight(hs, hg, hi));
  const key = new THREE.DirectionalLight(C.light.key[0], C.light.key[1]); key.position.set(...C.light.key[2]); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -1.5, right: 1.5, top: 2.2, bottom: -0.4, near: 0.5, far: 10 }); key.shadow.bias = -0.0005; scene.add(key);
  const rim = new THREE.DirectionalLight(C.light.rim[0], C.light.rim[1]); rim.position.set(...C.light.rim[2]); scene.add(rim);
  // a soft disc to stand on (a radial fade, so it melts into the page) and a shadow catcher over it
  const discTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.7, 'rgba(255,255,255,0.75)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx; })();
  const disc = new THREE.Mesh(new THREE.CircleGeometry(C.disc.radius, 64), new THREE.MeshBasicMaterial({ map: discTex, color: C.disc.color, transparent: true, opacity: C.disc.opacity, depthWrite: false }));
  disc.rotation.x = -Math.PI / 2; scene.add(disc);
  const catcher = new THREE.Mesh(new THREE.CircleGeometry(C.disc.radius, 48), new THREE.ShadowMaterial({ opacity: 0.22 })); catcher.rotation.x = -Math.PI / 2; catcher.position.y = 0.002; catcher.receiveShadow = true; scene.add(catcher);
  const props = new THREE.Group(); scene.add(props);
  const bodies = createBodies(props, undefined, undefined, extendBodies);
  const cam = new THREE.PerspectiveCamera(C.camera.fov, 1, 0.05, 50);

  // ---- drag to turn, pinch or wheel to zoom (as stage3d.js)
  const ptrs = new Map(); let pinch0 = 0, zoom0 = 1;
  const clampZ = (z) => Math.max(C.camera.zoom[0], Math.min(C.camera.zoom[1], z));
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); idleT = 0; if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); zoom0 = zoom; } });
  cv.addEventListener('pointermove', (e) => {
    const p = ptrs.get(e.pointerId); if (!p) return; idleT = 0;
    if (ptrs.size === 1) yaw += (e.clientX - p.x) * 0.012;
    p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; zoom = clampZ(zoom0 * pinch0 / Math.max(10, Math.hypot(a.x - b.x, a.y - b.y))); }
  });
  const up = (e) => ptrs.delete(e.pointerId);
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', (e) => { e.preventDefault(); zoom = clampZ(zoom * (1 + Math.sign(e.deltaY) * 0.1)); idleT = 0; }, { passive: false });

  const faceOn = () => C.faceTabs.includes(tab);
  const _hv = new THREE.Vector3();
  const wantCam = () => {
    const hy = fig ? fig.headWorld(_hv).y : null;
    if (hy == null) return faceOn() ? C.camera.face : C.camera.body;
    const k = Math.max(0.55, Math.min(2.5, (hy + 0.25) / 1.7));
    return faceOn() ? { y: hy + C.camera.faceUp, dist: C.camera.face.dist * Math.max(0.75, k) } : { y: (hy + 0.25) * 0.5, dist: C.camera.body.dist * k };
  };

  // ---- the figure: built once per base body, reshaped in place after; the newest look wins
  async function work() {
    if (working || !want) return;
    working = true;
    try {
      while (alive && want && wantKey !== shownKey) {
        const s = want, k = wantKey, my = ++seq;
        if (fig && fig.spec.base === s.base) await fig.setSpec(s);
        else {
          const f = await buildFigure(base, s);
          if (!alive || my !== seq) { f.dispose(); continue; }
          if (fig) { bodies.hide(body); fig.dispose(); }
          fig = f; body = { root: f.root }; scene.add(f.root); f.root.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.frustumCulled = false; } });
          f.play(behaviourOf(pose).clip);
        }
        if (fig) fig.root.traverse((m) => { if (m.isMesh) m.castShadow = true; });
        shownKey = k;
      }
    } catch (err) { console.warn('creator stage', err); } finally { working = false; }
  }

  function size() { const w = host.clientWidth || 1, h = host.clientHeight || 1; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  const ro = new ResizeObserver(size); ro.observe(host); size();
  const tr = { x: 0, y: 0, z: 0, yaw: 0, speed: 0 };
  function frame(now) {
    if (!alive) return; raf = requestAnimationFrame(frame);
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now; idleT += dt; t += dt;
    step(dt);
  }
  function step(dt) {
    if (idleT > C.spin.after && !ptrs.size && !faceOn()) yaw += C.spin.idle * dt;
    if (fig) {
      const b = behaviourOf(pose);
      bodies.restore(body); fig.update(dt);
      fig.root.position.set(0, 0, 0); tr.yaw = yaw;
      bodies.apply(body, itemFor({ action: {} }, tr, b, { scale: fig.spec?.scale || 1, seed: 7 }), b, dt, t);
    }
    const w = wantCam(), e = dt ? 1 - Math.pow(1 - C.camera.ease, dt * 60) : 1; camY += (w.y - camY) * e; camD += (w.dist * zoom - camD) * e;
    cam.position.set(0, camY + camD * 0.06, camD); cam.lookAt(0, camY, 0);
    renderer.render(scene, cam);
  }
  raf = requestAnimationFrame(frame);

  return {
    /** Show a look at a life stage in an outfit (built or reshaped in the background). */
    show(look, { age = 'adult', outfit = 'everyday' } = {}) {
      const s = toSpec(look, { age, outfit }), k = stableKey(s);
      if (k === wantKey) return; want = s; wantKey = k; work();
    },
    /** tab: frames the face for face tabs; pose: an anim word (STAGE.poses); yaw: turn to face (rad). */
    set(x) {
      if ('tab' in x) { tab = x.tab; if (faceOn()) { yaw = Math.round(yaw / (Math.PI * 2)) * Math.PI * 2; idleT = 0; } }
      if ('pose' in x && x.pose !== pose) { pose = behaviourOf(x.pose).name; if (fig) fig.play(behaviourOf(pose).clip); }
      if ('yaw' in x) { yaw = x.yaw; idleT = 0; }
    },
    get busy() { return working || wantKey !== shownKey; },
    get figure() { return fig; },
    /** Step and draw now (tests and screenshots: dt seconds). */
    step(dt = 0) { idleT = 0; t += dt; step(dt); },
    dispose() {
      alive = false; cancelAnimationFrame(raf); ro.disconnect();
      if (fig) { bodies.hide(body); fig.dispose(); fig = null; }
      disc.geometry.dispose(); disc.material.dispose(); discTex.dispose(); catcher.geometry.dispose(); catcher.material.dispose();
      renderer.dispose(); renderer.forceContextLoss(); cv.remove();
    },
  };
}
