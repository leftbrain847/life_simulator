// Build mode: walls, rooms, erase, doors and windows, floors, wall paint, stairs, roof, demolish, undo/redo, with a
// cost preview and a funds check. Phone first (one finger draws, two fingers move the camera), desktop adds hover
// previews and keyboard shortcuts.
//
// openBuildMode(ctx) -> { close() }
//   ctx = { world, lot, view: { scene, camera, renderer, pickGround(x, y), setLevel?(n), setWalls?(m) }, host,
//           funds(): number, spend(n): boolean (n < 0 refunds), onLotChanged(lot),
//           lotView? (createLotView() result; else view.lotView is used), catalog? }
// Every edit is a pure lot function (src/lot); history keeps { before, after, net } so undo restores the old Lot and
// refunds exactly what was charged.
import * as THREE from 'three';
import {
  LOT, WALL_MATERIALS, FLOOR_MATERIALS, LotError, checkWall, addWall, addRoomWalls, eraseWalls, removeWall, addOpening,
  removeOpening, checkOpening, paintWall, paintWalls, setFloors, addStairs, checkStairs, removeStairs, stairsRect, setRoof,
  editCost, canPlace, listObjects, projectOnWall, wallLen, unitsOf, roomAt, roomWallSides, openingSpan, itemOf,
  openingPrice, stairsPrice,
} from '../lot/index.js';

/** The objects standing on this lot (world.objects is a map or an array). */
const listObjectsForLot = (world, lot) => listObjects(world?.objects).filter((o) => !o.lot || o.lot === lot.id);

export const BUILD_UI = {
  snapOpening: LOT.openingSnap,
  wallPickRange: 0.8, // metres from a wall that still counts as "on" it (ground picks)
  dragStart: 6, // px a pointer must move before a tap becomes a drag
  ghostOk: '#47c27a', ghostBad: '#e2574c', ghostErase: '#e2574c',
  labelOffset: 70, // px above the finger
  doors: ['door_basic', 'door_glass', 'door_double'],
  windows: ['window_basic', 'window_wide', 'window_tall'],
  names: {
    door_basic: 'Door', door_glass: 'Glass door', door_double: 'French doors',
    window_basic: 'Window', window_wide: 'Wide window', window_tall: 'Tall window',
    gable: 'Gable', hip: 'Hip', flat: 'Flat',
  },
};

const ICONS = {
  wall: '<path d="M3 17h18M3 13h18M3 9h18M8 9v4M14 13v4M17 9v4M6 13v4M12 9v4" />',
  room: '<rect x="4" y="5" width="16" height="14" rx="1"/><path d="M4 9h16"/>',
  erase: '<path d="M4 18h8M7 14l7-9 5 4-7 9H8z"/>',
  door: '<path d="M6 21V4h10v17M4 21h16"/><circle cx="13.5" cy="13" r="1"/>',
  window: '<rect x="5" y="4" width="14" height="16" rx="1"/><path d="M12 4v16M5 12h14"/>',
  floor: '<path d="M3 15l9-5 9 5-9 5z"/><path d="M7.5 12.5l9 5M12 10l4.5 2.5"/>',
  paint: '<path d="M5 4h12v5H5zM17 6.5h2v5h-7v3"/><rect x="10.5" y="14.5" width="3" height="6" rx="1"/>',
  stairs: '<path d="M4 20h4v-4h4v-4h4V8h4V4"/>',
  roof: '<path d="M3 12l9-7 9 7M6 10v9h12v-9"/>',
  demolish: '<path d="M14 4l6 6-3 3-6-6zM11 7L4 20M8 14l3 3"/>',
  undo: '<path d="M9 7L4 12l5 5M4 12h11a5 5 0 010 10h-3"/>',
  redo: '<path d="M15 7l5 5-5 5M20 12H9a5 5 0 000 10h3"/>',
  rotate: '<path d="M20 11a8 8 0 10-2.3 5.7M20 5v6h-6"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  up: '<path d="M4 20V8l8-4 8 4v12z"/>',
  cut: '<path d="M4 20V12l8-4 8 4v8z"/>',
  down: '<path d="M4 20v-4h16v4z"/>',
};
const svg = (k) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]}</svg>`;
const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`;

const TOOLS = [
  { id: 'wall', label: 'Wall', key: 'w' },
  { id: 'room', label: 'Room', key: 'r' },
  { id: 'erase', label: 'Erase', key: 'e' },
  { id: 'door', label: 'Door', key: 'd' },
  { id: 'window', label: 'Window', key: 'n' },
  { id: 'floor', label: 'Floor', key: 'f' },
  { id: 'paint', label: 'Paint', key: 'p' },
  { id: 'stairs', label: 'Stairs', key: 's' },
  { id: 'roof', label: 'Roof', key: 't' },
  { id: 'demolish', label: 'Demolish', key: 'x' },
];

