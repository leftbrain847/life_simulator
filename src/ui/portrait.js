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
    shirt: first(L.outfits?.everyday?.top, L.shirt, L.top, L.outfit?.top?.color, L.outfit?.color, L.colors?.top, L.colors?.shirt) || SHIRTS[(h >>> 8) % SHIRTS.length],
    eyes: first(L.eyes) || '#2a2f45',
    bg: LIVE.ui.portraitColors[(h >>> 12) % LIVE.ui.portraitColors.length],
  };
}

/**
 * The portrait's hair: the look's style (the creator's HAIR ids: crop, side_part, bob, curled_bob, ponytail, bun,
 * braided_bun, bald), else one picked from the id for neighbors without a look.
 */
export function hairStyleOf(n, h = hash(n.id || 'x')) {
  const id = n.look?.hair;
  if (typeof id === 'string' && HAIR_SHAPES[id]) return id;
  const pool = n.gender === 'f' ? ['bob', 'ponytail', 'bun', 'curled_bob'] : ['crop', 'side_part', 'crop'];
  return pool[(h >>> 3) % pool.length];
}
const TOP = {
  crop: 'M18.5 27c0-9 6-13.5 13.5-13.5S45.5 18 45.5 27c-4-3-8-4.5-13.5-4.5S22.5 24 18.5 27z',
  side: 'M17.5 29c-1-10 5-16 14.5-16 9 0 15 5 14.5 15-3-6-9-7-13-7-6 0-11 3-16 8z',
  full: 'M17 30c-1-11 6-17 15-17s16 6 15 17c-2-5-6-9-11-9-2 3-8 6-19 9z',
  curls: 'M17 30c-2-6 0-9 3-11 1-4 5-6 8-5 3-2 7-2 9 0 4-1 7 2 7 5 3 2 4 6 2 11-3-5-8-8-15-8s-11 3-14 8z',
};
const HAIR_SHAPES = {
  crop: { top: TOP.crop },
  side_part: { top: TOP.side },
  bob: { top: TOP.full, back: 'M15 28c-2 9-1 15 2 18h30c3-3 4-9 2-18z' },
  curled_bob: { top: TOP.curls, back: 'M14 29c-3 8-1 14 3 17 2 1 4-1 6 0h18c2-1 4 1 6 0 4-3 6-9 3-17z' },
  ponytail: { top: TOP.full, back: 'M44 22c7 2 9 10 6 20-1 4-4 6-6 5 2-6 2-14 0-25z' },
  bun: { top: TOP.full, back: 'M32 6a7 6 0 1 1 0 12 7 6 0 1 1 0-12z' },
  braided_bun: { top: TOP.full, back: 'M32 5a8 7 0 1 1 0 14 8 7 0 1 1 0-14zM27 9h10M26.5 12h11M27 15h10' },
  bald: {},
};
function hairShapes(style, color) {
  const S = HAIR_SHAPES[style] || {};
  return {
    hairBack: S.back ? `<path d="${S.back}" fill="${color}" stroke="${color}" stroke-width="0.6"/>` : '',
    hairTop: S.top ? `<path d="${S.top}" fill="${color}"/>` : '',
  };
}

/** An SVG bust. size in px. */
export function portraitSvg(n, size = 48) {
  const c = portraitColors(n), h = hash(n.id || 'x');
  const kid = n.age === 'child' || n.age === 'toddler' || n.age === 'baby', s = kid ? 0.86 : 1, dy = kid ? 6 : 0;
  const { hairBack, hairTop } = hairShapes(hairStyleOf(n, h), c.hair);
  return `<svg class="nb-portrait" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true">
    <circle cx="32" cy="32" r="32" fill="${c.bg}"/>
    <g transform="translate(${32 - 32 * s} ${dy + 32 - 32 * s}) scale(${s})">
      ${hairBack}
      <path d="M10 64c1-11 10-17 22-17s21 6 22 17z" fill="${c.shirt}"/>
      <path d="M27 42h10v7c-2 2-8 2-10 0z" fill="${c.skin}"/>
      <ellipse cx="32" cy="30" rx="13" ry="14.5" fill="${c.skin}"/>
      <circle cx="27" cy="31" r="1.9" fill="${c.eyes}"/><circle cx="37" cy="31" r="1.9" fill="${c.eyes}"/><circle cx="27" cy="31" r="0.9" fill="#1d2030"/><circle cx="37" cy="31" r="0.9" fill="#1d2030"/>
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
