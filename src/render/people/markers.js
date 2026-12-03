// What floats with a Neighbor: the selection ring on the ground (a soft glow in the household's colour, never a
// diamond), a thought bubble with an icon of what they are doing or want, and a name tag tinted by mood.
import * as THREE from 'three';
import { iconFor, moodColor } from './icons.js';

export const MARKERS = {
  ring: { radius: 0.62, pulse: 1.6, opacity: 0.85, lift: 0.02 },
  bubble: { size: 0.56, above: 0.42, bob: 0.03, px: 160 },
  tag: { height: 0.2, above: 0.3, gap: 0.04, px: 64, font: '600 34px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
  emojiFont: (px) => `${px}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`,
};

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/** A soft ground ring: a bright rim fading inward, and a faint fill (one per household colour, shared). */
const ringTex = canvasTex(256, 256, (x, w) => {
  const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.10)'); g.addColorStop(0.62, 'rgba(255,255,255,0.16)'); g.addColorStop(0.8, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.88, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, w, w);
});
const ringGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

export function makeRing(color) {
  const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ map: ringTex, color: new THREE.Color(color), transparent: true, depthWrite: false, opacity: MARKERS.ring.opacity, toneMapped: false }));
  m.renderOrder = 2; m.scale.setScalar(MARKERS.ring.radius * 2); m.position.y = MARKERS.ring.lift; m.name = 'selection-ring';
  return m;
}
export function pulseRing(ring, t) { const s = 1 + 0.06 * Math.sin(t * MARKERS.ring.pulse * Math.PI * 2); ring.scale.setScalar(MARKERS.ring.radius * 2 * s); ring.material.opacity = MARKERS.ring.opacity * (0.75 + 0.25 * Math.sin(t * MARKERS.ring.pulse * Math.PI * 2 + 1)); }

// ---- thought bubbles: one texture per icon, shared
const bubbleTex = new Map();
function bubbleTexture(icon) {
  if (bubbleTex.has(icon)) return bubbleTex.get(icon);
  const P = MARKERS.bubble.px;
  const t = canvasTex(P, P, (x, w, h) => {
    x.shadowColor = 'rgba(20,30,50,0.35)'; x.shadowBlur = 10; x.shadowOffsetY = 3;
    x.fillStyle = '#ffffff';
    const cx = w / 2, cy = h * 0.42, r = w * 0.34;
    x.beginPath();
    for (const [dx, dy, rr] of [[0, 0, 1], [-0.55, 0.12, 0.62], [0.55, 0.12, 0.62], [-0.3, -0.42, 0.6], [0.32, -0.4, 0.62], [0, 0.42, 0.62]]) { x.moveTo(cx + dx * r + rr * r, cy + dy * r); x.arc(cx + dx * r, cy + dy * r, rr * r, 0, Math.PI * 2); }
    x.fill();
    x.beginPath(); x.arc(cx - r * 0.55, h * 0.86, w * 0.05, 0, Math.PI * 2); x.arc(cx - r * 0.78, h * 0.95, w * 0.03, 0, Math.PI * 2); x.fill();
    x.shadowColor = 'transparent';
    x.font = MARKERS.emojiFont(Math.round(w * 0.36)); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(icon, cx, cy + w * 0.02);
  });
  bubbleTex.set(icon, t); return t;
}
export function makeBubble() {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, toneMapped: false }));
  s.renderOrder = 10; s.scale.setScalar(MARKERS.bubble.size); s.center.set(0.5, 0); s.visible = false; s.name = 'thought-bubble';
  s.userData.icon = null; return s;
}
export function setBubble(s, icon) {
  if (s.userData.icon === icon) return; s.userData.icon = icon;
  if (!icon) { s.visible = false; return; }
  s.material.map = bubbleTexture(icon); s.material.needsUpdate = true; s.visible = true;
}

// ---- name tags
export function makeTag() {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, toneMapped: false }));
  s.renderOrder = 11; s.center.set(0.5, 0); s.visible = false; s.name = 'name-tag'; s.userData.key = ''; return s;
}
export function setTag(s, name, mood) {
  const col = moodColor(mood), key = `${name}|${col}`; if (s.userData.key === key) return; s.userData.key = key;
  const T = MARKERS.tag, h = T.px, probe = document.createElement('canvas').getContext('2d'); probe.font = T.font;
  const w = Math.ceil(probe.measureText(name).width + h * 1.3);
  s.material.map?.dispose();
  s.material.map = canvasTex(w, h, (x) => {
    const r = h / 2 - 4; x.fillStyle = 'rgba(22,26,36,0.82)'; x.beginPath(); x.roundRect(2, 2, w - 4, h - 4, r); x.fill();
    x.fillStyle = col; x.beginPath(); x.arc(h / 2, h / 2, h * 0.17, 0, Math.PI * 2); x.fill();
    x.font = T.font; x.fillStyle = '#ffffff'; x.textBaseline = 'middle'; x.fillText(name, h * 0.85, h / 2 + 1);
  });
  s.material.needsUpdate = true; s.scale.set(T.height * (w / h), T.height, 1);
}
export { iconFor };