export function openBuildMode(ctx) {
  const { view, host } = ctx;
  const lotView = ctx.lotView || view.lotView || null;
  const canvas = view.renderer.domElement;
  const catalog = ctx.catalog;
  let lot = ctx.lot;
  const history = [];
  let future = [];
  const state = {
    tool: 'wall', level: lotView?.level ?? 0,
    door: 'door_basic', window: 'window_basic',
    floor: 'oak_planks', floorMode: 'drag',
    paint: 'paint_sage', paintMode: 'side',
    stairsRot: 0,
    walls: lotView?.mode || 'cutaway',
  };
  const objects = () => listObjectsForLot(ctx.world, lot);

  // ------------------------------------------------------------------ DOM
  const root = document.createElement('div');
  root.className = 'nb-build';
  root.innerHTML = `
    <div class="nb-build__status" role="status" aria-live="polite"></div>
    <div class="nb-build__sheet">
      <div class="nb-build__opts"></div>
      <div class="nb-build__row">
        <div class="nb-build__hist">
          <button class="nb-build__btn" data-act="undo" title="Undo (Ctrl+Z)" aria-label="Undo">${svg('undo')}</button>
          <button class="nb-build__btn" data-act="redo" title="Redo (Ctrl+Y)" aria-label="Redo">${svg('redo')}</button>
        </div>
        <div class="nb-build__tools" role="toolbar" aria-label="Build tools"></div>
        <div class="nb-build__view">
          <button class="nb-build__btn nb-build__lvl" data-act="level" title="Switch floor (Page Up/Down)"></button>
          <button class="nb-build__btn" data-act="walls" title="Walls up / cutaway / down (Tab)"></button>
        </div>
      </div>
    </div>
    <div class="nb-build__label" hidden></div>`;
  host.appendChild(root);
  const $ = (s) => root.querySelector(s);
  const statusEl = $('.nb-build__status'), optsEl = $('.nb-build__opts'), toolsEl = $('.nb-build__tools'), labelEl = $('.nb-build__label');
  for (const t of TOOLS) {
    const b = document.createElement('button');
    b.className = 'nb-build__tool';
    b.dataset.tool = t.id;
    b.title = `${t.label} (${t.key.toUpperCase()})`;
    b.innerHTML = `${svg(t.id)}<span>${t.label}</span>`;
    b.onclick = () => setTool(t.id);
    toolsEl.appendChild(b);
  }
  root.querySelector('[data-act=undo]').onclick = () => undo();
  root.querySelector('[data-act=redo]').onclick = () => redo();
  root.querySelector('[data-act=level]').onclick = () => setLevel(state.level + 1 >= LOT.maxLevels ? 0 : state.level + 1);
  root.querySelector('[data-act=walls]').onclick = () => setWalls(state.walls === 'up' ? 'cutaway' : state.walls === 'cutaway' ? 'down' : 'up');

  let statusTimer = 0;
  function status(text, kind = '') {
    statusEl.textContent = text || '';
    statusEl.className = `nb-build__status${kind ? ` is-${kind}` : ''}`;
    clearTimeout(statusTimer);
    if (text && kind === 'error') statusTimer = setTimeout(() => status(hint()), 2600);
  }
  function hint() {
    const fund = `Funds ${money(ctx.funds())}`;
    const h = {
      wall: 'Drag to draw a wall', room: 'Drag a rectangle to build a room', erase: 'Drag along walls to erase, tap a wall to remove it',
      door: 'Tap a wall to add a door', window: 'Tap a wall to add a window', floor: state.floorMode === 'room' ? 'Tap a room to floor it' : 'Tap or drag to lay floor',
      paint: state.paintMode === 'room' ? 'Tap inside a room to paint its walls' : 'Tap a wall side to paint it', stairs: 'Tap to place stairs to the floor above',
      roof: 'Pick a roof style and colour', demolish: 'Tap a door, window, wall, stairs or floor to remove it',
    }[state.tool];
    return `${h} · ${fund}`;
  }
  function label(text, x, y, bad) {
    if (!text) { labelEl.hidden = true; return; }
    labelEl.hidden = false;
    labelEl.textContent = text;
    labelEl.classList.toggle('is-bad', !!bad);
    const r = root.getBoundingClientRect();
    labelEl.style.left = `${x - r.left}px`;
    labelEl.style.top = `${y - r.top - BUILD_UI.labelOffset}px`;
  }

  function renderOpts() {
    const o = [];
    const chip = (act, val, text, on, extra = '') => `<button class="nb-build__chip${on ? ' is-on' : ''}" data-${act}="${val}" ${extra}>${text}</button>`;
    const sw = (act, m, on) => `<button class="nb-build__swatch${on ? ' is-on' : ''}" data-${act}="${m.id}" title="${m.name} (${money(m.price)})" aria-label="${m.name}" data-sw="${m.color}"></button>`;
    if (state.tool === 'door') o.push(...BUILD_UI.doors.map((d) => chip('door', d, `${BUILD_UI.names[d]} <em>${money(openingPrice(d, catalog))}</em>`, state.door === d)));
    if (state.tool === 'window') o.push(...BUILD_UI.windows.map((d) => chip('window', d, `${BUILD_UI.names[d]} <em>${money(openingPrice(d, catalog))}</em>`, state.window === d)));
    if (state.tool === 'floor') {
      o.push(chip('fmode', 'drag', 'Tiles', state.floorMode === 'drag'), chip('fmode', 'room', 'Whole room', state.floorMode === 'room'), '<span class="nb-build__sep"></span>');
      o.push(...FLOOR_MATERIALS.map((m) => sw('floor', m, state.floor === m.id)));
    }
    if (state.tool === 'paint') {
      o.push(chip('pmode', 'side', 'One side', state.paintMode === 'side'), chip('pmode', 'room', 'Whole room', state.paintMode === 'room'), '<span class="nb-build__sep"></span>');
      o.push(...WALL_MATERIALS.map((m) => sw('paint', m, state.paint === m.id)));
    }
    if (state.tool === 'stairs') o.push(`<button class="nb-build__chip" data-rot="1">${svg('rotate')} Turn</button>`, `<span class="nb-build__note">Straight stairs ${money(stairsPrice('stairs_straight', catalog))}</span>`);
    if (state.tool === 'roof') {
      o.push(...LOT.roof.styles.map((s) => chip('roofstyle', s, BUILD_UI.names[s], lot.roof?.style === s)), '<span class="nb-build__sep"></span>');
      o.push(...LOT.roof.colors.map((c) => `<button class="nb-build__swatch${lot.roof?.color === c ? ' is-on' : ''}" data-roofcolor="${c}" aria-label="Roof colour ${c}" data-sw="${c}"></button>`));
    }
    optsEl.innerHTML = o.join('');
    // swatch colours through CSSOM, not inline style attributes (a strict CSP forbids those)
    optsEl.querySelectorAll('[data-sw]').forEach((b) => b.style.setProperty('--sw', b.dataset.sw));
    optsEl.hidden = !o.length;
    optsEl.querySelectorAll('button').forEach((b) => {
      b.onclick = () => {
        const d = b.dataset;
        if (d.door) state.door = d.door;
        if (d.window) state.window = d.window;
        if (d.fmode) state.floorMode = d.fmode;
        if (d.floor) state.floor = d.floor;
        if (d.pmode) state.paintMode = d.pmode;
        if (d.paint) state.paint = d.paint;
        if (d.rot) state.stairsRot = (state.stairsRot + 1) % 4;
        if (d.roofstyle) commit(() => setRoof(lot, { style: d.roofstyle }), 'Roof restyled');
        if (d.roofcolor) commit(() => setRoof(lot, { color: d.roofcolor }), 'Roof recoloured');
        renderOpts();
        status(hint());
      };
    });
  }
  function renderBar() {
    toolsEl.querySelectorAll('.nb-build__tool').forEach((b) => { b.classList.toggle('is-on', b.dataset.tool === state.tool); b.setAttribute('aria-pressed', b.dataset.tool === state.tool); });
    root.querySelector('[data-act=undo]').disabled = !history.length;
    root.querySelector('[data-act=redo]').disabled = !future.length;
    root.querySelector('[data-act=level]').innerHTML = `<span>Floor ${state.level + 1}</span>`;
    root.querySelector('[data-act=walls]').innerHTML = svg(state.walls === 'up' ? 'up' : state.walls === 'down' ? 'down' : 'cut');
  }
  function setTool(id) { state.tool = id; clearGhost(); renderOpts(); renderBar(); status(hint()); }
  function setLevel(n) {
    if (n > 0 && !lot.levels[n - 1]?.walls.length) { status('Build a room downstairs first', 'error'); return; }
    state.level = n;
    if (view.setLevel) view.setLevel(n); else lotView?.setLevel(n);
    renderBar(); status(hint());
  }
  function setWalls(m) {
    state.walls = m;
    if (view.setWalls) view.setWalls(m); else lotView?.setWalls(m);
    renderBar();
  }

  // ------------------------------------------------------------------ edits, money, history
  /** Validate an edit against funds and furniture, charge, record, publish. */
  function commit(make, okText) {
    let after;
    try { after = make(); } catch (e) { if (e instanceof LotError) { status(e.reason, 'error'); return false; } throw e; }
    if (!after || after === lot) return false;
    const blocked = furnitureConflict(lot, after);
    if (blocked) { status(blocked, 'error'); return false; }
    const { net } = editCost(lot, after, catalog);
    if (net > 0 && net > ctx.funds()) { status(`Not enough money: ${money(net)} needed`, 'error'); return false; }
    if (net !== 0 && !ctx.spend(net)) { status(`Not enough money: ${money(net)} needed`, 'error'); return false; }
    history.push({ before: lot, after, net });
    future = [];
    publish(after);
    status(`${okText}${net > 0 ? ` · ${money(net)}` : net < 0 ? ` · ${money(-net)} back` : ''}`, 'ok');
    return true;
  }
  function publish(next) {
    lot = next;
    lotView?.rebuild(lot);
    ctx.onLotChanged?.(lot);
    renderBar();
    if (state.tool === 'roof') renderOpts();
  }
  function undo() {
    const h = history.pop();
    if (!h) return;
    if (h.net) ctx.spend(-h.net);
    future.push(h);
    publish(h.before);
    status(`Undone${h.net > 0 ? ` · ${money(h.net)} back` : ''}`);
  }
  function redo() {
    const h = future.pop();
    if (!h) return;
    if (h.net > 0 && (h.net > ctx.funds() || !ctx.spend(h.net))) { future.push(h); status(`Not enough money: ${money(h.net)} needed`, 'error'); return; }
    if (h.net < 0) ctx.spend(h.net);
    history.push(h);
    publish(h.after);
    status('Redone');
  }
  /** An edit may not leave furniture somewhere it could not be placed (walls through it, doors blocked, no floor). */
  function furnitureConflict(before, after) {
    for (const o of objects()) {
      const ok0 = canPlace(before, objects(), o.item, o.x, o.z, o.rot, o.level || 0, { ignore: o.id, catalog }).ok;
      if (!ok0) continue;
      const r = canPlace(after, objects(), o.item, o.x, o.z, o.rot, o.level || 0, { ignore: o.id, catalog });
      if (!r.ok) return `${itemOf(o.item, catalog)?.name || o.item} is in the way`;
    }
    return null;
  }

  // ------------------------------------------------------------------ ghosts (lot-local, drawn over the lot)
  const ghostRoot = new THREE.Group();
  ghostRoot.name = 'build-ghosts';
  ghostRoot.renderOrder = 10;
  (lotView?.group || view.scene).add(ghostRoot);
  const ghostMat = (c, o = 0.45) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false });
  const gm = { ok: ghostMat(BUILD_UI.ghostOk), bad: ghostMat(BUILD_UI.ghostBad), okFloor: ghostMat(BUILD_UI.ghostOk, 0.35), badFloor: ghostMat(BUILD_UI.ghostBad, 0.35), swatch: ghostMat('#fff', 0.85) };
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const cursor = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.2, 24), ghostMat('#ffffff', 0.9));
  cursor.rotation.x = -Math.PI / 2;
  cursor.visible = false;
  ghostRoot.add(cursor);
  function clearGhost() {
    for (const c of [...ghostRoot.children]) if (c !== cursor) { ghostRoot.remove(c); if (c.userData.ownGeo) c.geometry.dispose(); }
    label(null);
  }
  const baseY = () => state.level * LOT.levelHeight;
  function ghostSeg(x0, z0, x1, z1, mat, h = LOT.wall.height, t = LOT.wall.thickness + 0.04) {
    const L = Math.hypot(x1 - x0, z1 - z0);
    if (L < 1e-6) return;
    const m = new THREE.Mesh(unitBox, mat);
    m.scale.set(L, h, t);
    m.position.set((x0 + x1) / 2, baseY() + h / 2, (z0 + z1) / 2);
    m.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
    ghostRoot.add(m);
  }
  function ghostTile(x, z, mat) {
    const m = new THREE.Mesh(unitBox, mat);
    m.scale.set(0.96, 0.03, 0.96);
    m.position.set(x + 0.5, baseY() + 0.04, z + 0.5);
    ghostRoot.add(m);
  }
  function ghostRect(x0, z0, x1, z1, h, mat) {
    const m = new THREE.Mesh(unitBox, mat);
    m.scale.set(x1 - x0, h, z1 - z0);
    m.position.set((x0 + x1) / 2, baseY() + h / 2, (z0 + z1) / 2);
    ghostRoot.add(m);
  }

  // ------------------------------------------------------------------ picking (lot-local)
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function rayAt(cx, cy) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, view.camera);
    return ray;
  }
  /** Point on this floor's plane under the pointer, in lot coordinates. */
  function groundAt(cx, cy) {
    const grp = lotView?.group;
    if (view.camera) {
      const r = rayAt(cx, cy);
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -baseY());
      if (grp) plane.applyMatrix4(grp.matrixWorld);
      const hit = r.ray.intersectPlane(plane, new THREE.Vector3());
      if (!hit) return null;
      if (grp) grp.worldToLocal(hit);
      return { x: hit.x, z: hit.z };
    }
    const p = view.pickGround?.(cx, cy);
    return p ? { x: p.x, z: p.z } : null;
  }
  const inLot = (p) => p && p.x >= 0 && p.z >= 0 && p.x <= lot.w && p.z <= lot.d;
  const snapPt = (p) => ({ x: Math.max(0, Math.min(lot.w, Math.round(p.x))), z: Math.max(0, Math.min(lot.d, Math.round(p.z))) });
  /** From a start grid point toward p: straight or 45 degrees, whole steps. */
  function snapDir(a, p) {
    const dx = p.x - a.x, dz = p.z - a.z;
    const ang = Math.round(Math.atan2(dz, dx) / (Math.PI / 4)) * (Math.PI / 4);
    const ux = Math.round(Math.cos(ang)), uz = Math.round(Math.sin(ang));
    const proj = dx * ux + dz * uz;
    let n = Math.max(0, Math.round(ux && uz ? proj / 2 : proj));
    // clamp inside the lot
    while (n > 0 && (a.x + ux * n < 0 || a.x + ux * n > lot.w || a.z + uz * n < 0 || a.z + uz * n > lot.d)) n--;
    return { x: a.x + ux * n, z: a.z + uz * n };
  }
  const walls = () => lot.levels[state.level]?.walls || [];
  /** The wall under the pointer: raycast the wall meshes, else the nearest wall to the floor point. */
  function wallAt(cx, cy, p) {
    if (lotView?.pickWall && view.camera) {
      const hit = lotView.pickWall(rayAt(cx, cy));
      if (hit && hit.level === state.level) {
        const w = walls().find((x) => x.id === hit.wallId);
        if (w) return { wall: w, ...projectOnWall(w, hit.point.x, hit.point.z), side: hit.side, viaRay: true };
      }
    }
    if (!p) return null;
    let best = null;
    for (const w of walls()) {
      const pr = projectOnWall(w, p.x, p.z);
      if (pr.dist < BUILD_UI.wallPickRange && (!best || pr.dist < best.dist)) best = { wall: w, ...pr };
    }
    if (best) {
      // the side facing the camera
      const cam = view.camera?.position;
      if (cam) {
        const loc = lotView?.group ? lotView.group.worldToLocal(cam.clone()) : cam;
        best.side = projectOnWall(best.wall, loc.x, loc.z).side;
      }
    }
    return best;
  }

  // ------------------------------------------------------------------ tool previews and actions
  let drag = null; // { id, start: {x,z} grid/raw, startPx, moved }
  function preview(cx, cy, active) {
    clearGhost();
    const p = groundAt(cx, cy);
    cursor.visible = !!p && inLot(p) && ['wall', 'room', 'erase'].includes(state.tool);
    if (cursor.visible) { const s = snapPt(p); cursor.position.set(s.x, baseY() + 0.05, s.z); }
    if (!p) return null;
    const t = state.tool;
    if (t === 'wall' || t === 'erase') {
      if (!active) return null;
      const a = drag.start, b = snapDir(a, p);
      if (a.x === b.x && a.z === b.z) return null;
      if (t === 'wall') {
        const chk = checkWall(lot, state.level, a.x, a.z, b.x, b.z);
        const cost = Math.round(chk.length * LOT.costs.wallPerMetre);
        const bad = !chk.ok || cost > ctx.funds();
        ghostSeg(a.x, a.z, b.x, b.z, bad ? gm.bad : gm.ok);
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        label(chk.ok ? `${fmtLen(len)} · ${money(cost)}` : chk.reason, cx, cy, bad);
        return { a, b, ok: chk.ok && !bad };
      }
      for (const u of unitsOf(a.x, a.z, b.x, b.z)) ghostSeg(u.x0, u.z0, u.x1, u.z1, gm.bad, LOT.wall.height + 0.05, LOT.wall.thickness + 0.08);
      label(`Erase ${fmtLen(Math.hypot(b.x - a.x, b.z - a.z))}`, cx, cy, true);
      return { a, b, ok: true };
    }
    if (t === 'room') {
      if (!active) return null;
      const a = drag.start, b = snapPt(p);
      if (a.x === b.x || a.z === b.z) return null;
      const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), z0 = Math.min(a.z, b.z), z1 = Math.max(a.z, b.z);
      let after = null, reason = '';
      try { after = addRoomWalls(lot, state.level, x0, z0, x1, z1); } catch (e) { reason = e.reason || e.message; }
      const net = after ? editCost(lot, after, catalog).net : 0;
      const bad = !after || net > ctx.funds();
      for (const [ax, az, bx, bz] of [[x0, z0, x1, z0], [x1, z0, x1, z1], [x0, z1, x1, z1], [x0, z0, x0, z1]]) ghostSeg(ax, az, bx, bz, bad ? gm.bad : gm.ok);
      label(after ? `${x1 - x0} × ${z1 - z0} m · ${money(net)}` : reason, cx, cy, bad);
      return { x0, z0, x1, z1, ok: !bad };
    }
    if (t === 'door' || t === 'window') {
      const item = t === 'door' ? state.door : state.window;
      const hit = wallAt(cx, cy, p);
      if (!hit) { label(null); return null; }
      const spec = LOT.openings[item];
      const L = wallLen(hit.wall);
      let at = Math.round(hit.s / BUILD_UI.snapOpening) * BUILD_UI.snapOpening;
      at = Math.max(spec.width / 2 + LOT.openingMargin, Math.min(L - spec.width / 2 - LOT.openingMargin, at));
      const chk = checkOpening(lot, state.level, hit.wall.id, at, item);
      let reason = chk.reason, ok = chk.ok;
      if (ok) {
        const after = addOpening(lot, state.level, hit.wall.id, at, item);
        const blocked = furnitureConflict(lot, after);
        if (blocked) { ok = false; reason = blocked; }
      }
      const price = openingPrice(item, catalog);
      const bad = !ok || price > ctx.funds();
      const w = hit.wall, L2 = wallLen(w), dx = (w.x1 - w.x0) / L2, dz = (w.z1 - w.z0) / L2;
      const ax = w.x0 + dx * (at - spec.width / 2), az = w.z0 + dz * (at - spec.width / 2), bx = w.x0 + dx * (at + spec.width / 2), bz = w.z0 + dz * (at + spec.width / 2);
      const m = new THREE.Mesh(unitBox, bad ? gm.bad : gm.ok);
      m.scale.set(spec.width, spec.height, LOT.wall.thickness + 0.1);
      m.position.set((ax + bx) / 2, baseY() + spec.sill + spec.height / 2, (az + bz) / 2);
      m.rotation.y = -Math.atan2(dz, dx);
      ghostRoot.add(m);
      label(ok ? `${BUILD_UI.names[item]} · ${money(price)}` : reason, cx, cy, bad);
      return { wall: w.id, at, item, ok: !bad };
    }
    if (t === 'floor') {
      if (state.floorMode === 'room') {
        const room = roomAt(lot, state.level, p.x, p.z);
        if (!room) { label('Tap inside a room', cx, cy, true); return null; }
        const tiles = room.tiles.map((k) => k.split(',').map(Number));
        return floorPreview(tiles, cx, cy);
      }
      const a = active ? drag.startRaw : p;
      const x0 = Math.floor(Math.min(a.x, p.x)), x1 = Math.floor(Math.max(a.x, p.x)), z0 = Math.floor(Math.min(a.z, p.z)), z1 = Math.floor(Math.max(a.z, p.z));
      const tiles = [];
      for (let z = Math.max(0, z0); z <= Math.min(lot.d - 1, z1); z++) for (let x = Math.max(0, x0); x <= Math.min(lot.w - 1, x1); x++) tiles.push([x, z]);
      return floorPreview(tiles, cx, cy);
    }
    if (t === 'paint') {
      if (state.paintMode === 'room') {
        const room = roomAt(lot, state.level, p.x, p.z);
        if (!room) { label('Tap inside a room', cx, cy, true); return null; }
        const sides = roomWallSides(lot, state.level, room.index);
        for (const s of sides) ghostSide(s.wall, s.side);
        const after = paintWalls(lot, state.level, sides, state.paint);
        const net = editCost(lot, after, catalog).net;
        label(`${sides.length} walls · ${money(net)}`, cx, cy, net > ctx.funds());
        return { sides, ok: net <= ctx.funds() };
      }
      const hit = wallAt(cx, cy, p);
      if (!hit) { label(null); return null; }
      ghostSide(hit.wall.id, hit.side);
      const after = paintWall(lot, state.level, hit.wall.id, hit.side, state.paint);
      const net = editCost(lot, after, catalog).net;
      label(`${matName(state.paint)} · ${money(net)}`, cx, cy, net > ctx.funds());
      return { wall: hit.wall.id, side: hit.side, ok: net <= ctx.funds() };
    }
    if (t === 'stairs') {
      const x = Math.floor(p.x), z = Math.floor(p.z);
      const st = { x, z, rot: state.stairsRot, item: 'stairs_straight' };
      // centre the 1 x 4 flight on the pointer
      const R0 = stairsRect(st);
      st.x -= Math.floor((R0.x1 - R0.x0) / 2); st.z -= Math.floor((R0.z1 - R0.z0) / 2);
      const chk = checkStairs(lot, state.level, st.x, st.z, st.rot, 'stairs_straight', objects(), catalog);
      const R = stairsRect(st);
      const price = stairsPrice('stairs_straight', catalog);
      const bad = !chk.ok || price > ctx.funds();
      ghostRect(R.x0 + 0.05, R.z0 + 0.05, R.x1 - 0.05, R.z1 - 0.05, 0.3, bad ? gm.bad : gm.ok);
      // an arrow toward the top
      const top = [[0.5, 0.1], [0.9, 0.5], [0.5, 0.9], [0.1, 0.5]][[0, 1, 2, 3].indexOf(st.rot)];
      const m = new THREE.Mesh(unitBox, gm.swatch);
      m.scale.set(0.25, 0.32, 0.25);
      m.position.set(R.x0 + (R.x1 - R.x0) * top[0], baseY() + 0.2, R.z0 + (R.z1 - R.z0) * top[1]);
      ghostRoot.add(m);
      label(chk.ok ? `Stairs · ${money(price)}` : chk.reason, cx, cy, bad);
      return { ...st, ok: !bad };
    }
    if (t === 'demolish') {
      const target = demolishTarget(cx, cy, p);
      if (!target) { label(null); return null; }
      if (target.kind === 'opening' || target.kind === 'wall') {
        const w = walls().find((x) => x.id === (target.kind === 'wall' ? target.id : target.wall));
        if (target.kind === 'wall') ghostSeg(w.x0, w.z0, w.x1, w.z1, gm.bad, LOT.wall.height + 0.05, LOT.wall.thickness + 0.08);
        else {
          const op = lot.levels[state.level].openings.find((o) => o.id === target.id);
          const [a, b] = openingSpan(op);
          const L2 = wallLen(w), dx = (w.x1 - w.x0) / L2, dz = (w.z1 - w.z0) / L2;
          ghostSeg(w.x0 + dx * a, w.z0 + dz * a, w.x0 + dx * b, w.z0 + dz * b, gm.bad, LOT.wall.height + 0.05, LOT.wall.thickness + 0.12);
        }
      } else if (target.kind === 'stairs') {
        const R = stairsRect(lot.levels[state.level].stairs.find((s) => s.id === target.id));
        ghostRect(R.x0, R.z0, R.x1, R.z1, 0.4, gm.bad);
      } else if (target.kind === 'floor') ghostTile(target.x, target.z, gm.badFloor);
      const after = applyDemolish(target);
      const net = after ? editCost(lot, after, catalog).net : 0;
      label(`${target.label}${net < 0 ? ` · ${money(-net)} back` : ''}`, cx, cy, true);
      return { target, ok: !!after };
    }
    return null;
  }
  function floorPreview(tiles, cx, cy) {
    if (!tiles.length) return null;
    let after = null, reason = '';
    try { after = setFloors(lot, state.level, tiles, state.floor); } catch (e) { reason = e.reason || e.message; }
    const net = after ? editCost(lot, after, catalog).net : 0;
    const bad = !after || net > ctx.funds();
    for (const [x, z] of tiles.slice(0, 900)) ghostTile(x, z, bad ? gm.badFloor : gm.okFloor);
    label(after ? `${tiles.length} tiles · ${money(net)}` : reason, cx, cy, bad);
    return { tiles, ok: !bad };
  }
  function ghostSide(wallId, side) {
    const w = walls().find((x) => x.id === wallId);
    if (!w) return;
    const L = wallLen(w), dx = (w.x1 - w.x0) / L, dz = (w.z1 - w.z0) / L;
    const sg = side === 'a' ? 1 : -1;
    const off = LOT.wall.thickness / 2 + 0.03;
    const nx = -dz * sg * off, nz = dx * sg * off;
    const m = new THREE.Mesh(unitBox, ghostMat(swatchOf(state.paint), 0.75));
    m.userData.ownGeo = false;
    const top = lotView?.mode === 'up' ? LOT.wall.height : Math.min(LOT.wall.height, 0.6);
    m.scale.set(L, top, 0.02);
    m.position.set((w.x0 + w.x1) / 2 + nx, baseY() + top / 2, (w.z0 + w.z1) / 2 + nz);
    m.rotation.y = -Math.atan2(dz, dx);
    ghostRoot.add(m);
  }
  function demolishTarget(cx, cy, p) {
    const lv = lot.levels[state.level];
    if (!lv) return null;
    const hit = wallAt(cx, cy, p);
    if (hit && (hit.viaRay || hit.dist < 0.45)) {
      const op = lv.openings.find((o) => o.wall === hit.wall.id && (() => { const [a, b] = openingSpan(o); return hit.s >= a - 0.1 && hit.s <= b + 0.1; })());
      if (op) return { kind: 'opening', id: op.id, wall: hit.wall.id, label: `Remove ${BUILD_UI.names[op.item] || 'opening'}` };
      return { kind: 'wall', id: hit.wall.id, label: `Remove wall (${fmtLen(wallLen(hit.wall))})` };
    }
    const st = (lv.stairs || []).find((s) => { const R = stairsRect(s); return p.x >= R.x0 && p.x <= R.x1 && p.z >= R.z0 && p.z <= R.z1; });
    if (st) return { kind: 'stairs', id: st.id, label: 'Remove stairs' };
    const x = Math.floor(p.x), z = Math.floor(p.z);
    if (lv.floors[`${x},${z}`]) return { kind: 'floor', x, z, label: 'Remove floor tile' };
    return null;
  }
  function applyDemolish(t) {
    try {
      if (t.kind === 'opening') return removeOpening(lot, state.level, t.id);
      if (t.kind === 'wall') return removeWall(lot, state.level, t.id);
      if (t.kind === 'stairs') return removeStairs(lot, state.level, t.id);
      if (t.kind === 'floor') return setFloors(lot, state.level, [[t.x, t.z]], null);
    } catch { return null; }
    return null;
  }

  function act(pv) {
    if (!pv || !pv.ok) return;
    const t = state.tool, L = state.level;
    if (t === 'wall') commit(() => addWall(lot, L, pv.a.x, pv.a.z, pv.b.x, pv.b.z), 'Wall built');
    else if (t === 'erase') commit(() => eraseWalls(lot, L, pv.a.x, pv.a.z, pv.b.x, pv.b.z), 'Wall erased');
    else if (t === 'room') commit(() => addRoomWalls(lot, L, pv.x0, pv.z0, pv.x1, pv.z1), 'Room built');
    else if (t === 'door' || t === 'window') commit(() => addOpening(lot, L, pv.wall, pv.at, pv.item), `${BUILD_UI.names[pv.item]} added`);
    else if (t === 'floor') commit(() => setFloors(lot, L, pv.tiles, state.floor), 'Floor laid');
    else if (t === 'paint') commit(() => (pv.sides ? paintWalls(lot, L, pv.sides, state.paint) : paintWall(lot, L, pv.wall, pv.side, state.paint)), 'Painted');
    else if (t === 'stairs') commit(() => addStairs(lot, L, pv.x, pv.z, pv.rot, 'stairs_straight', objects(), catalog), 'Stairs built');
    else if (t === 'demolish') commit(() => applyDemolish(pv.target), pv.target.label.replace('Remove', 'Removed'));
  }

  // ------------------------------------------------------------------ pointer and keys
  const pointers = new Map();
  let last = null;
  const dragTools = new Set(['wall', 'room', 'erase', 'floor']);
  function onDown(e) {
    if (e.target !== canvas) return;
    pointers.set(e.pointerId, e);
    if (pointers.size > 1) { drag = null; clearGhost(); return; } // two fingers: the camera's
    if (e.button !== 0 || state.tool === 'roof') return;
    const p = groundAt(e.clientX, e.clientY);
    if (!p) return;
    drag = { id: e.pointerId, start: snapPt(p), startRaw: p, x: e.clientX, y: e.clientY, moved: false };
    last = preview(e.clientX, e.clientY, dragTools.has(state.tool));
  }
  function onMove(e) {
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, e);
    if (drag && drag.id === e.pointerId && pointers.size === 1) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > BUILD_UI.dragStart) drag.moved = true;
      last = preview(e.clientX, e.clientY, dragTools.has(state.tool));
      // a one-finger drag belongs to the tool: keep the camera still
      e.stopImmediatePropagation();
      return;
    }
    if (!drag && e.pointerType === 'mouse' && e.buttons === 0) last = preview(e.clientX, e.clientY, false);
  }
  function onUp(e) {
    pointers.delete(e.pointerId);
    if (!drag || drag.id !== e.pointerId) return;
    const d = drag;
    drag = null;
    if (state.tool === 'erase' && !d.moved) {
      // tap: remove the whole wall
      const p = groundAt(e.clientX, e.clientY);
      const hit = p && wallAt(e.clientX, e.clientY, p);
      if (hit) commit(() => removeWall(lot, state.level, hit.wall.id), 'Wall removed');
    } else if (state.tool === 'wall' || state.tool === 'room' ? d.moved : true) {
      act(last);
    }
    clearGhost();
    if (e.pointerType === 'mouse') last = preview(e.clientX, e.clientY, false);
  }
  function onCancel(e) { pointers.delete(e.pointerId); if (drag?.id === e.pointerId) { drag = null; clearGhost(); } }
  function onLeave() { if (!drag) { clearGhost(); cursor.visible = false; } }
  function onKey(e) {
    if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); redo(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === 'escape') { if (drag) { drag = null; clearGhost(); } else api.close(); return; }
    if (k === 'tab') { e.preventDefault(); setWalls(state.walls === 'up' ? 'cutaway' : state.walls === 'cutaway' ? 'down' : 'up'); return; }
    if (k === 'pageup') { setLevel(Math.min(LOT.maxLevels - 1, state.level + 1)); return; }
    if (k === 'pagedown') { setLevel(Math.max(0, state.level - 1)); return; }
    if (k === ',' || k === '.') { state.stairsRot = (state.stairsRot + (k === '.' ? 1 : 3)) % 4; if (last) last = null; return; }
    const tool = TOOLS.find((t) => t.key === k);
    if (tool) setTool(tool.id);
  }
  canvas.addEventListener('pointerdown', onDown, { capture: true });
  canvas.addEventListener('pointermove', onMove, { capture: true });
  window.addEventListener('pointerup', onUp, { capture: true });
  window.addEventListener('pointercancel', onCancel, { capture: true });
  canvas.addEventListener('pointerleave', onLeave);
  window.addEventListener('keydown', onKey);

  if (lotView && lotView.mode !== state.walls) setWalls(state.walls);
  renderOpts(); renderBar(); status(hint());

  const api = {
    get lot() { return lot; },
    get history() { return history.length; },
    setTool, setLevel, setWalls, undo, redo,
    /** for tests and tools: run a tool gesture at client coordinates */
    _gesture(points) {
      const [a, ...rest] = points;
      const ev = (type, p) => ({ pointerId: 99, button: 0, buttons: type === 'up' ? 0 : 1, pointerType: 'touch', clientX: p[0], clientY: p[1], target: canvas, stopImmediatePropagation() {} });
      onDown(ev('down', a));
      for (const p of rest) onMove(ev('move', p));
      onUp(ev('up', rest[rest.length - 1] || a));
    },
    close() {
      canvas.removeEventListener('pointerdown', onDown, { capture: true });
      canvas.removeEventListener('pointermove', onMove, { capture: true });
      window.removeEventListener('pointerup', onUp, { capture: true });
      window.removeEventListener('pointercancel', onCancel, { capture: true });
      canvas.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('keydown', onKey);
      clearGhost();
      ghostRoot.parent?.remove(ghostRoot);
      cursor.geometry.dispose();
      for (const m of Object.values(gm)) m.dispose();
      root.remove();
      clearTimeout(statusTimer);
    },
  };
  return api;
}

const fmtLen = (m) => `${(Math.round(m * 10) / 10).toString()} m`;
const matName = (id) => WALL_MATERIALS.find((m) => m.id === id)?.name || id;
const swatchOf = (id) => WALL_MATERIALS.find((m) => m.id === id)?.color || '#fff';
