// Boot. Owned by the live-mode integration: screens (title -> neighborhood -> creator -> live) and the game loop
// gluing sim, render and ui. Fixed-step sim at CONFIG.time.speeds, neighbors drawn between steps, pause when the tab
// is hidden, Live / Buy / Build modes, autosave to localStorage.
import './snapshot_boot.js'; // the one-file snapshot's embedded assets (no-op in other builds); must stay first
import './ui/styles.css';
import './ui/build.css'; // build.js leaves its stylesheet to the page
import { CONFIG } from './config.js';
import { LIVE } from './app/config.js';
import * as M from './app/modules.js';
import { createClock, snapshotPositions, interpolated, awayMinutes } from './app/loop.js';
import { coachState } from './app/coach.js';
import { createSaves, memoryStorage, loadSettings, saveSettings } from './app/saves.js';
import { newGame, planOf, moveInNew, onLot, objectsOn, spend, refund, saveMeta, addObjectTo, syncLotObjects } from './app/game.js';
import { createSound } from './app/sound.js';
import { lotPathfinder } from './app/nav.js';
import { keyStep } from './render/camera.js';
import { showTitle, pickSlot } from './ui/title.js';
import { showHood } from './ui/hood.js';
import { createHud } from './ui/hud.js';
import { openPie, pieChoices } from './ui/pie.js';
import { openOptions, DEFAULT_SETTINGS } from './ui/options.js';
import { el, esc } from './ui/dom.js';
import { icon } from './ui/icons.js';
import { portraitSvg } from './ui/portrait.js';
import { eventsFor, pretty, toastPlan } from './ui/format.js';
import { PHONE } from '../vendor/3d_engine/budget.js';
import { showLoading, progressOf } from './ui/loading.js';


const BUILD = import.meta.env.VITE_BUILD;
const app = document.getElementById('app');
app.textContent = '';
document.getElementById('nb-boot')?.remove(); // index.html's loading card: the title takes over from here
// the 3D side (three.js, renderer, furniture, people, buy, build) downloads while the player is on the title screen
const boot3d = { done: 0, total: 1, ui: null, text: '' };
M.load3d((d, t) => { boot3d.done = d; boot3d.total = t; boot3d.ui?.set(progressOf([{ done: d, total: t }]) * 0.9); }).catch((err) => console.error('3D modules', err));
/** Run then() once the 3D side is in, showing the loading card meanwhile. */
function with3d(text, then) {
  if (M.ready3d()) return then();
  const ui = showLoading(overlay, text); boot3d.ui = ui; ui.set(progressOf([{ done: boot3d.done, total: boot3d.total }]) * 0.9);
  M.load3d().then(() => { boot3d.ui = null; ui.close(); then(); }, (err) => { ui.set(0, 'Could not load the game. Check your connection and reload.'); console.error(err); });
}
const store = (() => { try { localStorage.setItem('nb.t', '1'); localStorage.removeItem('nb.t'); return localStorage; } catch { return memoryStorage(); } })();
const saves = createSaves(store);
let settings = loadSettings(store, DEFAULT_SETTINGS);
const sound = createSound(); sound.set(settings);
const device = PHONE ? 'phone' : 'desktop';
const stage = el('div', 'nb-stage nb-hidden'); app.appendChild(stage);
const overlay = el('div', 'nb-overlay'); app.appendChild(overlay);
// the browser only starts audio after a gesture
addEventListener('pointerdown', () => sound.unlock(), { capture: true });
if (import.meta.env.DEV) window.__nb = { M, get G() { return G; }, saves };
else if (/[?&]perf\b/.test(location.search)) window.__nbPerf = { get G() { return G; } }; // tools/perf_live.mjs on a build
console.info(`Neighborhood ${BUILD} · modules:`, M.using);

// ------------------------------------------------------------------ game state
const G = { world: null, app: null, view: null, hud: null, selected: null, mode: 'live', modeHandle: null, lastSpeed: 1, screen: null, pie: null, running: false, seen: new WeakSet(), prev: {}, alpha: 1, keys: new Set(), autosaveAt: 0, hidden: false };
// one clock step per sim tick, so figures are drawn between ticks (the sim's own nb.prev is not reset while standing)
// the sim walks on the lot model's walk grid when there is one (walls, doors, furniture, diagonals)
const pathfinder = typeof M.lotApi.createNav === 'function' ? lotPathfinder(M.lotApi, M.sim) : null;
const clock = createClock({ stepMinutes: M.sim.SIM?.tickMinutes || CONFIG.time.stepMinutes });

