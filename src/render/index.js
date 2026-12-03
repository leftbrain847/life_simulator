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
import { skyAt, hourOf, lightDir, goldenOf } from '../app/daylight.js';
import { createSky, createLighting, createSurroundings, animateLotView, mergeStatic } from './scene.js';
import { createDollhouseRig, createGestures, bindPointer } from './camera.js';
import { createPicker } from './pick.js';
import { placeTransform, objectElevation } from '../content/catalog.js';
import { visualState, visualKey, fixtureShown } from '../app/objview.js';

let LEVEL_H = CONFIG.lot.wallHeight; // replaced by the lot model's storey height (modules.levelHeight) in createView

/**
 * Where an object's mesh goes in lot space: the catalog's placeTransform (mesh origin at the footprint's NW corner at
 * rot 0), lifted onto a surface under it (objectElevation) and up to its level.
 */
export function objectPlacement(obj, item, objects = null, catalog = undefined) {
  const it = item?.footprint ? item : { ...item, footprint: [1, 1] };
  const { px, pz, ry } = placeTransform(it, obj.x, obj.z, obj.rot || 0);
  let lift = 0; try { lift = objects ? objectElevation(it, obj, objects, catalog) : 0; } catch { lift = 0; }
  return { x: px, y: (obj.level || 0) * LEVEL_H + lift, z: pz, rotY: ry };
}

