// Seeded randomness. The world's whole random state is one uint32 in world.rng, so save/load and replay are exact.

export function seedState(seed) {
  // hash any seed (number or string) to a non-zero uint32
  let h = 2166136261 >>> 0;
  const s = String(seed);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h || 0x9e3779b9;
}

// mulberry32 step on world.rng; returns [0, 1)
export function rand(world) {
  let a = (world.rng = (world.rng + 0x6d2b79f5) >>> 0);
  a = Math.imul(a ^ (a >>> 15), a | 1);
  a ^= a + Math.imul(a ^ (a >>> 7), a | 61);
  return ((a ^ (a >>> 14)) >>> 0) / 4294967296;
}

export const chance = (world, p) => rand(world) < p;
export const randInt = (world, lo, hi) => lo + Math.floor(rand(world) * (hi - lo + 1));
export const randRange = (world, lo, hi) => lo + rand(world) * (hi - lo);
export const pick = (world, arr) => arr[Math.floor(rand(world) * arr.length)];

export function pickWeighted(world, items, weightOf) {
  let total = 0;
  for (const it of items) total += Math.max(0, weightOf(it));
  if (total <= 0) return items[0];
  let r = rand(world) * total;
  for (const it of items) { r -= Math.max(0, weightOf(it)); if (r <= 0) return it; }
  return items[items.length - 1];
}

// a standalone rng for content helpers that take "a passed rng"
export function makeRng(seed) {
  const box = { rng: seedState(seed) };
  return () => rand(box);
}