function closeScreen() { G.screen?.close?.(); G.screen = null; }

// ------------------------------------------------------------------ title
function toTitle() {
  stopLive(); closeScreen(); stage.classList.add('nb-hidden');
  G.screen = showTitle(overlay, {
    saves, build: BUILD,
    onNew: () => { sound.click('open'); const g = newGame({ sim: M.sim, lotApi: M.lotApi, catalog: M.catalogById, pathfinder }); G.world = g.world; G.app = g.app; toHood(); },
    onContinue: (slot) => loadSlot(slot),
    onLoad: (slot) => loadSlot(slot),
  });
}

// ------------------------------------------------------------------ neighborhood
function toHood(choosing = null) {
  stopLive(); closeScreen(); stage.classList.add('nb-hidden');
  G.screen = showHood(overlay, {
    world: G.world, app: G.app, plan: planOf(G.world, G.app), choosing, startFunds: LIVE.start.funds,
    onBack: () => toTitle(),
    onPlay: (hid) => { sound.click('open'); enterLive(hid); },
    onCreate: () => toCreator(),
    onCancelChoose: () => toHood(),
    onMoveIn: (lotId) => {
      const r = moveInNew(G.world, G.app, M.sim, choosing, lotId);
      if (!r.ok) { flash(r.reason); return; }
      sound.click('money'); enterLive(r.householdId, true);
    },
  });
}

function toCreator() {
  if (!M.creator) { with3d('Opening the creator…', () => { const ui = showLoading(overlay, 'Opening the creator…'); ui.set(0.95); M.loadCreator().then(() => { ui.close(); toCreator(); }, (err) => { ui.close(); console.error('creator', err); flash('The creator could not load.'); }); }); return; }
  closeScreen();
  const host = el('div', 'nb-creator-host'); host.style.cssText = 'position:absolute;inset:0;z-index:40'; overlay.appendChild(host);
  let h = null;
  try {
    h = M.creator.openCreator(host, {
      household: null,
      onDone: (init) => { host.remove(); const hh = normaliseHousehold(init); if (!hh.members.length) return toHood(); toHood(hh); },
      onCancel: () => { host.remove(); toHood(); },
    });
  } catch (err) { console.error('creator', err); host.remove(); toHood(); return; }
  G.screen = { close: () => { h?.close?.(); host.remove(); } };
}
/** The creator may hand back { name, members } or { household: {...}, members } or a bare array of members. */
function normaliseHousehold(init) {
  if (Array.isArray(init)) return { name: init[0]?.last || 'New', members: init };
  const members = init?.members || init?.household?.members || [];
  return { name: init?.name || init?.household?.name || members[0]?.last || 'New', members, funds: init?.funds };
}

// ------------------------------------------------------------------ live mode
function enterLive(hid, fresh = false) {
  if (!M.ready3d()) { with3d('Loading the neighborhood…', () => enterLive(hid, fresh)); return; }
  closeScreen();
  const w = G.world, hh = w.households[hid]; if (!hh) return toHood();
  G.app.active = { household: hid, lot: hh.lot };
  M.sim.setActiveHousehold?.(w, hid); // the sim runs the active household's lot
  applyAutonomy();
  stage.classList.remove('nb-hidden');
  if (!G.view) {
    G.view = M.render.createView(stage, { device, modules: M, quality: settings.quality });
    G.view.onTap = onWorldTap;
    G.view.onLongPress = onWorldTap;
  }
  const lot = w.lots[hh.lot];
  G.view.setStreet(w, planOf(w, G.app), hh.lot);
  G.view.setLot(lot, objectsOn(w, hh.lot));
  G.view.setWalls('cutaway'); G.view.setLevel(0);
  G.view.lookAt(lot.w / 2, lot.d / 2, true);
  if (G.app.camera) G.view.rig.state = G.app.camera; else G.view.rig.setView({ dist: Math.max(lot.w, lot.d) * (innerWidth < innerHeight ? 1.45 : 1.3) });
  if (!G.hud) G.hud = createHud(stage, hudCtx());
  G.hud.root.classList.remove('nb-hidden');
  const first = G.app.selected && hh.members.includes(G.app.selected) ? G.app.selected : hh.members.find((id) => !w.neighbors[id]?.away) || hh.members[0];
  select(first, false);
  for (const e of w.events) G.seen.add(e); // old news stays in the log only
  G.mode = 'live'; if (!w.speed) w.speed = 1;
  G.autosaveAt = performance.now() + LIVE.loop.autosaveMinutes * 60000;
  if (!PHONE && innerWidth > 700) (G.app.coach ||= {}).needs = true; // the panel is always open on big screens
  coach();
  if (fresh) { G.hud.toast({ text: `Welcome home, ${hh.name} household!`, kind: 'want' }); saveTo('auto', true); }
  startLive();
  waitForFigures(hh);
}

