// Buy mode: the catalog panel, thumbnails, placement with a ghost, move / rotate / sell, undo.
//   const buy = openBuyMode(ctx); ... buy.close();
// ctx = { world, lot, objects, view: { scene, camera, renderer, pickGround(cx, cy) -> {x, z} | null,
//         pickObject(cx, cy) -> id | null }, host, funds(), spend(n), refund(n), canPlace?(item, x, z, rot) -> {ok, reason},
//         onObjectsChanged?(objects), level?, device?, newId?() }
// objects is the world's object map ({ id: ObjectInstance }) or an array; buy mode edits it in place and calls
// onObjectsChanged after every change so the view can redraw.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CATEGORIES, BUYABLE, itemById, itemsIn, rotatedFootprint, placeTransform, objectElevation, simpleCanPlace, sellValue,
} from '../content/catalog.js';
import { buildFurniture, ghostOf, colorFor, withEnvIntensity, FURNITURE } from '../render/furniture.js';
import './buy.css';

export const BUY_CONFIG = {
  needs: { hunger: 'Hunger', energy: 'Energy', bladder: 'Bladder', hygiene: 'Hygiene', fun: 'Fun', social: 'Social', comfort: 'Comfort', room: 'Room' },
  needColors: { hunger: '#e07a5f', energy: '#5b8def', bladder: '#d4a72c', hygiene: '#3fb7c9', fun: '#e46fb0', social: '#8b6fd6', comfort: '#7a9e5a', room: '#c9905a' },
  badges: 2, // need badges per card
  tapSlop: 8, // px a press may move and still count as a tap
  dragGhostRadius: 1.2, // m: a touch this close to the ghost drags it instead of the camera
  undoDepth: 40,
  thumb: { size: 160, perFrame: 2, yaw: 0.6, pitch: 0.42, wallPitch: 0.12, fov: 26, env: 0.55 }, // env: environment light on the item
};

// ---------- inline SVG icons (our own, simple strokes) ----------
const P = (d) => `<path d="${d}"/>`;
const ICONS = {
  chair: P('M7 3v9h10V3M6 12h12v3H6zM7 15v6M17 15v6'),
  table: P('M3 8h18v3H3zM5 11v9M19 11v9M9 11v3M15 11v3'),
  bed: P('M3 18V6M3 13h18v5M21 18v-5M6 13v-3h5v3M11 13v-2h10'),
  fridge: P('M6 2h12v20H6zM6 9h12M9 5v2M9 12v3'),
  bath: P('M3 12h18v3a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5zM6 12V5a2 2 0 0 1 4 0M7 20l-1 2M17 20l1 2'),
  tv: P('M3 5h18v12H3zM8 21h8M12 17v4'),
  lamp: P('M8 3h8l3 8H5zM12 11v9M8 21h8'),
  plant: P('M12 21v-9M12 12c0-5 4-8 8-8 0 5-3 8-8 8zM12 14c0-4-3-6-7-6 0 4 3 6 7 6zM8 21h8'),
  guitar: P('M14 10l6-6M18 2l4 4M9.5 9.5a4 4 0 1 0 5 5 3 3 0 0 0-1-4 3 3 0 0 0-4-1zM8 16l2-2'),
  blocks: P('M3 13h8v8H3zM13 13h8v8h-8zM8 3h8v8H8z'),
  door: P('M6 21V3h12v18M3 21h18M15 12v1'),
  rotate: P('M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5'),
  close: P('M6 6l12 12M18 6L6 18'),
  check: P('M4 12l5 5L20 6'),
  undo: P('M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3'),
  move: P('M12 2v20M2 12h20M12 2l-3 3M12 2l3 3M12 22l-3-3M12 22l3-3M2 12l3-3M2 12l3 3M22 12l-3-3M22 12l-3 3'),
  sell: P('M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6'),
  cart: P('M3 4h3l2 11h11l2-8H7M10 20h.01M17 20h.01'),
};
export const icon = (name, cls = '') => `<svg class="bm-ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.cart}</svg>`;

// ---------- thumbnails: rendered once per (item, colour), cached as data URLs ----------
const thumbCache = new Map();
let thumbKit = null; // { renderer, scene, camera, users }

