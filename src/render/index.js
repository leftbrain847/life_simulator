// The Render API (ARCHITECTURE.md): one view over a canvas host. The active lot sits at the scene origin; the street
// and the neighbours' houses are drawn round it. The look (AO, bloom, grade, SMAA) comes from 3d_engine's look.js,
// tuned in LIVE.render.look; device budgets from budget.js.
//
//   const view = createView(host, { device, modules });
//   view.setStreet(world, plan, activeLotId); view.setLot(lot, objects);
//   view.update(world, dt);            // sync figures and objects, light for world.t, ease the camera, draw a frame
//   view.setWalls('up'|'cutaway'|'down'); view.setLevel(n); view.focus(neighborId); view.select(neighborId)
//   view.pick(x, y) -> { kind: 'neighbor'|'object'|'ground'|'none', id?, x?, z? }; view.pickGround; view.pickObject
//   view.ghost(item, x, z, rot, ok) / view.ghost(null); view.onTap = (hit, ev) => ...; view.dispose()
import * as THREE from 'three';
import { BUDGET, PHONE, releaseScene } from '../../vendor/3d_engine/budget.js';
import { makeComposer } from '../../vendor/3d_engine/look.js';
import { LIVE } from '../app/config.js';
import { CONFIG } from '../config.js';
import { skyAt, hourOf, lightDir } from '../app/daylight.js';
import { createSky, createLighting, createSurroundings } from './scene.js';
import { createDollhouseRig, createGestures } from './camera.js';
import { createPicker } from './pick.js';

const LEVEL_H = CONFIG.lot.wallHeight;

/** Where an object's mesh goes in lot space: centred on its rotated footprint, turned rot quarter turns. */
export function objectPlacement(obj, item) {
  const [fw, fd] = item?.footprint || [1, 1];
  const [w, d] = (obj.rot || 0) % 2 ? [fd, fw] : [fw, fd];
  return { x: obj.x + w / 2, y: (obj.level || 0) * LEVEL_H, z: obj.z + d / 2, rotY: (obj.rot || 0) * Math.PI / 2 };
}