/** Moving in: a loading card until the household's Neighbors are drawn as real figures (at most LIVE.loading.figureSeconds). */
function waitForFigures(hh) {
  const ids = () => hh.members.filter((id) => !G.world.neighbors[id]?.away);
  const ready = () => ids().filter((id) => G.view?.figureReady?.(id)).length;
  if (!G.view?.figureReady || ready() >= ids().length) return;
  const ui = showLoading(overlay, 'Moving in…'), until = performance.now() + LIVE.loading.figureSeconds * 1000, speed = G.world.speed;
  G.world.speed = 0; // time waits for the family
  const tick = () => {
    const n = ready(), all = ids().length;
    ui.set(progressOf([{ done: 1, total: 1, weight: 1 }, { done: n, total: all, weight: 2 }]), `Moving in… ${n} of ${all} ready`);
    if (n >= all || performance.now() > until || !G.running) { ui.close(); if (G.world && !G.world.speed) G.world.speed = speed || 1; G.hud?.refresh(); return; }
    setTimeout(tick, 150);
  };
  tick();
}

/** Free will on or off for the household (the options toggle; babies never have it). */
function applyAutonomy() {
  const w = G.world, on = w?.options?.autonomy ?? true, hh = G.app?.active && w.households[G.app.active.household];
  if (!hh) return;
  for (const id of hh.members) { if (M.sim.setAutonomy) M.sim.setAutonomy(w, id, on); else if (w.neighbors[id]) w.neighbors[id].autonomy = on; }
}

function hudCtx() {
  return {
    world: () => G.world, active: () => G.app?.active, selected: () => G.selected, select: (id) => select(id, true),
    speed: () => G.world?.speed ?? 0, setSpeed, mode: () => G.mode, setMode,
    walls: () => G.view.walls, setWalls: (m) => G.view.setWalls(m), level: () => G.view.level, setLevel: (n) => G.view.setLevel(n),
    levels: () => Math.max(1, G.world.lots[G.app.active.lot]?.levels?.length || 1),
    focusSelected: () => G.selected && G.view.focus(G.selected), cancel: (id, i) => { M.sim.cancel(G.world, id, i); sound.click('tap'); },
    openOptions: showOptions, click: () => sound.click('tap'), coach, sim: M.sim,
  };
}

function coach(flag) {
  if (!G.app) return;
  const f = (G.app.coach ||= {});
  if (flag && !f[flag]) { f[flag] = true; if (flag !== 'dismissed' && !coachState(f).next) G.hud?.toast({ text: 'You know the basics. Enjoy the neighborhood!', kind: 'want' }); }
  G.hud?.setCoach(coachState(f));
}

function select(id, focus = true) {
  G.selected = id; G.app.selected = id; G.view?.select(id);
  const n = G.world.neighbors[id];
  if (focus && n && !n.away) G.view.focus(id);
  G.hud?.refresh();
}

function setSpeed(s) {
  if (!G.world) return;
  if (G.mode !== 'live' && s > 0) setMode('live');
  if (G.world.speed) G.lastSpeed = G.world.speed;
  G.world.speed = s; sound.setPaused(s === 0); if (s > 1) coach('speed'); G.hud?.refresh();
}

