// The one place the mechanism turns event kinds and action ids into words, through a swappable text table
// (src/content/texts.js by default). setTexts() lets another game supply its own.
import * as DEFAULT from '../content/texts.js';

let T = DEFAULT;
export function setTexts(table) { T = { ...DEFAULT, ...table }; }

const nameOf = (world) => (id) => {
  const n = world.neighbors[id];
  return n ? `${n.first} ${n.last}`.trim() : 'Someone';
};
const firstOf = (world) => (id) => world.neighbors[id]?.first || 'Someone';

export function eventText(world, key, params) {
  const f = T.EVENT_TEXT[key];
  if (!f) return key;
  try { return f(params, { name: nameOf(world), first: firstOf(world) }); } catch { return key; }
}

export function actionLabel(id, params = {}) {
  const l = T.ACTION_LABELS[id];
  if (l == null) return id;
  return typeof l === 'function' ? l(params) : l;
}

export const meals = () => T.MEALS;
export const status = (k) => T.STATUS[k] || k;
export const skillText = (s) => T.SKILL_LABELS[s] || s;
export const needText = (n) => T.NEED_LABELS[n] || n;
export const moodText = (id) => T.MOOD_LABELS[id] || id;
export const stageText = (age) => T.STAGE_LABELS?.[age] || age;
