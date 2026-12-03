// The dollhouse camera: an orbit round a focus point on the ground, with pan, zoom, tilt limits, follow and easing.
// Pure maths on plain numbers (no three); src/render/index.js copies pos/look into the three.js camera.
// Frame: camera position = focus + dist * (sin(yaw) cos(pitch), sin(pitch), cos(yaw) cos(pitch)).
import { LIVE } from '../app/config.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createDollhouseRig(cfg = LIVE.camera) {
  const goal = { x: 0, y: 0, z: 0, yaw: cfg.yaw.start, pitch: cfg.pitch.start, dist: cfg.dist.start };
  const cur = { ...goal };
  let bounds = null, follow = null, snapNext = true;
  const keep = () => {
    goal.pitch = clamp(goal.pitch, cfg.pitch.min, cfg.pitch.max);
    goal.dist = clamp(goal.dist, cfg.dist.min, cfg.dist.max);
    if (bounds) { goal.x = clamp(goal.x, bounds.minX, bounds.maxX); goal.z = clamp(goal.z, bounds.minZ, bounds.maxZ); }
  };
  const rig = {
    goal, cur,
    /** Keep the focus inside a rectangle (the active lot plus a margin). */
    setBounds(b) { bounds = b; keep(); },
    /** Look at a point (snap: jump there instead of gliding). Stops following. */
    setFocus(x, z, snap = false, y = 0) { follow = null; goal.x = x; goal.z = z; goal.y = y; keep(); if (snap) snapNext = true; },
    /** Follow: getter returns {x, y?, z} each frame, or null to let go. */
    follow(getter) { follow = getter; },
    get following() { return !!follow; },
    /** Drag on screen by (dx, dy) pixels: the ground moves with the finger. */
    pan(dx, dy) {
      follow = null;
      const k = cfg.panPerPx * goal.dist, s = Math.sin(goal.yaw), c = Math.cos(goal.yaw);
      // right on the ground = (cos, -sin); forward (into the screen) = (-sin, -cos)
      goal.x += -dx * k * c + dy * k * -s;
      goal.z += dx * k * s + dy * k * -c;
      keep();
    },
    /** Move the focus by world metres relative to the view (right, forward). */
    move(right, forward) { follow = null; const s = Math.sin(goal.yaw), c = Math.cos(goal.yaw); goal.x += right * c - forward * s; goal.z += -right * s - forward * c; keep(); },
    rotate(rad) { goal.yaw = goal.yaw + rad; },
    tilt(rad) { goal.pitch += rad; keep(); },
    /** factor > 1 zooms out, < 1 zooms in. */
    zoom(factor) { goal.dist *= factor; keep(); },
    setView({ yaw, pitch, dist } = {}) { if (yaw != null) goal.yaw = yaw; if (pitch != null) goal.pitch = pitch; if (dist != null) goal.dist = dist; keep(); },
    snap() { snapNext = true; },
    /** Ease towards the goal; returns { pos, look } (plain objects). */
    update(dt) {
      if (follow) { const p = follow(); if (p) { goal.x = p.x; goal.z = p.z; goal.y = p.y ?? 0; keep(); } }
      if (snapNext) { Object.assign(cur, goal); snapNext = false; }
      else {
        const k = 1 - Math.exp(-dt * cfg.ease);
        for (const a of ['x', 'y', 'z', 'pitch', 'dist']) cur[a] += (goal[a] - cur[a]) * k;
        cur.yaw += wrap(goal.yaw - cur.yaw) * k;
      }
      const cp = Math.cos(cur.pitch);
      return {
        pos: { x: cur.x + cur.dist * Math.sin(cur.yaw) * cp, y: cur.y + cur.dist * Math.sin(cur.pitch), z: cur.z + cur.dist * Math.cos(cur.yaw) * cp },
        look: { x: cur.x, y: cur.y, z: cur.z },
      };
    },
    /** For saves: the goal view. */
    get state() { return { x: goal.x, z: goal.z, yaw: goal.yaw, pitch: goal.pitch, dist: goal.dist }; },
    set state(s) { if (!s) return; Object.assign(goal, { x: s.x ?? goal.x, z: s.z ?? goal.z, yaw: s.yaw ?? goal.yaw, pitch: s.pitch ?? goal.pitch, dist: s.dist ?? goal.dist }); keep(); snapNext = true; },
  };
  return rig;
}

/**
 * Turn pointer events into rig moves. Pure state machine over pointer records, so it can be tested:
 * feed down/move/up with { id, x, y, button, pointerType } and it calls rig.pan / rotate / tilt / zoom.
 * One finger or left mouse: pan. Right or middle mouse: rotate (x) and tilt (y). Two fingers: pinch zoom, twist
 * rotate, move together to pan. Returns 'tap' from up() when the pointer barely moved (a tap or click).
 */
export function createGestures(rig, cfg = LIVE.camera) {
  const pts = new Map();
  let mode = null, last = null, moved = 0, startAt = 0;
  const two = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; };
  return {
    get active() { return pts.size > 0; },
    get dragged() { return moved > cfg.tapSlop; },
    down(e, now = 0) {
      pts.set(e.id, { x: e.x, y: e.y });
      if (pts.size === 1) { moved = 0; startAt = now; mode = e.pointerType !== 'touch' && (e.button === 2 || e.button === 1) ? 'rotate' : 'pan'; last = { x: e.x, y: e.y }; }
      else if (pts.size === 2) { mode = 'two'; last = two(); moved = Math.max(moved, cfg.tapSlop + 1); }
    },
    move(e) {
      const p = pts.get(e.id); if (!p) return;
      const dx = e.x - p.x, dy = e.y - p.y; p.x = e.x; p.y = e.y;
      if (mode === 'two' && pts.size === 2) {
        const t = two();
        if (last.d > 0 && t.d > 0) rig.zoom(last.d / t.d);
        rig.rotate(-wrap(t.ang - last.ang));
        rig.pan(t.mx - last.mx, t.my - last.my);
        last = t; return;
      }
      moved += Math.hypot(dx, dy);
      if (moved <= cfg.tapSlop) return; // not a drag yet
      if (mode === 'pan') rig.pan(dx, dy);
      else if (mode === 'rotate') { rig.rotate(-dx * cfg.rotatePerPx); rig.tilt(dy * cfg.tiltPerPx); }
    },
    /** Returns 'tap', 'long' (a long press without moving) or null. */
    up(e, now = 0) {
      if (!pts.has(e.id)) return null;
      pts.delete(e.id);
      if (pts.size === 1 && mode === 'two') { const [p] = pts.values(); mode = 'pan'; last = { ...p }; return null; }
      if (pts.size === 0) { const tap = moved <= cfg.tapSlop; mode = null; if (!tap) return null; return now - startAt >= cfg.longPress ? 'long' : 'tap'; }
      return null;
    },
    cancel() { pts.clear(); mode = null; },
    wheel(deltaY) { rig.zoom(Math.exp(deltaY * cfg.wheelZoom)); },
  };
}