function setMode(m) {
  if (m === G.mode) { if (m !== 'live') setMode('live'); return; }
  const h = G.modeHandle; G.modeHandle = null; h?.close?.(); G.pie?.close(); G.pie = null;
  if (G.mode === 'live' && m !== 'live') { G.speedBeforeMode = G.world.speed; G.world.speed = 0; }
  G.mode = m;
  if (m === 'live') { G.view.picking = true; G.world.speed = G.speedBeforeMode || G.lastSpeed || 1; G.hud.refresh(); return; }
  if (m === 'buy') coach('buy');
  const ctx = modeCtx();
  G.view.picking = m !== 'build'; // build mode owns taps on the canvas
  try { G.modeHandle = (m === 'buy' ? M.buyMode.openBuyMode : M.buildMode.openBuildMode)(ctx); } catch (err) { console.error(m, err); flash(`${pretty(m)} mode failed to open.`); G.mode = 'live'; }
  if (m === 'build' && G.view.walls === 'up') G.view.setWalls('cutaway');
  G.hud.refresh();
}

/**
 * What build and buy mode get: everything they need to edit the active lot and charge the household.
 * objects is a plain array of the lot's objects that the mode edits in place; onObjectsChanged(objects) writes the
 * edits back through the sim (syncLotObjects) and redraws. Older stand-ins call objects() / addObject / removeObject.
 */
function modeCtx() {
  const w = G.world, a = G.app.active;
  const objects = objectsOn(w, a.lot).map((o) => ({ ...o, state: { ...(o.state || {}) } }));
  const redraw = () => { G.view.refreshLot?.(); G.hud?.refresh(); };
  return {
    host: G.hud.modeHost, canvas: G.view.canvas, view: G.view, world: w, sim: M.sim, lotApi: M.lotApi, catalog: M.catalog, catalogById: M.catalogById,
    lotId: a.lot, get lot() { return w.lots[a.lot]; }, household: w.households[a.household], device,
    level: G.view.level, levelHeight: M.levelHeight || CONFIG.lot.wallHeight, lotView: G.view.lotView,
    objects,
    onObjectsChanged: (arr) => { syncLotObjects(w, M.sim, a.lot, arr); redraw(); },
    canPlace: M.using.lot === 'real' && M.lotApi.canPlace ? (item, x, z, rot, level = 0) => M.lotApi.canPlace(w.lots[a.lot], objectsOn(w, a.lot), item, x, z, rot, level) : undefined,
    funds: () => w.households[a.household].funds,
    // spend(n): false (nothing spent) when the household can't afford it; build mode refunds with a negative n
    spend: (amount, what) => { if (amount < 0) { refund(w, a.household, -amount); G.hud?.refresh(); return true; } const ok = spend(w, a.household, amount); if (!ok) flash(`Not enough money${what ? ' for ' + what : ''}.`); else sound.click('money'); G.hud?.refresh(); return ok; },
    refund: (amount) => { refund(w, a.household, amount); G.hud?.refresh(); },
    addObject: (obj) => { const id = addObjectTo(w, M.sim, { ...obj, lot: a.lot }); redraw(); return id; },
    removeObject: (id) => { if (typeof M.sim.removeObject === 'function') M.sim.removeObject(w, id); else delete w.objects[id]; redraw(); },
    moveObject: (id, x, z, rot, level) => { const o = w.objects[id]; if (!o) return; if (M.sim.moveObject) M.sim.moveObject(w, id, { x, z, rot, level }); else Object.assign(o, { x, z, rot: rot ?? o.rot, level: level ?? o.level }); redraw(); },
    setLot: (lot) => { w.lots[a.lot] = lot; M.sim.touchLot?.(w, a.lot); G.view.setLot(lot, objectsOn(w, a.lot)); },
    // build mode edits the lot (it rebuilds the lot view itself): keep the world's copy and the sim's caches current
    onLotChanged: (lot) => { w.lots[a.lot] = lot; M.sim.touchLot?.(w, a.lot); G.view.lotChanged?.(lot); G.hud?.refresh(); },
    refresh: () => G.view.refreshLot(),
    notify: (text, kind = 'info') => G.hud.toast({ text, kind }),
    close: () => setMode('live'),
    onClose: () => { if (G.modeHandle && G.mode !== 'live') setMode('live'); },
  };
}