function thumbRenderer(device) {
  if (thumbKit) return thumbKit;
  const size = BUY_CONFIG.thumb.size;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(size, size, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(renderer), 0.04).texture;
  const key = new THREE.DirectionalLight('#fff4e6', 2.2);
  key.position.set(3, 6, 5); key.castShadow = true; key.shadow.mapSize.set(512, 512); key.shadow.radius = 4;
  key.shadow.bias = -0.0005;
  scene.add(key, key.target, new THREE.HemisphereLight('#ffffff', '#d8cfc2', 0.6));
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ opacity: 0.18 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const camera = new THREE.PerspectiveCamera(BUY_CONFIG.thumb.fov, 1, 0.01, 50);
  thumbKit = { renderer, scene, camera, key, ground, device, pm };
  return thumbKit;
}

/** A data URL picture of an item (cached). Needs WebGL; returns '' if it cannot render. */
export function thumbnail(item, color, device = 'desktop') {
  const hex = colorFor(item, color), key = `${item.id}|${hex}`;
  if (thumbCache.has(key)) return thumbCache.get(key);
  let url = '';
  try {
    const k = thumbRenderer(device), T = BUY_CONFIG.thumb;
    const obj = buildFurniture(item, { color: hex, device, animate: false });
    // stand openings and wall items on show: openings face the camera, wall items get a soft backdrop
    const g = new THREE.Group(); g.add(obj);
    k.scene.add(g); g.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    if (item.ceiling) obj.position.y -= box.min.y - 0.02;
    if (item.wallMounted) obj.position.y -= box.min.y - 0.02;
    g.updateMatrixWorld(true);
    box.setFromObject(obj);
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const flat = item.wallMounted || item.opening;
    const yaw = flat ? 0.25 : T.yaw, pitch = item.floorCover ? 0.9 : flat ? T.wallPitch : T.pitch;
    const dist = sphere.radius / Math.sin(THREE.MathUtils.degToRad(T.fov / 2)) * 1.02;
    k.camera.position.set(sphere.center.x + Math.sin(yaw) * Math.cos(pitch) * dist, sphere.center.y + Math.sin(pitch) * dist, sphere.center.z + Math.cos(yaw) * Math.cos(pitch) * dist);
    k.camera.lookAt(sphere.center);
    k.camera.near = dist / 20; k.camera.far = dist * 4; k.camera.updateProjectionMatrix();
    k.key.position.copy(sphere.center).add(new THREE.Vector3(2, 5, 4).multiplyScalar(Math.max(1, sphere.radius)));
    k.key.target.position.copy(sphere.center);
    const sc = k.key.shadow.camera, r = sphere.radius * 1.5; sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 0.1; sc.far = 40; sc.updateProjectionMatrix();
    k.ground.visible = !flat;
    k.renderer.setClearColor(0x000000, 0);
    withEnvIntensity(obj, T.env, () => k.renderer.render(k.scene, k.camera)); // three 0.160 has no scene.environmentIntensity
    url = k.renderer.domElement.toDataURL('image/webp', 0.9);
    k.scene.remove(g);
  } catch (e) {
    url = '';
  }
  thumbCache.set(key, url);
  return url;
}

/** Free the thumbnail renderer (thumbnails stay cached). */
export function releaseThumbnails() {
  if (!thumbKit) return;
  thumbKit.renderer.dispose();
  thumbKit.renderer.forceContextLoss?.();
  thumbKit = null;
}

// ---------- the object list: map or array ----------
const list = (objects) => (Array.isArray(objects) ? objects : Object.values(objects));
function addObject(objects, inst) { if (Array.isArray(objects)) objects.push(inst); else objects[inst.id] = inst; }
function removeObject(objects, id) {
  if (Array.isArray(objects)) { const i = objects.findIndex((o) => o.id === id); if (i >= 0) objects.splice(i, 1); } else delete objects[id];
}
const getObject = (objects, id) => (Array.isArray(objects) ? objects.find((o) => o.id === id) : objects[id]);

const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

