// A Neighbor's look, and how it becomes a figure. Pure: no three.js, no DOM, no Math.random (randomness is a passed
// rng() returning 0..1), so the sim, the creator, the renderer and the tests all share it.
//
// look = {
//   v: 1, frame: 'f' | 'm',                 // the body frame (which base body the figure is shaped from)
//   skin: '#hex', hair: HAIR id, hairColor: '#hex', eyes: '#hex',
//   values: { controlId: number },          // body and face shapes, makeup strengths: 3d_engine character control ids
//   colors: { controlId: '#hex' },          // lips, blush, nails, makeup colours
//   outfits: { everyday|formal|sleep|athletic: { style, top, bottom, pattern, accent, shoes, shoesColor } },
// }
// The life stage (child, teen, adult, elder) is not part of the look: the sim owns age, and toSpec() applies it, so a
// Neighbor grows up in the same face.
import { PEOPLE_CONFIG as C } from './config.js';

export const LOOK_VERSION = 1;
export const FRAMES = ['f', 'm'];
export const STAGES = ['child', 'teen', 'adult', 'elder'];
export const OUTFIT_KINDS = ['everyday', 'formal', 'sleep', 'athletic'];
export const OUTFIT_LABELS = { everyday: 'Everyday', formal: 'Formal', sleep: 'Sleepwear', athletic: 'Athletic' };

/**
 * The packed people (public/assets/people/<id>/) this game ships, and what each lends. Every base body is a donor too.
 * tone: the skin texture's lightness bucket (a look's skin colour picks the closest base of its frame).
 */
export const PERSONS = {
  clara: { frame: 'f', tone: 'light', base: true },
  hattie: { frame: 'f', tone: 'deep', base: true },
  walter: { frame: 'm', tone: 'light', base: true },
  jake: { frame: 'm', tone: 'deep', base: true },
  amos: { frame: 'm' }, silas: { frame: 'm' }, otis: { frame: 'm' }, henry: { frame: 'm' },
  lin: { frame: 'f' }, mae: { frame: 'f' }, ruth: { frame: 'f' },
};

/** Hair styles: a donor's hair mesh, or none. */
export const HAIR = {
  crop: { label: 'Close crop', from: 'jake' },
  side_part: { label: 'Side part', from: 'henry' },
  bob: { label: 'Bob', from: 'clara' },
  curled_bob: { label: 'Curled bob', from: 'hattie' },
  ponytail: { label: 'Ponytail', from: 'ruth' },
  bun: { label: 'Low bun', from: 'mae' },
  braided_bun: { label: 'Braided bun', from: 'lin' },
  bald: { label: 'Shaved', from: null },
};

/** Shoes: a donor's shoes mesh (recoloured), or bare feet. */
export const SHOES = {
  sneakers: { label: 'Sneakers', from: 'jake' },
  boots: { label: 'Boots', from: 'mae' },
  loafers: { label: 'Loafers', from: 'amos' },
  oxfords: { label: 'Oxfords', from: 'silas' },
  dress_shoes: { label: 'Dress shoes', from: 'clara' },
  work_shoes: { label: 'Work shoes', from: 'walter' },
  slippers: { label: 'Slipper boots', from: 'mae' },
};

/**
 * Outfit styles. suit: the donor of the main garment ('suit' slot: trousers, a dress or a whole suit); shirt: the donor
 * of a separate top, if any. parts: which colours the style takes (top and bottom, or one colour for the whole piece).
 * kinds: the occasions it is offered for (any style can be worn for any occasion; these come first).
 */