function onWorldTap(hit, e) {
  if (G.mode !== 'live' || !G.world) return;
  const w = G.world, sel = G.selected, n = w.neighbors[sel], hh = w.households[G.app.active.household];
  if (hit.kind === 'none') return;
  if (hit.kind === 'neighbor' && hh.members.includes(hit.id) && (hit.id === sel || !n || n.away)) { select(hit.id); return; }
  if (!n || n.away) { flash(n ? `${n.first} is away right now.` : 'Pick a member of your household first.'); return; }
  const target = hit.kind === 'neighbor' ? { kind: 'neighbor', id: hit.id } : hit.kind === 'object' ? { kind: 'object', id: hit.id } : { kind: 'ground', x: hit.x, z: hit.z, level: G.view.level };
  let items = [];
  try { items = M.sim.interactionsFor(w, sel, target) || []; } catch (err) { console.warn('interactionsFor', err); }
  if (hit.kind === 'neighbor' && hh.members.includes(hit.id)) items = [{ id: '__select', label: `Switch to ${w.neighbors[hit.id].first}`, icon: 'live' }, ...items];
  // a wall of greyed-out choices that share one reason becomes a single note; the rest page behind More
  const shown = pieChoices(items);
  if (!shown.items.length && !shown.note) return;
  let title = '', hub = '';
  if (hit.kind === 'neighbor') { const o = w.neighbors[hit.id]; title = `${o.first} ${o.last || ''}`; hub = portraitSvg(o, 56); }
  else if (hit.kind === 'object') { const o = w.objects[hit.id]; const it = M.catalogById[o?.item]; title = it?.name || pretty(o?.item); hub = icon('star'); }
  else { title = ''; hub = icon('walk'); }
  sound.click('open');
  G.pie?.close();
  G.pie = openPie(stage, {
    x: e.clientX, y: e.clientY, title, hubHtml: hub, items: shown.items, note: shown.note,
    onPick: (id) => {
      G.pie = null; if (id === '__select') { select(hit.id); return; }
      const r = M.sim.enqueue(w, sel, id, target);
      if (r && r.ok === false) { flash(r.reason || 'That can not be done right now.'); return; }
      sound.click('pick'); coach('ordered'); if (target.kind === 'neighbor') coach('social'); G.hud.refresh(); },
    onClose: () => { G.pie = null; },
  });
}

// ------------------------------------------------------------------ the loop
let raf = 0, last = 0;
function startLive() { if (G.running) return; G.running = true; last = performance.now(); raf = requestAnimationFrame(frame); }
function stopLive() { G.running = false; cancelAnimationFrame(raf); G.modeHandle?.close?.(); G.modeHandle = null; G.mode = 'live'; G.pie?.close(); G.pie = null; G.hud?.root.classList.add('nb-hidden'); if (G.view) G.app && (G.app.camera = G.view.rig.state); }

function frame(now) {
  if (!G.running) return;
  raf = requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (G.hidden) return;
  const w = G.world, a = G.app.active;
  const ids = onLot(w, a.lot);
  // the sim: whole fixed steps; positions before the last step are kept to draw between steps
  const r = clock.advance(dt, w.speed || 0, (m) => M.sim.step(w, m), () => { G.prev = snapshotPositions(w.neighbors, ids); });
  if (r.steps === 0 && !w.speed) G.prev = snapshotPositions(w.neighbors, ids);
  // keyboard camera
  keyCamera(dt);
  const drawWorld = { ...w, neighbors: interpolated(w.neighbors, onLot(w, a.lot), G.prev, r.alpha) };
  G.view.setInsets(G.hud.insets());
  G.view.update(drawWorld, dt);
  G.hud.update(dt);
  const day = G.view.daylight(w.t); sound.setDaylight(day.night, day.sunUp);
  news();
  if (now > G.autosaveAt) { G.autosaveAt = now + LIVE.loop.autosaveMinutes * 60000; saveTo('auto', true); }
}