/** Open buy mode over the view. Returns { close, select(itemId), state }. */
export function openBuyMode(ctx) {
  const device = ctx.device || (matchMedia('(max-width: 820px)').matches ? 'phone' : 'desktop');
  const objects = ctx.objects;
  const level = ctx.level ?? 0;
  const view = ctx.view;
  const canvas = view.renderer.domElement;
  const S = {
    mode: 'browse', // browse | place | selected
    cat: CATEGORIES.find((c) => !c.buildOnly).id,
    colors: {}, // item id -> chosen swatch index
    item: null, rot: 0, x: 0, z: 0, ok: false, reason: '', moving: null, selected: null,
    undo: [], session: new Set(), seq: 0,
  };

  // ---------- DOM ----------
  const root = el('div', `bm bm-${device}`);
  root.innerHTML = `
    <div class="bm-top">
      <div class="bm-funds" aria-live="polite"></div>
      <button class="bm-btn bm-undo" title="Undo (Ctrl+Z)" aria-label="Undo">${icon('undo')}</button>
      <button class="bm-btn bm-close" title="Close buy mode (Esc)" aria-label="Close buy mode">${icon('close')}</button>
    </div>
    <div class="bm-sheet">
      <div class="bm-tabs" role="tablist"></div>
      <div class="bm-grid" role="list"></div>
    </div>
    <div class="bm-place" hidden>
      <div class="bm-place-info"><span class="bm-place-name"></span><span class="bm-place-reason"></span></div>
      <div class="bm-place-actions">
        <button class="bm-btn bm-rot" title="Rotate (R)" aria-label="Rotate">${icon('rotate')}</button>
        <button class="bm-btn bm-cancel" title="Cancel (Esc)" aria-label="Cancel">${icon('close')}</button>
        <button class="bm-btn bm-ok" title="Place here" aria-label="Place here">${icon('check')}<span class="bm-ok-price"></span></button>
      </div>
    </div>
    <div class="bm-objbar" hidden>
      <div class="bm-obj-name"></div>
      <div class="bm-place-actions">
        <button class="bm-btn bm-move">${icon('move')}<span>Move</span></button>
        <button class="bm-btn bm-orot">${icon('rotate')}<span>Rotate</span></button>
        <button class="bm-btn bm-sell">${icon('sell')}<span class="bm-sell-label">Sell</span></button>
        <button class="bm-btn bm-deselect" aria-label="Done">${icon('close')}</button>
      </div>
    </div>`;
  ctx.host.appendChild(root);
  const $ = (s) => root.querySelector(s);
  const tabs = $('.bm-tabs'), grid = $('.bm-grid');

  for (const c of CATEGORIES.filter((c) => !c.buildOnly)) {
    const b = el('button', 'bm-tab', `${icon(c.icon)}<span>${c.label}</span>`);
    b.setAttribute('role', 'tab'); b.dataset.cat = c.id; b.title = c.label;
    b.onclick = () => { S.cat = c.id; renderTabs(); renderGrid(); };
    tabs.appendChild(b);
  }
  function renderTabs() { for (const b of tabs.children) b.classList.toggle('on', b.dataset.cat === S.cat); }

  // thumbnails are drawn a few per frame so the panel opens at once
  const thumbQueue = [];
  let raf = 0;
  function pumpThumbs() {
    raf = 0;
    for (let i = 0; i < BUY_CONFIG.thumb.perFrame && thumbQueue.length; i++) {
      const { img, item, color } = thumbQueue.shift();
      if (!img.isConnected) { i--; continue; }
      img.src = thumbnail(item, color, device) || '';
      img.classList.add('ready');
    }
    if (thumbQueue.length) raf = requestAnimationFrame(pumpThumbs);
  }
  function queueThumb(img, item, color) {
    const hex = colorFor(item, color), cached = thumbCache.get(`${item.id}|${hex}`);
    if (cached != null) { img.src = cached; img.classList.add('ready'); return; }
    thumbQueue.push({ img, item, color });
    if (!raf) raf = requestAnimationFrame(pumpThumbs);
  }

  function badges(item) {
    const ads = Object.entries(item.ads).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, BUY_CONFIG.badges);
    return ads.map(([k, v]) => `<span class="bm-badge" style="--c:${BUY_CONFIG.needColors[k]}">${BUY_CONFIG.needs[k]} +${v}</span>`).join('');
  }

  function renderGrid() {
    grid.innerHTML = '';
    thumbQueue.length = 0;
    for (const item of itemsIn(S.cat)) {
      const ci = S.colors[item.id] ?? 0;
      const card = el('div', 'bm-card');
      card.setAttribute('role', 'listitem');
      card.tabIndex = 0;
      card.dataset.id = item.id;
      const stats = [item.comfort ? `Comfort ${item.comfort}` : '', item.environment ? `Looks ${item.environment}` : ''].filter(Boolean).join(' · ');
      card.innerHTML = `
        <div class="bm-thumb"><img alt="" draggable="false"></div>
        <div class="bm-card-body">
          <div class="bm-name">${item.name}</div>
          <div class="bm-price">${money(item.price)}</div>
          <div class="bm-badges">${badges(item)}</div>
          ${stats ? `<div class="bm-stats">${stats}</div>` : ''}
          <div class="bm-swatches"></div>
        </div>`;
      card.title = item.description;
      const img = card.querySelector('img');
      queueThumb(img, item, ci);
      const sw = card.querySelector('.bm-swatches');
      item.colors.forEach((c, i) => {
        const d = el('button', `bm-swatch${i === ci ? ' on' : ''}`);
        d.style.setProperty('--c', c); d.setAttribute('aria-label', `Colour ${i + 1}`);
        d.onclick = (e) => { e.stopPropagation(); S.colors[item.id] = i; for (const s of sw.children) s.classList.toggle('on', s === d); queueThumb(img, item, i); if (S.mode === 'place' && S.item === item && !S.moving) startPlace(item); };
        sw.appendChild(d);
      });
      card.classList.toggle('poor', item.price > ctx.funds());
      card.onclick = () => startPlace(item);
      card.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); startPlace(item); } };
      grid.appendChild(card);
    }
  }

  function renderFunds() { $('.bm-funds').textContent = money(ctx.funds()); $('.bm-undo').disabled = !S.undo.length; for (const c of grid.children) { const it = itemById(c.dataset.id); c.classList.toggle('poor', it.price > ctx.funds()); } }

  // ---------- ghost and footprint marker ----------
  const ghostRoot = new THREE.Group(); ghostRoot.name = 'buy:ghost';
  const markMat = { ok: new THREE.MeshBasicMaterial({ color: FURNITURE.ghost.ok, transparent: true, opacity: 0.35, depthWrite: false }), bad: new THREE.MeshBasicMaterial({ color: FURNITURE.ghost.bad, transparent: true, opacity: 0.35, depthWrite: false }) };
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), markMat.ok);
  mark.rotation.x = -Math.PI / 2; mark.renderOrder = 1;
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(1, 1)), new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 }));
  edge.rotation.x = -Math.PI / 2;
  const selMark = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(1, 1)), new THREE.LineBasicMaterial({ color: '#ffd166' }));
  selMark.rotation.x = -Math.PI / 2; selMark.visible = false;
  view.scene.add(ghostRoot, selMark);
  let ghost = null;

  function colorIndexFor(item) { return S.moving ? S.moving.color ?? 0 : S.colors[item.id] ?? 0; }

  function check(item, x, z, rot) {
    if (!S.moving && item.price > ctx.funds()) return { ok: false, reason: 'Not enough money' };
    const r = ctx.canPlace ? ctx.canPlace(item, x, z, rot, level) : simpleCanPlace(ctx.lot, objects, item, x, z, rot, level);
    return r || { ok: false, reason: '' };
  }

  function updateGhost() {
    const item = S.item; if (!item) return;
    const res = check(item, S.x, S.z, S.rot);
    S.ok = res.ok; S.reason = res.ok ? '' : res.reason;
    const t = placeTransform(item, S.x, S.z, S.rot);
    const y = objectElevation(item, { id: '_ghost', x: S.x, z: S.z, rot: S.rot, level }, objects) + (level * (ctx.levelHeight ?? 0));
    ghost.position.set(t.px, y, t.pz); ghost.rotation.y = t.ry;
    ghostOf(ghost, S.ok);
    const [w, d] = rotatedFootprint(item, S.rot);
    for (const m of [mark, edge]) { m.position.set(S.x + w / 2, 0.012 + y * (item.onSurface ? 1 : 0) + level * (ctx.levelHeight ?? 0), S.z + d / 2); m.scale.set(w, d, 1); }
    mark.material = S.ok ? markMat.ok : markMat.bad;
    $('.bm-place-reason').textContent = S.reason;
    $('.bm-ok').disabled = !S.ok;
    $('.bm-ok-price').textContent = S.moving ? 'Move' : money(item.price);
  }

  function startPlace(item, moving = null) {
    clearSelection();
    S.mode = 'place'; S.item = item; S.moving = moving;
    if (!moving) S.rot = S.rot || 0;
    if (ghost) ghostRoot.remove(ghost);
    ghost = buildFurniture(item, { color: colorIndexFor(item), device, animate: false });
    ghostRoot.add(ghost, mark, edge);
    if (moving) { S.x = moving.x; S.z = moving.z; S.rot = moving.rot || 0; }
    else {
      // start in the middle of the screen
      const r = canvas.getBoundingClientRect();
      const g = view.pickGround(r.left + r.width / 2, r.top + r.height * (device === 'phone' ? 0.4 : 0.5));
      if (g) centreOn(g.x, g.z);
      nearestFree();
    }
    root.classList.add('placing');
    $('.bm-place').hidden = false;
    $('.bm-place-name').textContent = moving ? `Moving ${item.name}` : item.name;
    for (const c of grid.children) c.classList.toggle('on', c.dataset.id === item.id);
    updateGhost();
  }

  /** Walk outwards from the ghost's tile to the nearest spot where it fits (so a new item starts somewhere useful). */
  function nearestFree(maxR = 8) {
    if (check(S.item, S.x, S.z, S.rot).ok) return;
    const [w, d] = rotatedFootprint(S.item, S.rot), W = ctx.lot?.w ?? 64, D = ctx.lot?.d ?? 64;
    for (let r = 1; r <= maxR; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      const x = S.x + dx, z = S.z + dz;
      if (x < 0 || z < 0 || x + w > W || z + d > D) continue;
      if (check(S.item, x, z, S.rot).ok) { S.x = x; S.z = z; return; }
    }
  }

  function centreOn(gx, gz) {
    const [w, d] = rotatedFootprint(S.item, S.rot);
    const W = ctx.lot?.w ?? Infinity, D = ctx.lot?.d ?? Infinity;
    S.x = Math.max(0, Math.min(W - w, Math.floor(gx - w / 2 + 0.5)));
    S.z = Math.max(0, Math.min(D - d, Math.floor(gz - d / 2 + 0.5)));
  }

  function endPlace(restore = true) {
    if (S.moving && restore) { addObject(objects, S.moving); changed(); }
    S.mode = 'browse'; S.item = null; S.moving = null;
    if (ghost) ghostRoot.remove(ghost);
    ghostRoot.remove(mark, edge);
    ghost = null;
    root.classList.remove('placing');
    $('.bm-place').hidden = true;
    for (const c of grid.children) c.classList.remove('on');
  }

  function newId() {
    if (ctx.newId) return ctx.newId();
    if (ctx.world && Number.isInteger(ctx.world.nextId)) { let id; do { id = `o${ctx.world.nextId++}`; } while (getObject(objects, id)); return id; }
    let id; do { id = `ob${++S.seq}`; } while (getObject(objects, id)); return id;
  }

  function changed() { ctx.onObjectsChanged?.(objects); renderFunds(); }
  function pushUndo(a) { S.undo.push(a); if (S.undo.length > BUY_CONFIG.undoDepth) S.undo.shift(); }

  function place() {
    if (S.mode !== 'place' || !S.ok) { flash(); return; }
    const item = S.item;
    if (S.moving) {
      const before = { ...S.moving }, inst = { ...S.moving, x: S.x, z: S.z, rot: S.rot };
      addObject(objects, inst);
      pushUndo({ kind: 'move', before, after: { ...inst } });
      S.moving = null;
      endPlace(false); changed();
      return;
    }
    const inst = { id: newId(), item: item.id, lot: ctx.lot?.id ?? null, x: S.x, z: S.z, level, rot: S.rot, color: S.colors[item.id] ?? 0, state: { boughtAt: ctx.world?.t ?? 0 } };
    ctx.spend(item.price);
    addObject(objects, inst);
    S.session.add(inst.id);
    pushUndo({ kind: 'buy', inst: { ...inst }, cost: item.price });
    changed();
    updateGhost(); // keep placing copies
  }

  function flash() { root.classList.remove('nope'); void root.offsetWidth; root.classList.add('nope'); }

  function rotate() {
    if (S.mode === 'place') { S.rot = (S.rot + 1) % 4; const [w, d] = rotatedFootprint(S.item, S.rot); const W = ctx.lot?.w ?? Infinity, D = ctx.lot?.d ?? Infinity; S.x = Math.min(S.x, W - w); S.z = Math.min(S.z, D - d); updateGhost(); return; }
    if (S.mode === 'selected') {
      const inst = getObject(objects, S.selected), item = inst && itemById(inst.item); if (!item) return;
      removeObject(objects, inst.id);
      for (let k = 1; k < 4; k++) {
        const rot = ((inst.rot || 0) + k) % 4;
        if (check({ ...item, price: 0 }, inst.x, inst.z, rot).ok) {
          const before = { ...inst }; inst.rot = rot; addObject(objects, inst);
          pushUndo({ kind: 'move', before, after: { ...inst } }); changed(); select(inst.id); return;
        }
      }
      addObject(objects, inst); flash();
    }
  }

  function sell() {
    const inst = getObject(objects, S.selected), item = inst && itemById(inst.item); if (!item) return;
    const value = sellValue(item, inst, { now: ctx.world?.t ?? 0, sessionIds: S.session });
    removeObject(objects, inst.id);
    ctx.refund(value);
    pushUndo({ kind: 'sell', inst: { ...inst }, value });
    clearSelection(); changed();
  }

  function undo() {
    const a = S.undo.pop(); if (!a) return;
    if (S.mode === 'place') endPlace(true);
    clearSelection();
    if (a.kind === 'buy') { removeObject(objects, a.inst.id); ctx.refund(a.cost); S.session.delete(a.inst.id); }
    else if (a.kind === 'sell') { addObject(objects, a.inst); ctx.spend(a.value); }
    else if (a.kind === 'move') { removeObject(objects, a.after.id); addObject(objects, a.before); }
    changed();
  }

  function select(id) {
    const inst = getObject(objects, id), item = inst && itemById(inst.item);
    if (!item) { clearSelection(); return; }
    S.mode = 'selected'; S.selected = id;
    const [w, d] = rotatedFootprint(item, inst.rot || 0);
    selMark.position.set(inst.x + w / 2, 0.02 + (inst.level || 0) * (ctx.levelHeight ?? 0), inst.z + d / 2); selMark.scale.set(w, d, 1); selMark.visible = true;
    $('.bm-objbar').hidden = false;
    $('.bm-obj-name').textContent = item.name;
    $('.bm-sell-label').textContent = `Sell ${money(sellValue(item, inst, { now: ctx.world?.t ?? 0, sessionIds: S.session }))}`;
    root.classList.add('selecting');
  }
  function clearSelection() {
    if (S.mode === 'selected') S.mode = 'browse';
    S.selected = null; selMark.visible = false; $('.bm-objbar').hidden = true; root.classList.remove('selecting');
  }

  // ---------- input ----------
  let down = null; // { id, x, y, drag, moved }
  const near = (gx, gz) => {
    if (!S.item) return false;
    const [w, d] = rotatedFootprint(S.item, S.rot);
    return Math.abs(gx - (S.x + w / 2)) < w / 2 + BUY_CONFIG.dragGhostRadius * 0.5 && Math.abs(gz - (S.z + d / 2)) < d / 2 + BUY_CONFIG.dragGhostRadius * 0.5;
  };
  function onDown(e) {
    if (e.button > 0) return; // right/middle: camera
    down = { id: e.pointerId, x: e.clientX, y: e.clientY, drag: false, moved: false, type: e.pointerType };
    if (S.mode === 'place') {
      const g = view.pickGround(e.clientX, e.clientY);
      if (g && (e.pointerType !== 'mouse' ? near(g.x, g.z) : false)) {
        down.drag = true; down.offX = (S.x) - g.x; down.offZ = S.z - g.z;
        e.stopImmediatePropagation(); e.preventDefault();
        canvas.setPointerCapture?.(e.pointerId);
      }
    }
  }
  function onMove(e) {
    if (down && down.id === e.pointerId && Math.hypot(e.clientX - down.x, e.clientY - down.y) > BUY_CONFIG.tapSlop) down.moved = true;
    if (S.mode !== 'place') return;
    if (down && down.drag) {
      e.stopImmediatePropagation(); e.preventDefault();
      const g = view.pickGround(e.clientX, e.clientY);
      if (g) { const nx = Math.round(g.x + down.offX), nz = Math.round(g.z + down.offZ); if (nx !== S.x || nz !== S.z) { const [w, d] = rotatedFootprint(S.item, S.rot); S.x = Math.max(0, Math.min((ctx.lot?.w ?? 1e9) - w, nx)); S.z = Math.max(0, Math.min((ctx.lot?.d ?? 1e9) - d, nz)); updateGhost(); } }
      return;
    }
    if (e.pointerType === 'mouse' && !down) {
      const g = view.pickGround(e.clientX, e.clientY);
      if (g) { const ox = S.x, oz = S.z; centreOn(g.x, g.z); if (ox !== S.x || oz !== S.z) updateGhost(); }
    }
  }
  function onUp(e) {
    const d = down; down = null;
    if (!d || d.id !== e.pointerId) return;
    if (d.drag) { e.stopImmediatePropagation(); return; }
    if (d.moved) return; // a camera drag
    // a tap / click
    if (S.mode === 'place') {
      const g = view.pickGround(e.clientX, e.clientY);
      if (d.type === 'mouse') { if (g) { centreOn(g.x, g.z); updateGhost(); } place(); }
      else if (g) { if (near(g.x, g.z) && S.ok) place(); else { centreOn(g.x, g.z); updateGhost(); } }
      return;
    }
    const id = view.pickObject(e.clientX, e.clientY);
    if (id && getObject(objects, id)) select(id); else clearSelection();
  }
  function onKey(e) {
    if (e.target && /input|textarea/i.test(e.target.tagName)) return;
    if (e.key === 'r' || e.key === 'R') { rotate(); e.preventDefault(); }
    else if (e.key === 'Escape') { if (S.mode === 'place') endPlace(true); else if (S.mode === 'selected') clearSelection(); else api.close(); }
    else if ((e.key === 'z' || e.key === 'Z') && (e.ctrlKey || e.metaKey)) { undo(); e.preventDefault(); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && S.mode === 'selected') { sell(); e.preventDefault(); }
    else if (e.key === 'm' && S.mode === 'selected') startMove();
    else if (e.key === 'Enter' && S.mode === 'place') place();
  }
  function startMove() {
    const inst = getObject(objects, S.selected), item = inst && itemById(inst.item); if (!item) return;
    removeObject(objects, inst.id); changed();
    startPlace(item, inst);
  }
  canvas.addEventListener('pointerdown', onDown, true);
  canvas.addEventListener('pointermove', onMove, true);
  canvas.addEventListener('pointerup', onUp, true);
  addEventListener('keydown', onKey);
  // keep the camera from also panning while the ghost is dragged on touch
  const blockTouch = (e) => { if (down && down.drag) e.preventDefault(); };
  canvas.addEventListener('touchmove', blockTouch, { passive: false });

  $('.bm-rot').onclick = rotate;
  $('.bm-cancel').onclick = () => endPlace(true);
  $('.bm-ok').onclick = place;
  $('.bm-undo').onclick = undo;
  $('.bm-close').onclick = () => api.close();
  $('.bm-move').onclick = startMove;
  $('.bm-orot').onclick = rotate;
  $('.bm-sell').onclick = sell;
  $('.bm-deselect').onclick = clearSelection;

  renderTabs(); renderGrid(); renderFunds();

  const api = {
    state: S,
    select: (itemId) => { const it = itemById(itemId); if (it) { if (it.category !== S.cat) { S.cat = it.category; renderTabs(); renderGrid(); } startPlace(it); } },
    selectObject: select,
    place, rotate, undo, sell,
    moveTo(x, z) { if (S.mode === 'place') { S.x = x; S.z = z; updateGhost(); } },
    close() {
      if (S.mode === 'place') endPlace(true);
      clearSelection();
      cancelAnimationFrame(raf);
      canvas.removeEventListener('pointerdown', onDown, true);
      canvas.removeEventListener('pointermove', onMove, true);
      canvas.removeEventListener('pointerup', onUp, true);
      canvas.removeEventListener('touchmove', blockTouch);
      removeEventListener('keydown', onKey);
      view.scene.remove(ghostRoot, selMark);
      root.remove();
      releaseThumbnails();
      ctx.onClose?.();
    },
  };
  return api;
}

export { BUYABLE };