export function createView(host, { device = PHONE ? 'phone' : 'desktop', modules, quality = 'auto' } = {}) {
  const M = modules; // { lotView, furniture, people, catalogById }
  const canvas = document.createElement('canvas'); canvas.className = 'nb-canvas'; host.appendChild(canvas);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = LIVE.render.exposure;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(LIVE.camera.fov, 1, LIVE.camera.near, LIVE.camera.far);
  const rig = createDollhouseRig();
  const gestures = createGestures(rig);
  const sky = createSky(scene);
  let q = resolveQuality(quality, device);
  const lights = createLighting(scene, { shadowSize: Math.min(q.shadow, BUDGET.shadow) });
  const around = createSurroundings(scene, { device });
  scene.fog = new THREE.Fog('#cfe2f0', 70, 330);
  const lotRoot = new THREE.Group(); lotRoot.name = 'activeLot'; scene.add(lotRoot);
  const objRoot = new THREE.Group(); objRoot.name = 'objects'; scene.add(objRoot);
  const people = M.people.createPeople(scene, { base: './', device });
  const objects = new Map(); // id -> { group, sig, state }
  let lotView = null, lot = null, level = 0, walls = 'cutaway', composer = null, selected = null, w = 1, h = 1;

  // lamps: a small pool of warm point lights moved to the lamp objects nearest the camera's focus at night
  const lamps = [];
  for (let i = 0; i < LIVE.render.maxLampLights[device]; i++) { const l = new THREE.PointLight('#ffc98a', 0, 7, 1.6); l.castShadow = false; scene.add(l); lamps.push(l); }
  // the selection ring under the selected neighbor (soft, on the ground, no marker over heads)
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.48, 40), new THREE.MeshBasicMaterial({ color: LIVE.render.selectRing, transparent: true, opacity: 0.85, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.renderOrder = 2; ring.visible = false; scene.add(ring);
  // tap feedback: a ripple on the ground
  const ripple = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.28, 32), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }));
  ripple.rotation.x = -Math.PI / 2; ripple.renderOrder = 2; scene.add(ripple); let rippleT = 1;
  // placement ghost
  const ghostRoot = new THREE.Group(); scene.add(ghostRoot); let ghostKey = '';
  const ghostMat = new THREE.MeshBasicMaterial({ color: LIVE.render.ghost.ok, transparent: true, opacity: LIVE.render.ghost.opacity, depthWrite: false });
  const ghostPad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: LIVE.render.ghost.ok, transparent: true, opacity: 0.35, depthWrite: false }));
  ghostPad.rotation.x = -Math.PI / 2; ghostRoot.add(ghostPad); ghostRoot.visible = false;

  const picker = createPicker({ camera, canvas, getPeople: () => people, getObjects: () => new Map([...objects].map(([id, o]) => [id, o.group])), levelHeight: LEVEL_H });

  function resolveQuality(name, dev) { const k = name === 'auto' ? (dev === 'phone' ? 'medium' : 'high') : name; return { name: k, ...LIVE.render.quality[k] }; }
  function makePost() {
    composer?.dispose?.(); composer = null;
    if (!q.post) return;
    const dpr = renderer.getPixelRatio();
    composer = makeComposer(renderer, scene, camera, Math.floor(w * dpr), Math.floor(h * dpr), { ao: q.ao && BUDGET.ao !== false }, { ...LIVE.render.look });
  }
  // HUD panels cover part of the canvas: shift the picture so the camera's focus sits in the middle of what's left
  let insets = { left: 0, bottom: 0 };
  function applyInsets() {
    const ox = -insets.left / 2, oy = insets.bottom / 2;
    if (ox || oy) camera.setViewOffset(w, h, ox, oy, w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  // portrait screens get a wider lens so the lot fits across
  function fovFor(aspect) { return aspect >= 1 ? LIVE.camera.fov : Math.min(LIVE.camera.portraitFovMax, LIVE.camera.fov / Math.pow(aspect, 0.6)); }
  function resize() {
    const r = host.getBoundingClientRect(); w = Math.max(1, r.width); h = Math.max(1, r.height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.dpr, CONFIG.render.maxPixelRatio));
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = fovFor(camera.aspect); applyInsets();
    if (composer) composer.setSize(w, h); else makePost();
  }
  const ro = new ResizeObserver(() => { resize(); }); ro.observe(host);
  resize(); makePost();

  // ------------------------------------------------------------------ input: gestures on the canvas
  const view = { canvas, renderer, scene, camera, rig, onTap: null, onLongPress: null, device };
  const ev = (e) => ({ id: e.pointerId, x: e.clientX, y: e.clientY, button: e.button, pointerType: e.pointerType });
  canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture?.(e.pointerId); gestures.down(ev(e), performance.now()); });
  canvas.addEventListener('pointermove', (e) => gestures.move(ev(e)));
  const up = (e) => {
    const r = gestures.up(ev(e), performance.now());
    if (r === 'tap' && e.button !== 2) { view.lastTap = { x: e.clientX, y: e.clientY }; const hit = view.pick(e.clientX, e.clientY); if (hit.kind !== 'none') showRipple(hit); view.onTap?.(hit, e); }
    else if (r === 'long' || (r === 'tap' && e.button === 2)) { const hit = view.pick(e.clientX, e.clientY); view.onLongPress?.(hit, e); }
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', () => gestures.cancel());
  // a drag must not count as a click for other modes' click listeners (build/buy)
  canvas.addEventListener('click', (e) => { if (gestures.dragged) e.stopImmediatePropagation(); }, true);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); gestures.wheel(e.deltaY * (e.deltaMode === 1 ? 30 : 1)); }, { passive: false });

  function showRipple(hit) {
    if (hit.kind === 'ground') { ripple.position.set(hit.x, (hit.level || 0) * LEVEL_H + 0.03, hit.z); rippleT = 0; }
  }

  // ------------------------------------------------------------------ objects
  function objectKey(o) { return `${o.item}|${o.x}|${o.z}|${o.rot}|${o.level || 0}|${o.color || 0}`; }
  function syncObjects(list) {
    const seen = new Set();
    for (const o of list) {
      seen.add(o.id);
      const key = objectKey(o); let rec = objects.get(o.id);
      if (rec && rec.sig !== key) { objRoot.remove(rec.group); disposeGroup(rec.group); rec = null; }
      if (!rec) {
        const item = M.catalogById[o.item];
        let group;
        try { group = item ? M.furniture.buildFurniture(item, { color: o.color || 0, device }) : null; } catch (err) { console.warn('furniture', o.item, err); }
        if (!group) group = fallbackBox(item);
        const p = M.furniture.objectPlacement ? M.furniture.objectPlacement(o, item) : objectPlacement(o, item);
        group.position.set(p.x, p.y, p.z); group.rotation.y = p.rotY;
        group.userData.objectId = o.id; group.userData.level = o.level || 0;
        group.traverse((m) => { if (m.isMesh) { m.castShadow = m.castShadow !== false; m.receiveShadow = true; } });
        objRoot.add(group);
        rec = { group, sig: key, state: '', item };
        objects.set(o.id, rec);
      }
      const st = JSON.stringify(o.state || {});
      if (st !== rec.state) { rec.state = st; try { M.furniture.furnitureState?.(rec.group, o.state || {}); } catch { /* the furniture module decides */ } }
      rec.group.visible = (o.level || 0) <= level;
    }
    for (const [id, rec] of objects) if (!seen.has(id)) { objRoot.remove(rec.group); disposeGroup(rec.group); objects.delete(id); }
  }
  function fallbackBox(item) {
    const g = new THREE.Group(); const [fw, fd] = item?.footprint || [1, 1];
    const m = new THREE.Mesh(new THREE.BoxGeometry(fw * 0.8, item?.height || 0.8, fd * 0.8), new THREE.MeshStandardMaterial({ color: item?.colors?.[0] || '#bbb' }));
    m.position.y = (item?.height || 0.8) / 2; g.add(m); return g;
  }
  function disposeGroup(g) { g.traverse((o) => { if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose?.(); }); }

  // ------------------------------------------------------------------ lamps at night
  const tmp = new THREE.Vector3();
  function placeLamps(night) {
    if (!lamps.length) return;
    const cands = [];
    for (const rec of objects.values()) {
      const it = rec.item, tag = it?.tags || [];
      if (!(tag.includes('lamp') || tag.includes('light') || it?.category === 'lighting' || rec.group.userData.light)) continue;
      if (!rec.group.visible) continue;
      rec.group.getWorldPosition(tmp);
      const ly = rec.group.userData.light?.y ?? (it?.height ? it.height * 0.85 : 1.4);
      cands.push({ x: tmp.x, y: tmp.y + ly, z: tmp.z, d: Math.hypot(tmp.x - rig.cur.x, tmp.z - rig.cur.z), color: rec.group.userData.light?.color, on: rec.group.userData.state?.on !== false });
    }
    cands.sort((a, b) => a.d - b.d);
    lamps.forEach((l, i) => { const c = cands.filter((x) => x.on)[i]; if (!c || night < 0.05) { l.intensity = 0; l.visible = false; return; } l.visible = true; l.position.set(c.x, c.y, c.z); l.color.set(c.color || '#ffc98a'); l.intensity = night * 6; });
  }

  // ------------------------------------------------------------------ API
  Object.assign(view, {
    /** Draw the street round the active lot. plan: streetPlan entries by lot id. */
    setStreet(world, plan, activeId) { around.build({ world, plan, activeId }); },
    setLot(next, objs = []) {
      if (lotView) { lotRoot.remove(lotView.group); lotView.dispose?.(); lotView = null; }
      lot = next;
      if (lot) {
        try { lotView = M.lotView.createLotView(lot, { materials: M.materials || null, device }); lotRoot.add(lotView.group); lotView.setWalls?.(walls); lotView.setLevel?.(level); }
        catch (err) { console.warn('lot view', err); }
        lotView?.group.traverse((o) => { if (o.isMesh) { o.receiveShadow = true; if (o.castShadow == null) o.castShadow = true; } });
        const m = LIVE.camera.bounds;
        rig.setBounds({ minX: -m, maxX: lot.w + m, minZ: -m, maxZ: lot.d + m });
      }
      for (const rec of objects.values()) { objRoot.remove(rec.group); disposeGroup(rec.group); }
      objects.clear(); syncObjects(objs);
    },
    /** Rebuild the lot meshes after a build-mode edit. */
    refreshLot() { lotView?.rebuild?.(lot); lotView?.setWalls?.(walls); lotView?.setLevel?.(level); },
    setObjects(objs) { syncObjects(objs); },
    setWalls(m) { walls = m; lotView?.setWalls?.(m); },
    get walls() { return walls; },
    setLevel(n) { level = n; lotView?.setLevel?.(n); for (const rec of objects.values()) rec.group.visible = rec.group.userData.level <= n; },
    get level() { return level; },
    /** Pixels of canvas covered by docked HUD panels (the focus centres in the rest). */
    setInsets(next) { const l = Math.round(next.left || 0), b = Math.round(next.bottom || 0); if (l === insets.left && b === insets.bottom) return; insets = { left: l, bottom: b }; applyInsets(); },
    setQuality(name) { q = resolveQuality(name, device); lights.sun.shadow.mapSize.set(Math.min(q.shadow, BUDGET.shadow), Math.min(q.shadow, BUDGET.shadow)); lights.sun.shadow.map?.dispose(); lights.sun.shadow.map = null; composer?.dispose?.(); composer = null; resize(); makePost(); },
    get quality() { return q.name; },
    pick(x, y) { return picker.pick(x, y, level); },
    pickGround(x, y) { return picker.pickGround(x, y, level); },
    pickObject(x, y) { return picker.pickObject(x, y); },
    /** Glide to a neighbor and keep following them (until the player pans). */
    focus(id, follow = true) {
      const at = () => { const f = people.figureOf?.(id); if (f && f.visible) { f.getWorldPosition(tmp); return { x: tmp.x, z: tmp.z, y: tmp.y + LIVE.camera.followHeight }; } return null; };
      const p = at(); if (p) rig.setFocus(p.x, p.z, false, p.y);
      if (follow) rig.follow(at);
    },
    select(id) { selected = id; },
    lookAt(x, z, snap = false) { rig.setFocus(x, z, snap); },
    ghost(item, x, z, rot = 0, ok = true) {
      if (!item) { ghostRoot.visible = false; return; }
      const key = `${item.id}`;
      if (key !== ghostKey) {
        for (const c of [...ghostRoot.children]) if (c !== ghostPad) { ghostRoot.remove(c); disposeGroup(c); }
        let g = null; try { g = M.furniture.buildFurniture(item, { color: 0, device }); } catch { /* fall back */ }
        g = g || fallbackBox(item);
        g.traverse((m) => { if (m.isMesh) { m.material = ghostMat; m.castShadow = false; } });
        g.name = 'ghostItem'; ghostRoot.add(g); ghostKey = key;
      }
      const p = objectPlacement({ x, z, rot, level }, item);
      const g = ghostRoot.getObjectByName('ghostItem'); g.position.set(p.x, p.y, p.z); g.rotation.y = p.rotY;
      const [fw, fd] = item.footprint || [1, 1]; const [gw, gd] = rot % 2 ? [fd, fw] : [fw, fd];
      ghostPad.scale.set(gw, gd, 1); ghostPad.position.set(x + gw / 2, p.y + 0.03, z + gd / 2);
      const c = ok ? LIVE.render.ghost.ok : LIVE.render.ghost.bad; ghostMat.color.set(c); ghostPad.material.color.set(c);
      ghostRoot.visible = true;
    },
    /** One frame: world is the sim world (or the interpolated view of it), dt real seconds. */
    update(world, dt) {
      const hour = hourOf(world.t), s = skyAt(hour);
      // camera
      const { pos, look } = rig.update(dt);
      camera.position.set(pos.x, pos.y, pos.z); camera.lookAt(look.x, look.y, look.z);
      // sky and light
      const dir = lights.update(world.t, rig.cur, s);
      sky.set(s, dir, s.night); sky.mesh.position.copy(camera.position);
      scene.fog.color.set(s.fog);
      around.setNight(s.night);
      renderer.toneMappingExposure = LIVE.render.exposure * (1 - s.night * 0.12);
      // the lot and its contents
      lotView?.update?.(camera);
      if (lotView?.setNight) lotView.setNight(s.night);
      if (world.objects && lot) syncObjects(Object.values(world.objects).filter((o) => o.lot === lot.id));
      try { people.sync(world, dt); } catch (err) { if (!view._warned) { console.warn('people.sync', err); view._warned = true; } }
      placeLamps(s.night);
      // selection ring
      const f = selected && people.figureOf?.(selected);
      if (f && f.visible) { f.getWorldPosition(tmp); ring.visible = true; ring.position.set(tmp.x, Math.max(0, tmp.y) + 0.03, tmp.z); const k = 1 + Math.sin(performance.now() / 300) * 0.06; ring.scale.set(k, k, k); }
      else ring.visible = false;
      if (rippleT < 1) { rippleT = Math.min(1, rippleT + dt * 2.2); const k = 1 + rippleT * 2.2; ripple.scale.set(k, k, k); ripple.material.opacity = (1 - rippleT) * 0.8; }
      view.render();
    },
    render() { if (composer) composer.render(); else renderer.render(scene, camera); },
    /** Daylight info for the HUD and sound: { hour, night, sunUp }. */
    daylight(t) { const hour = hourOf(t); return { hour, night: skyAt(hour).night, sunUp: lightDir(hour).sunUp }; },
    dispose() { ro.disconnect(); people.dispose?.(); lotView?.dispose?.(); around.dispose(); composer?.dispose?.(); releaseScene(scene); renderer.dispose(); canvas.remove(); },
  });
  return view;
}