export function createView(host, { device = PHONE ? 'phone' : 'desktop', modules, quality = 'auto' } = {}) {
  const M = modules; // { lotView, furniture, people, catalogById }
  if (M.levelHeight) LEVEL_H = M.levelHeight;
  const walls0 = 'cutaway'; // the walls a view starts with (main.js sets them again on a new lot)
  const canvas = document.createElement('canvas'); canvas.className = 'nb-canvas'; host.appendChild(canvas);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = LIVE.render.exposure;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(LIVE.camera.fov, 1, LIVE.camera.near, LIVE.camera.far);
  const rig = createDollhouseRig(LIVE.camera);
  rig.setWalls(walls0);
  const gestures = createGestures(rig, LIVE.camera);
  const sky = createSky(scene);
  let q = resolveQuality(quality, device);
  const lights = createLighting(scene, { shadowSize: Math.min(q.shadow, BUDGET.shadow) });
  const around = createSurroundings(scene, { device });
  scene.fog = new THREE.Fog('#cfe2f0', 70, 330);
  const lotRoot = new THREE.Group(); lotRoot.name = 'activeLot'; scene.add(lotRoot);
  const objRoot = new THREE.Group(); objRoot.name = 'objects'; scene.add(objRoot);
  // furniture batch: still parts of still objects, merged across the lot by material (one draw per material instead of
  // one per piece); the originals stay in place on a pick-only layer, so taps and states work as before
  const batchRoot = new THREE.Group(); batchRoot.name = 'objectBatch'; scene.add(batchRoot);
  let batchDirty = true;
  const PICK_LAYER = 1;
  const people = M.people.createPeople(scene, { base: LIVE.render.assets, device, levelHeight: LEVEL_H });
  const neighborsRoot = scene.getObjectByName('neighbors');
  const objects = new Map(); // id -> { group, sig, state }
  let lotView = null, lot = null, level = 0, walls = walls0, composer = null, selected = null, w = 1, h = 1;

  // lamps: a small pool of warm point lights moved to the lamp objects nearest the camera's focus at night
  const lamps = [];
  // the furniture module may light its own lamps (setLightBudget); then this pool only serves lamps it does not own
  const ownLamps = typeof M.furniture.setLightBudget === 'function';
  if (ownLamps) M.furniture.setLightBudget(LIVE.render.maxLampLights[device]);
  for (let i = 0; i < (ownLamps ? 0 : LIVE.render.maxLampLights[device]); i++) { const l = new THREE.PointLight('#ffc98a', 0, 7, 1.6); l.castShadow = false; scene.add(l); lamps.push(l); }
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

  const picker = createPicker({ camera, canvas, getPeople: () => people, getObjects: () => new Map([...objects].map(([id, o]) => [id, o.group])), getColumns: () => columns, levelHeight: LEVEL_H });
  let columns = []; // neighbors as tap columns (engine pickColumn) for people modules without pickNeighbor

  function resolveQuality(name, dev) { const k = name === 'auto' ? (dev === 'phone' ? 'medium' : 'high') : name; return { name: k, ...LIVE.render.quality[k] }; }
  let gradePass = null; // the grade pass, warmed at golden hour
  function makePost() {
    composer?.dispose?.(); composer = null;
    if (!q.post) return;
    const dpr = renderer.getPixelRatio();
    composer = makeComposer(renderer, scene, camera, Math.floor(w * dpr), Math.floor(h * dpr), { ao: q.ao && BUDGET.ao !== false }, { ...LIVE.render.look });
    gradePass = composer?.passes?.find((p) => p.uniforms?.warm) || null;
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
  // picking: false while a mode (build) owns taps on the canvas
  const view = { canvas, renderer, scene, camera, rig, onTap: null, onLongPress: null, device, picking: true, get lotView() { return lotView; }, levelHeight: LEVEL_H,
    /** Is this Neighbor drawn as a real figure yet (the loading card waits for the household)? */
    figureReady: (id) => !!people.figureOf?.(id) };
  const unbind = bindPointer(canvas, gestures, {
    tap(e) { if (!view.picking) return; view.lastTap = { x: e.clientX, y: e.clientY }; const hit = view.pick(e.clientX, e.clientY); if (hit.kind !== 'none') showRipple(hit); view.onTap?.(hit, e); },
    long(e) { if (!view.picking) return; const hit = view.pick(e.clientX, e.clientY); view.onLongPress?.(hit, e); },
  });

  function showRipple(hit) {
    if (hit.kind === 'ground') { ripple.position.set(hit.x, (hit.level || 0) * LEVEL_H + 0.03, hit.z); rippleT = 0; }
  }

  // ------------------------------------------------------------------ objects
  function objectKey(o) { return `${o.item}|${o.x}|${o.z}|${o.rot}|${o.level || 0}|${o.color || 0}`; }
  let curWorld = null, curNight = 0; // the last world drawn, for objects set between frames
  function itemOf(world, o) { return (world && M.sim?.itemOf?.(world, o)) || M.catalogById[o.item] || M.sim?.SIM_ITEMS?.[o.item] || null; }
  function syncObjects(world, list, night = curNight) {
    const seen = new Set();
    for (const o of list) {
      seen.add(o.id);
      const key = objectKey(o); let rec = objects.get(o.id);
      if (rec && rec.sig !== key) { objRoot.remove(rec.group); M.furniture.forgetFurniture?.(rec.group); disposeGroup(rec.group); rec = null; }
      if (!rec) {
        const item = itemOf(world, o);
        let group = null;
        if (item && !item.virtual) { try { group = M.furniture.buildFurniture(item, { color: o.color || 0, device }); } catch (err) { console.warn('furniture', o.item, err); } }
        if (!group) group = fallbackBox(item);
        const p = objectPlacement(o, item, list, M.catalogById);
        group.position.set(p.x, p.y, p.z); group.rotation.y = p.rotY;
        group.userData.objectId = o.id; group.userData.level = o.level || 0;
        // on phones only furniture of some height casts a shadow (low and small things add draws to the shadow pass)
        const casts = device !== 'phone' || LIVE.render.phoneShadows.furniture;
        group.traverse((m) => { if (m.isMesh) { m.castShadow = casts && m.castShadow !== false; m.receiveShadow = true; } });
        objRoot.add(group); batchDirty = true;
        rec = { group, sig: key, state: '', item };
        objects.set(o.id, rec);
      }
      const vs = visualState(o, rec.item, { night }), st = visualKey(vs);
      if (st !== rec.state) { rec.state = st; batchDirty = true; try { M.furniture.furnitureState?.(rec.group, vs, rec.item); } catch (err) { console.warn('furnitureState', o.item, err); } }
      rec.group.visible = (o.level || 0) <= level;
      // ceiling fixtures: hide the body (meshes only, so the lamp keeps lighting the room) when the walls are not up
      const body = fixtureShown(rec.item, walls);
      if (rec.body !== body) { rec.body = body; rec.group.traverse((m) => { if (m.isMesh) m.visible = body; }); }
    }
    for (const [id, rec] of objects) if (!seen.has(id)) { objRoot.remove(rec.group); M.furniture.forgetFurniture?.(rec.group); disposeGroup(rec.group); objects.delete(id); batchDirty = true; }
    if (batchDirty && LIVE.render.batchFurniture[device]) rebatch();
  }
  // the batch shares one material per finish (maps, roughness, ...) and carries each part's colour in its vertices, so
  // a blue chair and a red one still merge
  const finishes = new Map();
  const uid = (t) => t?.uuid || '';
  function tinted(geo, mat) {
    if (!mat?.isMeshStandardMaterial || mat.vertexColors || geo.attributes.color) return [geo, mat];
    const k = [mat.type, uid(mat.map), uid(mat.normalMap), uid(mat.roughnessMap), uid(mat.metalnessMap), uid(mat.aoMap), uid(mat.emissiveMap), uid(mat.envMap), mat.roughness, mat.metalness, mat.side, mat.flatShading, mat.envMapIntensity, mat.emissive?.getHex(), mat.emissiveIntensity, mat.normalScale?.x, mat.clearcoat ?? '', mat.sheen ?? ''].join('|');
    if (!finishes.has(k)) { const f = mat.clone(); f.color.set(0xffffff); f.vertexColors = true; finishes.set(k, f); }
    const g = geo.clone(), n = g.attributes.position.count, col = new Float32Array(n * 3), c = mat.color;
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return [g, finishes.get(k)];
  }
  /** Rebuild the furniture batch: objects showing a state (on, dirty, broken...) and ceiling fixtures stay unbatched. */
  function rebatch() {
    batchDirty = false;
    for (const c of [...batchRoot.children]) { batchRoot.remove(c); c.geometry.dispose(); }
    const host = new THREE.Group(); // mergeStatic works in its root's space: the scene's
    const meshes = [];
    for (const rec of objects.values()) {
      const still = !rec.state && !rec.item?.ceiling && rec.group.visible;
      const live = still ? new Set(Object.values(rec.group.userData.parts || {}).flat()) : null;
      rec.group.traverse((m) => {
        if (!m.isMesh) return;
        const take = still && m.visible && !m.isInstancedMesh && !live.has(m) && !m.name && !m.userData.tick && !m.material?.transparent;
        if (take) { m.layers.set(PICK_LAYER); meshes.push(m); } else m.layers.set(0);
      });
    }
    // clones placed where the originals are (world space; the batch root sits at the origin)
    for (const m of meshes) { const c = new THREE.Mesh(...tinted(m.geometry, m.material)); c.castShadow = m.castShadow; c.receiveShadow = m.receiveShadow; m.updateWorldMatrix(true, false); c.matrixAutoUpdate = false; c.matrix.copy(m.matrixWorld); host.add(c); }
    mergeStatic(host);
    for (const c of [...host.children]) { host.remove(c); if (c.name === 'merged') batchRoot.add(c); else { const k = new THREE.Mesh(c.geometry.clone().applyMatrix4(c.matrix), c.material); k.castShadow = c.castShadow; k.receiveShadow = c.receiveShadow; batchRoot.add(k); } }
  }
  function fallbackBox(item) {
    const g = new THREE.Group(); const [fw, fd] = item?.footprint || [1, 1];
    if (item?.tags?.includes('puddle')) { // the sim's puddle: a flat, glossy splash
      const m = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), new THREE.MeshStandardMaterial({ color: LIVE.render.puddle, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.7, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.position.set(fw / 2, 0.015, fd / 2); m.receiveShadow = true; m.castShadow = false; g.add(m); return g;
    }
    const m = new THREE.Mesh(new THREE.BoxGeometry(fw * 0.8, item?.height || 0.8, fd * 0.8), new THREE.MeshStandardMaterial({ color: item?.colors?.[0] || '#bbb' }));
    m.position.set(fw / 2, (item?.height || 0.8) / 2, fd / 2); g.add(m); return g;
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
      const L = rec.group.userData.light || {}, [fw, fd] = it?.footprint || [1, 1];
      tmp.set(L.x ?? fw / 2, L.y ?? (it?.height ? it.height * 0.85 : 1.4), L.z ?? fd / 2); rec.group.localToWorld(tmp);
      cands.push({ x: tmp.x, y: tmp.y, z: tmp.z, d: Math.hypot(tmp.x - rig.cur.x, tmp.z - rig.cur.z), color: rec.group.userData.light?.color, on: rec.group.userData.state?.on !== false });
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
        try { lotView = M.lotView.createLotView(lot, { materials: M.materialsFor?.(device) || null, device }); lotRoot.add(lotView.group); animateLotView(lotView.group, M.materialsFor?.(device)); lotView.setWalls?.(walls); lotView.setLevel?.(level); }
        catch (err) { console.warn('lot view', err); }
        lotView?.group.traverse((o) => { if (o.isMesh) { o.receiveShadow = true; if (o.castShadow == null) o.castShadow = true; } });
        const m = LIVE.camera.bounds;
        rig.setBounds({ minX: -m, maxX: lot.w + m, minZ: -m, maxZ: lot.d + m });
      }
      for (const rec of objects.values()) { objRoot.remove(rec.group); disposeGroup(rec.group); } batchDirty = true;
      objects.clear(); syncObjects(curWorld, objs || []);
    },
    /** Rebuild the lot meshes after a build-mode edit. */
    /** The lot changed and its view was already rebuilt (build mode): just remember the new lot. */
    lotChanged(l) { lot = l; },
    refreshLot() { animateLotView(lotView?.group, M.materialsFor?.(device)); lotView?.rebuild?.(lot); lotView?.setWalls?.(walls); lotView?.setLevel?.(level); },
    setObjects(objs) { syncObjects(curWorld, objs); },
    setWalls(m) { walls = m; lotView?.setWalls?.(m); rig.setWalls(m); },
    get walls() { return walls; },
    setLevel(n) { level = n; batchDirty = true; lotView?.setLevel?.(n); for (const rec of objects.values()) rec.group.visible = rec.group.userData.level <= n; },
    get level() { return level; },
    /** Pixels of canvas covered by docked HUD panels (the focus centres in the rest). */
    setInsets(next) { const l = Math.round(next.left || 0), b = Math.round(next.bottom || 0); if (l === insets.left && b === insets.bottom) return; insets = { left: l, bottom: b }; applyInsets(); },
    setQuality(name) { q = resolveQuality(name, device); lights.sun.shadow.mapSize.set(Math.min(q.shadow, BUDGET.shadow), Math.min(q.shadow, BUDGET.shadow)); lights.sun.shadow.map?.dispose(); lights.sun.shadow.map = null; composer?.dispose?.(); composer = null; resize(); makePost(); },
    get quality() { return q.name; },
    pick(x, y) { return picker.pick(x, y, level); },
    pickGround(x, y) { return picker.pickGround(x, y, level); },
    /** The id of the object under a screen point, or null (buy mode's contract). */
    pickObject(x, y) { return picker.pickObject(x, y)?.id ?? null; },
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
      around.setNight(s.night); around.tick?.(performance.now() / 1000);
      if (gradePass) gradePass.uniforms.warm.value = LIVE.render.look.grade.warm + LIVE.render.goldenWarm * goldenOf(hour);
      renderer.toneMappingExposure = LIVE.render.exposure * (1 - s.night * 0.12);
      // the lot and its contents
      lotView?.update?.(camera, dt);
      if (lotView?.setNight) lotView.setNight(s.night);
      curWorld = world; curNight = s.night;
      if (world.objects && lot) syncObjects(world, Object.values(world.objects).filter((o) => o.lot === lot.id), s.night);
      M.furniture.animateFurniture?.(performance.now() / 1000, camera);
      columns = Object.values(world.neighbors || {}).filter((n) => n.pos && !n.away && !n.deceased && (n.at ?? n.lot) === lot?.id).map((n) => ({ id: n.id, x: n.pos.x, y: ((n.pos.level || 0) + (n.pos.rise || 0)) * LEVEL_H, z: n.pos.z, height: n.age === 'child' ? 1.2 : 1.75 }));
      try { people.sync(world, dt); } catch (err) { if (!view._warned) { console.warn('people.sync', err); view._warned = true; } }
      // phones: Neighbors cast no sun shadow (figures are built over time, so look again now and then)
      if (device === 'phone' && !LIVE.render.phoneShadows.neighbors) neighborsRoot?.traverse((o) => { if (o.isMesh) o.castShadow = false; });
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
    dispose() { unbind(); ro.disconnect(); people.dispose?.(); lotView?.dispose?.(); around.dispose(); composer?.dispose?.(); releaseScene(scene); renderer.dispose(); canvas.remove(); },
  });
  return view;
}
