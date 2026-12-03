// Time of day: sky colours, sun direction and strength, and how "night" it is, from the game clock. Pure.
import { LIVE } from './config.js';

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const toHex = (c) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
export const mixHex = (a, b, t) => { const x = hex(a), y = hex(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Hour of the day (0..24, fractional) from world.t in game minutes. */
export const hourOf = (t) => (((t / 60) % 24) + 24) % 24;

/** The sky keyframes blended at this hour: { top, horizon, sun, sunI, hemiSky, hemiGround, hemiI, fog, night }. */
export function skyAt(hour, keys = LIVE.sky) {
  let i = 0; while (i < keys.length - 2 && keys[i + 1].h <= hour) i++;
  const a = keys[i], b = keys[i + 1], t = Math.max(0, Math.min(1, (hour - a.h) / (b.h - a.h || 1)));
  const out = {};
  for (const k of Object.keys(a)) { if (k === 'h') continue; out[k] = typeof a[k] === 'string' ? mixHex(a[k], b[k], t) : a[k] + (b[k] - a[k]) * t; }
  return out;
}

/**
 * Where the light comes from (a unit vector pointing from the scene towards the light): the sun's arc from east (+x)
 * at sunrise over the south (+z) to the west at sunset; at night the moon, high in the south-west. Blends across dusk.
 */
export function lightDir(hour, cfg = LIVE.sun) {
  const span = cfg.sunset - cfg.sunrise, f = (hour - cfg.sunrise) / span;
  const day = f > 0 && f < 1;
  const a = Math.PI * Math.max(0, Math.min(1, f)), e = Math.max(0.12, Math.sin(a) * cfg.maxElevation);
  const sun = norm([Math.cos(a) * Math.cos(e), Math.sin(e), cfg.azimuth * Math.cos(e)]);
  const moon = norm([-0.45, Math.sin(cfg.moonElevation), 0.6]);
  const w = day ? Math.min(smooth(0, 0.03, f), smooth(1, 0.97, f)) : 0; // 1 in the day, 0 at night
  return { dir: norm(sun.map((v, i) => v * w + moon[i] * (1 - w))), sunUp: w };
}
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };

/** 0 by day, 1 at night: lamps, window glow, street lights. */
export function nightOf(hour) { return skyAt(hour).night; }

/** How golden the light is (0..1): highest a little after sunrise and before sunset, none at midday or night. */
export function goldenOf(hour, S = LIVE.sun) {
  const d = Math.min(Math.abs(hour - (S.sunrise + 0.8)), Math.abs(hour - (S.sunset - 0.8)));
  return Math.max(0, 1 - d / 1.6);
}