export const OUTFITS = {
  // shape: garment controls the style always gets (hem and sleeve lengths 1 = as packed); detail: how much of the
  // donor garment's own weave shows through the tint (cloth.js; 1 = as packed, low = plain modern cotton)
  tee: { label: 'Tee & jeans', suit: 'jake', shirt: 'jake', parts: ['top', 'bottom'], kinds: ['everyday', 'sleep', 'athletic'], shape: { shirt_sleeve: 0.62 }, detail: { shirt: 0.2, suit: 0.55 } },
  knit: { label: 'Sweatshirt & jeans', suit: 'otis', shirt: 'otis', parts: ['top', 'bottom'], kinds: ['everyday', 'athletic'], shape: { shirt_fit: 0.25 }, detail: { shirt: 0.15, suit: 0.55 } },
  jacket_jeans: { label: 'Jacket & jeans', suit: 'amos', parts: ['whole'], kinds: ['everyday'], detail: { suit: 0.35 } },
  shirt_jeans: { label: 'Shirt & chinos', suit: 'silas', parts: ['whole'], kinds: ['everyday', 'formal'], shape: { suit_sleeve: 0.85 }, detail: { suit: 0.2 } },
  overalls: { label: 'Dungarees', suit: 'walter', parts: ['whole'], kinds: ['everyday'], detail: { suit: 0.45 } },
  sundress: { label: 'Midi dress', suit: 'lin', parts: ['whole'], kinds: ['everyday', 'formal'], shape: { suit_hem: 0.86 }, detail: { suit: 0.2 } },
  shift_dress: { label: 'Shift dress', suit: 'hattie', parts: ['whole'], kinds: ['everyday', 'formal'], shape: { suit_hem: 0.82 }, detail: { suit: 0.2 } },
  blouse_skirt: { label: 'Top & skirt', suit: 'clara', parts: ['whole'], kinds: ['everyday', 'formal'], shape: { suit_hem: 0.85 }, detail: { suit: 0.2 } },
  suit: { label: 'Suit', suit: 'henry', parts: ['whole'], kinds: ['formal'], detail: { suit: 0.25 } },
  tailored: { label: 'Trouser suit', suit: 'mae', parts: ['whole'], kinds: ['formal'], detail: { suit: 0.25 } },
};
export const PATTERNS = ['plain', 'stripes', 'pinstripe', 'checks', 'plaid', 'dots'];

/**
 * Ship only some packed people (a build without the rest, such as the one-file snapshot): drops the persons not in
 * `keep` and every hair, shoe and outfit choice that borrows from one, in place, so every list above (and the
 * creator's chips) offers only what can load. normalizeLook then sends a dropped choice back to the default, so the
 * defaults (PEOPLE_CONFIG) must borrow only from kept persons: returns the default choices that would not load
 * (empty = consistent).
 */
export function limitPersons(keep) {
  const ok = new Set(keep), has = (p) => p == null || ok.has(p);
  for (const id of Object.keys(PERSONS)) if (!ok.has(id)) delete PERSONS[id];
  for (const [id, h] of Object.entries(HAIR)) if (!has(h.from)) delete HAIR[id];
  for (const [id, s] of Object.entries(SHOES)) if (!has(s.from)) delete SHOES[id];
  for (const [id, o] of Object.entries(OUTFITS)) if (!has(o.suit) || !has(o.shirt)) delete OUTFITS[id];
  const missing = [];
  for (const f of FRAMES) if (!HAIR[C.defaults.hair[f]]) missing.push(`hair ${C.defaults.hair[f]}`);
  for (const k of OUTFIT_KINDS) for (const f of FRAMES) {
    const d = C.outfitDefaults[k]?.[f]; if (!d) continue;
    if (!OUTFITS[d.style]) missing.push(`${k} ${f} style ${d.style}`);
    if (!SHOES[d.shoes]) missing.push(`${k} ${f} shoes ${d.shoes}`);
  }
  return missing;
}