function news() {
  const w = G.world, hh = w.households[G.app.active.household];
  const fresh = w.events.filter((e) => !G.seen.has(e)); if (!fresh.length) return;
  for (const e of fresh) G.seen.add(e);
  const plan = toastPlan(eventsFor(fresh, hh.members, hh.id), { quiet: LIVE.ui.quietEvents });
  const loud = plan.filter((p) => !p.quiet);
  for (const p of plan.filter((x) => x.quiet)) G.hud.toast(p);
  for (const p of loud.slice(-LIVE.ui.maxToastsPerBatch)) {
    // wants close together add up in the toast already showing instead of stacking new ones
    const now = performance.now(), wt = G.wantToast;
    if (p.kind === 'want' && wt && now - wt.at < LIVE.ui.wantMergeSeconds * 1000) {
      wt.n += p.n; wt.points += p.points; wt.at = now;
      if (wt.handle?.update(`${wt.n} wants done! +${wt.points} points`)) { sound.click('money'); continue; }
    }
    const handle = G.hud.toast(p);
    if (p.kind === 'want') G.wantToast = { handle, n: p.n, points: p.points, at: now };
    if (p.kind === 'want' || p.kind === 'pay' || p.kind === 'promotion') sound.click('money');
    else if (['bills', 'fire', 'broken', 'starving', 'passed_out', 'accident', 'repo', 'cant'].includes(p.kind)) sound.click('alert');
  }
}

function flash(text) { if (G.hud && !G.hud.root.classList.contains('nb-hidden')) G.hud.toast({ text, kind: 'info' }); else { const t = el('div', 'nb-card', esc(text)); t.style.cssText = 'position:fixed;left:50%;top:20%;transform:translateX(-50%);padding:12px 18px;font-weight:700;z-index:80'; document.body.appendChild(t); setTimeout(() => t.remove(), 2500); } }

// ------------------------------------------------------------------ saving
function saveTo(slot, quiet = false) {
  if (!G.world) return;
  if (G.view) G.app.camera = G.view.rig.state;
  let data; try { data = M.sim.save(G.world); } catch (err) { console.error('save', err); flash('Could not save.'); return; }
  const ok = saves.write(slot, { world: data, app: G.app, meta: saveMeta(G.world, G.app, Date.now()) });
  if (!quiet || !ok) G.hud?.toast({ text: ok ? 'Game saved.' : 'Saving failed: storage is full.', kind: 'save' });
}
function loadSlot(slot) {
  const rec = saves.read(slot); if (!rec) { flash('That save is empty.'); return; }
  try { G.world = M.sim.load(rec.world, { catalog: M.catalogById, pathfinder }); } catch (err) { console.error('load', err); flash('That save could not be read.'); return; }
  G.app = rec.app; G.seen = new WeakSet(); G.prev = {}; clock.reset();
  if (G.app.active && G.world.households[G.app.active.household]) enterLive(G.app.active.household); else toHood();
}

function showOptions() {
  sound.click('open');
  const wasSpeed = G.world?.speed;
  if (G.world && G.running) G.world.speed = 0;
  G.optionsOpen = true;
  openOptions(overlay, {
    settings: { ...settings, autonomy: G.world?.options?.autonomy ?? true, aging: G.world?.options?.aging ?? true }, inGame: G.running,
    onChange: (s) => {
      const q = s.quality !== settings.quality;
      settings = { ...settings, quality: s.quality, muted: s.muted, volume: s.volume, music: s.music, ambient: s.ambient };
      saveSettings(store, settings); sound.set(settings); if (!s.muted) sound.unlock();
      if (G.world) { G.world.options = { ...(G.world.options || {}), autonomy: s.autonomy, aging: s.aging }; applyAutonomy(); }
      if (q && G.view) G.view.setQuality(s.quality);
    },
    onClose: () => { G.optionsOpen = false; if (G.world && G.running && G.mode === 'live' && wasSpeed) G.world.speed = wasSpeed; G.hud?.refresh(); },
    onSave: () => pickSlot(overlay, saves, (slot) => saveTo(slot), 'save'),
    onLoad: () => pickSlot(overlay, saves, (slot) => loadSlot(slot)),
    onHood: () => { saveTo('auto', true); toHood(); },
    onTitle: () => { saveTo('auto', true); toTitle(); },
  });
}

