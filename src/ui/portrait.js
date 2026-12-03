// Portraits as small illustrated SVG busts (our own style): skin, hair, shirt from the neighbor's look when the
// creator's spec has them, otherwise picked from the neighbor's id. Also the mood face.
import { LIVE } from '../app/config.js';

const SKINS = ['#f6d5bd', '#eac09d', '#d39c74', '#b07a52', '#8a5a3b', '#5e3c28'];
const HAIRS = ['#2a1d16', '#4a2f1f', '#7a4b2a', '#b5813f', '#d9b26a', '#9a9a9a', '#e7e1d6', '#a33b2b'];
const SHIRTS = ['#ff7a59', '#2fbf9b', '#5aa9e6', '#8f6bd6', '#ffc94d', '#ef6f91', '#3d5a80', '#7cb342'];
const hash = (s) => [...String(s)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 2166136261);
const isHex = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
const first = (...xs) => xs.find(isHex);

/** Colours for a neighbor's portrait: { skin, hair, shirt, bg }. */
export function portraitColors(n) {
  const h = hash(n.id || n.first || 'x'), L = n.look || {};
  return {
    skin: first(L.skin, L.skinColor, L.skin_color, L.body?.skin, L.colors?.skin) || SKINS[h % SKINS.length],
    hair: first(L.hair, L.hairColor, L.hair_color, L.hair?.color, L.colors?.hair) || (n.age === 'elder' ? '#d8d4cc' : HAIRS[(h >>> 4) % 6]),
    shirt: first(L.shirt, L.top, L.outfit?.top?.color, L.outfit?.color, L.colors?.top, L.colors?.shirt) || SHIRTS[(h >>> 8) % SHIRTS.length],
    bg: LIVE.ui.portraitColors[(h >>> 12) % LIVE.ui.portraitColors.length],
  };
}

/** An SVG bust. size in px. */
export function portraitSvg(n, size = 48) {
  const c = portraitColors(n), h = hash(n.id || 'x'), long = n.gender === 'f' ? (h >>> 3) % 3 !== 0 : (h >>> 3) % 5 === 0;
  const kid = n.age === 'child' || n.age === 'toddler' || n.age === 'baby', s = kid ? 0.86 : 1, dy = kid ? 6 : 0;
  const hairBack = long ? `<path d="M15 27c-2 10 0 18 3 21h28c3-3 5-11 3-21z" fill="${c.hair}"/>` : '';
  const hairTop = (h >>> 6) % 3 === 0
    ? `<path d="M18 27c0-9 6-14 14-14s14 5 14 14c-4-3-8-6-14-6s-10 3-14 6z" fill="${c.hair}"/>`
    : (h >>> 6) % 3 === 1 ? `<path d="M17.5 29c-1-10 5-16 14.5-16 9 0 15 5 14.5 15-3-6-9-7-13-7-6 0-11 3-16 8z" fill="${c.hair}"/>`
      : `<path d="M18 26c1-8 7-12 14-12s13 4 14 12c-5 0-9-3-11-6-3 4-9 6-17 6z" fill="${c.hair}"/>`;
  return `<svg class="nb-portrait" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true">
    <circle cx="32" cy="32" r="32" fill="${c.bg}"/>
    <g transform="translate(${32 - 32 * s} ${dy + 32 - 32 * s}) scale(${s})">
      ${hairBack}
      <path d="M10 64c1-11 10-17 22-17s21 6 22 17z" fill="${c.shirt}"/>
      <path d="M27 42h10v7c-2 2-8 2-10 0z" fill="${c.skin}"/>
      <ellipse cx="32" cy="30" rx="13" ry="14.5" fill="${c.skin}"/>
      <circle cx="27" cy="31" r="1.6" fill="#2a2f45"/><circle cx="37" cy="31" r="1.6" fill="#2a2f45"/>
      <path d="M28.5 37.5q3.5 2.6 7 0" stroke="#2a2f45" stroke-width="1.6" fill="none" stroke-linecap="round"/>
      <circle cx="24.5" cy="35" r="2" fill="#ff8f80" opacity=".35"/><circle cx="39.5" cy="35" r="2" fill="#ff8f80" opacity=".35"/>
      ${hairTop}
      ${n.age === 'elder' ? '<path d="M22.5 31h9M32.5 31h9" stroke="#2a2f45" stroke-width="1.2" opacity=".7"/><circle cx="27" cy="31" r="3.4" fill="none" stroke="#2a2f45" stroke-width="1.1" opacity=".7"/><circle cx="37" cy="31" r="3.4" fill="none" stroke="#2a2f45" stroke-width="1.1" opacity=".7"/>' : ''}
    </g></svg>`;
}

/** A round face whose mouth and colour follow mood (-100..100). */
export function moodFace(mood, size = 40) {
  const m = Math.max(-100, Math.min(100, mood || 0)) / 100;
  const col = m > 0.3 ? '#3fbf74' : m > 0 ? '#9ccf4f' : m > -0.3 ? '#f4c542' : m > -0.6 ? '#f08c3a' : '#e5484d';
  const curve = 6 * m;
  return `<svg class="nb-moodface" width="${size}" height="${size}" viewBox="0 0 40 40" aria-hidden="true">
    <circle cx="20" cy="20" r="18" fill="${col}"/><circle cx="20" cy="20" r="18" fill="url(#nbShine)" opacity=".35"/>
    <defs><radialGradient id="nbShine" cx=".35" cy=".3" r=".7"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
    <ellipse cx="14" cy="16" rx="2" ry="2.6" fill="#2a2f45"/><ellipse cx="26" cy="16" rx="2" ry="2.6" fill="#2a2f45"/>
    <path d="M12 ${25 - curve / 2} Q20 ${25 + curve} 28 ${25 - curve / 2}" stroke="#2a2f45" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg>`;
}