/** Everything the controls know as a colour (#rrggbb). */
const HEX = /^#[0-9a-f]{6}$/i;
const isHex = (v) => typeof v === 'string' && HEX.test(v);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// ------------------------------------------------------------------------------------------------ colour maths
export function hexToRgb(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
export function rgbToHex([r, g, b]) { return `#${[r, g, b].map((x) => clamp(Math.round(x), 0, 255).toString(16).padStart(2, '0')).join('')}`; }
/** Mix two colours (t = 0: a, 1: b). */
export function mixHex(a, b, t) { const A = hexToRgb(a), B = hexToRgb(b); return rgbToHex(A.map((x, i) => x + (B[i] - x) * t)); }
/** Relative lightness 0..1 (Rec. 601 luma). */
export function lightness(hex) { const [r, g, b] = hexToRgb(hex); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; }

// ------------------------------------------------------------------------------------------------ defaults
/** A plain outfit for an occasion and frame. */
export function defaultOutfit(kind, frame = 'f') {
  const D = C.outfitDefaults[kind]?.[frame] || C.outfitDefaults.everyday[frame];
  return { ...D };
}
/** A complete, ordinary look for a frame. */
export function defaultLook(frame = 'f') {
  const f = FRAMES.includes(frame) ? frame : 'f';
  return {
    v: LOOK_VERSION, frame: f, skin: C.defaults.skin, hair: C.defaults.hair[f], hairColor: C.defaults.hairColor, eyes: C.defaults.eyes,
    values: {}, colors: {},
    outfits: Object.fromEntries(OUTFIT_KINDS.map((k) => [k, defaultOutfit(k, f)])),
  };
}

/** A look with every field present and in range (unknown fields dropped, bad ones back to the default). */
export function normalizeLook(look) {
  const L = look && typeof look === 'object' ? look : {};
  const frame = FRAMES.includes(L.frame) ? L.frame : 'f', d = defaultLook(frame);
  const values = {};
  for (const [k, v] of Object.entries(L.values || {})) { const r = C.valueRange[k] || C.valueRange._; if (isNum(v) && C.lookValueIds.has(k)) values[k] = clamp(v, r[0], r[1]); }
  const colors = {};
  for (const [k, v] of Object.entries(L.colors || {})) if (isHex(v) && C.lookColorIds.has(k)) colors[k] = v.toLowerCase();
  const outfits = {};
  for (const k of OUTFIT_KINDS) {
    const o = L.outfits?.[k] || {}, od = d.outfits[k];
    outfits[k] = {
      style: OUTFITS[o.style] ? o.style : od.style,
      top: isHex(o.top) ? o.top.toLowerCase() : od.top,
      bottom: isHex(o.bottom) ? o.bottom.toLowerCase() : od.bottom,
      accent: isHex(o.accent) ? o.accent.toLowerCase() : od.accent,
      pattern: PATTERNS.includes(o.pattern) ? o.pattern : od.pattern,
      shoes: SHOES[o.shoes] ? o.shoes : od.shoes,
      shoesColor: isHex(o.shoesColor) ? o.shoesColor.toLowerCase() : od.shoesColor,
    };
  }
  return {
    v: LOOK_VERSION, frame,
    skin: isHex(L.skin) ? L.skin.toLowerCase() : d.skin,
    hair: HAIR[L.hair] ? L.hair : d.hair,
    hairColor: isHex(L.hairColor) ? L.hairColor.toLowerCase() : d.hairColor,
    eyes: isHex(L.eyes) ? L.eyes.toLowerCase() : d.eyes,
    values, colors, outfits,
  };
}

// ------------------------------------------------------------------------------------------------ to a figure spec
/** The base body for a look: the frame's base whose skin texture is nearest the look's skin. */
export function baseFor(look) {
  const L = lightness(look.skin || C.defaults.skin), tone = L < C.toneSplit ? 'deep' : 'light';
  const hit = Object.entries(PERSONS).find(([, p]) => p.base && p.frame === look.frame && p.tone === tone);
  return hit ? hit[0] : Object.keys(PERSONS).find((k) => PERSONS[k].base && PERSONS[k].frame === look.frame);
}
const item = (person, slot, base) => (person == null ? 'none' : person === base ? 'keep' : `${person}_${slot}`);

/**
 * The 3d_engine character spec a figure is shaped by (world_builder's controls), for a look at a life stage in an
 * outfit. -> { kind, version, base, values, colors, choices, scale }. scale: the figure's uniform scale on top (a
 * child is smaller than any morph makes them).
 */
export function toSpec(look0, o = {}) {
  const look = normalizeLook(look0), stage = STAGES.includes(o.age) ? o.age : 'adult', S = C.stages[stage];
  const kind = OUTFIT_KINDS.includes(o.outfit) ? o.outfit : 'everyday', fit = look.outfits[kind], st = OUTFITS[fit.style];
  const base = baseFor(look);
  const values = { ...look.values };
  for (const [k, v] of Object.entries(S.values)) values[k] = (values[k] || 0) * (S.keep ?? 1) + v; // the stage's shape over the look's own
  values.skin_mix = C.skinMix;
  let hairColor = look.hairColor;
  if (S.grey) hairColor = mixHex(hairColor, C.greyHair, S.grey);
  const colors = { ...look.colors, skin: look.skin, hair_color: hairColor, brow_color: mixHex(hairColor, '#000000', C.browDarken), iris: look.eyes };
  const choices = { hat: 'none', brows: 'keep', hair: look.hair === 'bald' ? 'none' : item(HAIR[look.hair].from, 'hair', base) };
  choices.suit = item(st.suit, 'suit', base);
  choices.shirt = st.shirt ? item(st.shirt, 'shirt', base) : 'none';
  choices.shoes = item(SHOES[fit.shoes].from, 'shoes', base);
  if (st.parts.includes('top')) { colors.shirt_color = fit.top; colors.suit_color = fit.bottom; }
  else colors.suit_color = fit.top;
  if (fit.pattern !== 'plain') {
    choices[st.parts.includes('top') ? 'shirt_pattern' : 'suit_pattern'] = fit.pattern;
    colors[st.parts.includes('top') ? 'shirt_color2' : 'suit_color2'] = fit.accent;
  }
  colors.shoes_color = fit.shoesColor;
  if (o.sleeves != null) values[st.parts.includes('top') ? 'shirt_sleeve' : 'suit_sleeve'] = o.sleeves;
  if (st.shape) Object.assign(values, st.shape);
  if (C.outfitShape[kind]) Object.assign(values, C.outfitShape[kind]);
  return { kind: 'character', version: 2, base, values, colors, choices, scale: S.scale, ...(st.detail ? { detail: { ...st.detail } } : {}) };
}

/** Every packed person a look needs at a stage in an outfit (to preload). */
export function personsFor(spec) {
  const out = new Set([spec.base]);
  for (const v of Object.values(spec.choices)) { const m = /^([a-z]+)_(suit|shirt|shoes|hair)$/.exec(v); if (m) out.add(m[1]); }
  return [...out];
}

/** A stable short key for any JSON value (key order sorted): two equal specs share one shaped figure. */
export function stableKey(v) {
  const s = stable(v); let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 + c, 2246822519) ^ (h2 >>> 13); }
  return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36);
}
function stable(v) {
  if (v == null || typeof v !== 'object') return JSON.stringify(v ?? null);
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}`;
}

// ------------------------------------------------------------------------------------------------ randomise and genes
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length) % arr.length];
/**
 * A random look. o: { frame, wildness 0..1 (0 = ordinary, 1 = the slider ends), from (keep its frame and outfits),
 * parts: ['body','face','hair','outfits'] (only these change; default all) }.
 */
export function randomLook(rng, o = {}) {
  const from = o.from ? normalizeLook(o.from) : null, frame = o.frame || from?.frame || pick(rng, FRAMES);
  const wild = clamp(o.wildness ?? C.random.wildness, 0, 1), parts = new Set(o.parts || ['body', 'face', 'hair', 'skin', 'outfits']);
  const out = from ? { ...from, frame, values: { ...from.values }, colors: { ...from.colors }, outfits: { ...from.outfits } } : defaultLook(frame);
  const span = (id) => { const r = C.valueRange[id] || C.valueRange._, human = C.random.human * (1 - wild) + Math.max(-r[0], r[1]) * wild; return [Math.max(r[0], -human), Math.min(r[1], human)]; };
  const roll = (id) => { const [lo, hi] = span(id); const v = lo + (hi - lo) * (rng() + rng()) / 2; return Math.round(v * 100) / 100; };
  for (const [part, ids] of Object.entries(C.randomIds)) {
    if (!parts.has(part)) continue;
    for (const id of ids) { if (rng() < C.random.touch[part]) out.values[id] = roll(id); else delete out.values[id]; }
  }
  if (parts.has('skin')) out.skin = pick(rng, C.palettes.skin);
  if (parts.has('face')) {
    out.eyes = pick(rng, C.palettes.eyes);
    const mk = rng() < C.random.makeup[frame];
    for (const k of ['lips_mix', 'blush', 'makeup_eyes']) if (mk) out.values[k] = Math.round((0.2 + 0.5 * rng()) * 100) / 100; else delete out.values[k];
    if (mk) { out.colors.lips = pick(rng, C.palettes.lips); out.colors.blush_color = pick(rng, C.palettes.blush); }
    out.values.freckles = rng() < C.random.freckles ? Math.round(rng() * 60) / 100 : 0;
    if (!out.values.freckles) delete out.values.freckles;
  }
  if (parts.has('hair')) { out.hair = pick(rng, C.hairByFrame[frame]); out.hairColor = pick(rng, wild > 0.6 ? C.palettes.hairAll : C.palettes.hair); }
  if (parts.has('outfits')) {
    for (const k of OUTFIT_KINDS) {
      const styles = Object.keys(OUTFITS).filter((s) => OUTFITS[s].kinds.includes(k) && C.styleFrames[s].includes(frame));
      const cl = C.palettes.cloth, style = pick(rng, styles.length ? styles : ['tee']);
      out.outfits[k] = { ...defaultOutfit(k, frame), style, top: pick(rng, cl), bottom: pick(rng, C.palettes.bottoms), accent: pick(rng, cl),
        pattern: rng() < C.random.pattern ? pick(rng, C.random.patterns) : 'plain', shoes: k === 'sleep' ? 'bare' : pick(rng, C.shoesByKind[k]), shoesColor: pick(rng, C.palettes.shoes) };
    }
  }
  return normalizeLook(out);
}

/**
 * A child's look from two parents' (genetics): each shape is a parent's value or a blend of both, nudged a little;
 * skin is a blend of the two tones; hair and eye colour come from one parent or the other. o: { frame, mutation }.
 */
export function inheritLook(a0, b0, rng, o = {}) {
  const a = normalizeLook(a0), b = normalizeLook(b0 || a0), frame = o.frame || pick(rng, FRAMES), mut = o.mutation ?? C.genes.mutation;
  const out = defaultLook(frame);
  const ids = new Set([...Object.keys(a.values), ...Object.keys(b.values)].filter((k) => !C.genes.skip.has(k)));
  for (const id of ids) {
    const va = a.values[id] || 0, vb = b.values[id] || 0, r = rng();
    let v = r < C.genes.fromA ? va : r < C.genes.fromA + C.genes.fromB ? vb : va + (vb - va) * rng();
    v += (rng() - 0.5) * 2 * mut;
    const R = C.valueRange[id] || C.valueRange._; v = clamp(Math.round(v * 100) / 100, R[0], R[1]);
    if (Math.abs(v) >= 0.01) out.values[id] = v;
  }
  out.skin = mixHex(a.skin, b.skin, clamp(0.5 + (rng() - 0.5) * C.genes.skinSpread, 0, 1));
  out.hairColor = rng() < 0.5 ? a.hairColor : b.hairColor;
  out.eyes = rng() < 0.5 ? a.eyes : b.eyes;
  const hairFrom = [a, b].find((p) => p.frame === frame);
  out.hair = hairFrom && C.hairByFrame[frame].includes(hairFrom.hair) ? hairFrom.hair : pick(rng, C.hairByFrame[frame]);
  if (rng() < C.genes.freckles && (a.values.freckles || b.values.freckles)) out.values.freckles = Math.max(a.values.freckles || 0, b.values.freckles || 0);
  return normalizeLook(out);
}
/**
 * Ready-made outfits the creator offers in one tap (an outfit: style, colours, pattern, shoes). kinds: the occasions
 * a look suits (the creator shows those for the occasion being dressed).
 */
export const PRESET_LOOKS = {
  casual: { label: 'Casual', kinds: ['everyday', 'athletic'], style: 'tee', top: '#f4f2ee', bottom: '#3b5b85', accent: '#f4f2ee', pattern: 'plain', shoes: 'sneakers', shoesColor: '#f4f4f2' },
  cozy: { label: 'Cozy', kinds: ['everyday'], style: 'knit', top: '#a9adb3', bottom: '#3b5b85', accent: '#f4f2ee', pattern: 'plain', shoes: 'sneakers', shoesColor: '#2b2b2f' },
  weekend: { label: 'Weekend', kinds: ['everyday'], style: 'jacket_jeans', top: '#4d6a8f', bottom: '#4d6a8f', accent: '#f4f2ee', pattern: 'plain', shoes: 'sneakers', shoesColor: '#f4f4f2' },
  bright: { label: 'Bright', kinds: ['everyday', 'athletic'], style: 'tee', top: '#ef6f5e', bottom: '#1f2633', accent: '#ffffff', pattern: 'plain', shoes: 'sneakers', shoesColor: '#f4f4f2' },
  summer: { label: 'Summer dress', kinds: ['everyday', 'formal'], style: 'sundress', top: '#9db59a', bottom: '#9db59a', accent: '#f4f2ee', pattern: 'plain', shoes: 'sneakers', shoesColor: '#f4f4f2' },
  smart: { label: 'Smart casual', kinds: ['everyday', 'formal'], style: 'shirt_jeans', top: '#c9d6e3', bottom: '#c9d6e3', accent: '#f4f2ee', pattern: 'plain', shoes: 'loafers', shoesColor: '#6b4a32' },
  office: { label: 'Office', kinds: ['formal'], style: 'tailored', top: '#2b2f3a', bottom: '#2b2f3a', accent: '#c9c3b0', pattern: 'plain', shoes: 'dress_shoes', shoesColor: '#1d1d22' },
  evening: { label: 'Evening', kinds: ['formal'], style: 'shift_dress', top: '#1e1e22', bottom: '#1e1e22', accent: '#c9c3b0', pattern: 'plain', shoes: 'dress_shoes', shoesColor: '#1d1d22' },
  sharp: { label: 'Sharp suit', kinds: ['formal'], style: 'suit', top: '#283048', bottom: '#283048', accent: '#c9c3b0', pattern: 'plain', shoes: 'oxfords', shoesColor: '#1d1d22' },
  sporty: { label: 'Sporty', kinds: ['athletic'], style: 'knit', top: '#2f80c9', bottom: '#23262e', accent: '#ffffff', pattern: 'plain', shoes: 'sneakers', shoesColor: '#f4f4f2' },
  lounge: { label: 'Loungewear', kinds: ['sleep'], style: 'tee', top: '#c9d6e3', bottom: '#5d6f86', accent: '#f4f2ee', pattern: 'plain', shoes: 'slippers', shoesColor: '#e9dccb' },
};
/** The preset looks for an occasion: [{ id, label }]. */
export function presetsFor(kind) { return Object.entries(PRESET_LOOKS).filter(([, p]) => p.kinds.includes(kind) && OUTFITS[p.style] && SHOES[p.shoes]).map(([id, p]) => ({ id, label: p.label })); }
/** The preset an outfit is exactly (style, colours in use, pattern, shoes), or null. */
export function presetOf(fit) {
  const same = (p) => ['style', 'pattern', 'shoes', 'shoesColor', 'top'].every((k) => p[k] === fit[k]) && (!OUTFITS[p.style]?.parts.includes('bottom') || p.bottom === fit.bottom);
  return Object.keys(PRESET_LOOKS).find((id) => same(PRESET_LOOKS[id])) || null;
}
/** A preset look's outfit (a fresh copy, without its label and kinds). */
export function presetOutfit(id) { const { label, kinds, ...o } = PRESET_LOOKS[id] || PRESET_LOOKS.casual; return { ...o }; }