// ------------------------------------------------------------------ keyboard
const PAN_KEYS = { w: [0, 1], arrowup: [0, 1], s: [0, -1], arrowdown: [0, -1], a: [-1, 0], arrowleft: [-1, 0], d: [1, 0], arrowright: [1, 0] };
addEventListener('keydown', (e) => {
  if (!G.running || e.target.closest?.('input, select, textarea') || document.querySelector('.nb-modal')) return;
  const k = e.key.toLowerCase();
  // buy and build mode have their own keys: there only the camera's arrows and zoom, F1-F3, and Escape for stand-ins
  if (G.mode !== 'live') {
    if (e.key === 'F1' || e.key === 'F2' || e.key === 'F3') { e.preventDefault(); setMode(['live', 'buy', 'build'][+e.key[1] - 1]); return; }
    if (k === 'escape') { if (M.using[G.mode] !== 'real') setMode('live'); return; }
    const camOnly = k.startsWith('arrow') || k === '+' || k === '=' || k === '-' || k === '_' || (G.mode === 'buy' && (PAN_KEYS[k] || k === 'q' || k === 'e'));
    if (!camOnly) return;
  }
  if (PAN_KEYS[k] || k === 'q' || k === 'e' || k === '+' || k === '=' || k === '-' || k === '_') { G.keys.add(k === '=' ? '+' : k === '_' ? '-' : k); e.preventDefault(); return; }
  if (k === ' ') { e.preventDefault(); setSpeed(G.world.speed ? 0 : (G.lastSpeed || 1)); return; }
  if (k === '0') return setSpeed(0);
  if (k === '1' || k === '2' || k === '3') { if (!G.pie) setSpeed(+k); return; }
  if (k === 'tab') { e.preventDefault(); const m = G.world.households[G.app.active.household].members; select(m[(m.indexOf(G.selected) + 1) % m.length]); return; }
  if (k === 'v') { G.view.setWalls({ up: 'cutaway', cutaway: 'down', down: 'up' }[G.view.walls]); G.hud.refresh(); return; }
  if (k === 'f') { G.selected && G.view.focus(G.selected); return; }
  if (k === 'pageup') { G.view.setLevel(Math.min((G.world.lots[G.app.active.lot].levels?.length || 1) - 1, G.view.level + 1)); G.hud.refresh(); return; }
  if (k === 'pagedown') { G.view.setLevel(Math.max(0, G.view.level - 1)); G.hud.refresh(); return; }
  if (e.key === 'F1' || e.key === 'F2' || e.key === 'F3') { e.preventDefault(); setMode(['live', 'buy', 'build'][+e.key[1] - 1]); return; }
  if (k === 'escape' && !G.pie) showOptions();
});
addEventListener('keyup', (e) => { const k = e.key.toLowerCase(); G.keys.delete(k === '=' ? '+' : k === '_' ? '-' : k); });
addEventListener('blur', () => G.keys.clear());
const KEY_ACTION = { w: 'forward', arrowup: 'forward', s: 'back', arrowdown: 'back', a: 'left', arrowleft: 'left', d: 'right', arrowright: 'right', q: 'rotL', e: 'rotR', '+': 'in', '-': 'out' };
function keyCamera(dt) { keyStep(G.view.rig, new Set([...G.keys].map((k) => KEY_ACTION[k]).filter(Boolean)), dt, LIVE.camera); }

// ------------------------------------------------------------------ tab hidden: stop the clock, save, hush
document.addEventListener('visibilitychange', () => {
  G.hidden = document.hidden;
  if (document.hidden) { G.hiddenAt = performance.now(); if (G.running) saveTo('auto', true); sound.suspend(); }
  else {
    last = performance.now(); clock.reset(); sound.resume();
    // a little time passes while away (never while paused), so coming back feels alive but nothing runs away
    const w = G.world, mins = G.running && G.mode === 'live' && w ? awayMinutes((performance.now() - (G.hiddenAt || performance.now())) / 1000, CONFIG.time.speeds[w.speed || 0]) : 0;
    if (mins > 0) { for (let m = 0; m < mins; m += CONFIG.time.stepMinutes) M.sim.step(w, CONFIG.time.stepMinutes); G.hud?.toast({ text: `While you were away, ${mins >= 60 ? Math.round(mins / 60) + ' hours' : mins + ' minutes'} passed.`, kind: 'info' }); }
  }
});
addEventListener('pagehide', () => { if (G.running) saveTo('auto', true); });

toTitle();
