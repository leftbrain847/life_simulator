// Skills 0..10 stored as a float level (3.4 = level 3, 40% to level 4). XP cost grows with the level.
import { SIM, SKILLS } from './config.js';
import { traitsOf, emit, fullName } from './world.js';
import { REWARDS } from '../content/aspirations.js';
import { addMoodlet } from './mood.js';
import { noteDeed } from './wants.js';

export { SKILLS };
export const skillLabel = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const skillLevel = (nb, s) => Math.floor(nb.skills[s] || 0);
export const minutesForLevel = (L) => SIM.skills.minutesBase * (1 + L * SIM.skills.growth);

export function skillMul(nb, skill) {
  let m = 1;
  for (const t of traitsOf(nb)) m *= t.skillMul?.[skill] ?? 1;
  for (const p of nb.perks || []) m *= REWARDS[p]?.perk?.skillMul ?? 1;
  if (nb.age === 'child') m *= skill === 'creativity' || skill === 'logic' ? 1.2 : 0.8;
  if (nb.age === 'elder') m *= 0.9;
  return m;
}

// practice: minutes of practice at rate (1 = normal). Returns levels gained (integer crossings).
export function practice(world, nb, skill, minutes, rate = 1) {
  if (!SKILLS.includes(skill) || nb.age === 'baby') return 0;
  let v = nb.skills[skill] || 0;
  if (v >= SIM.skills.max) return 0;
  let budget = minutes * rate * skillMul(nb, skill);
  const before = Math.floor(v);
  while (budget > 0 && v < SIM.skills.max) {
    const L = Math.floor(v);
    const need = (L + 1 - v) * minutesForLevel(L);
    if (budget >= need) { v = L + 1; budget -= need; } else { v += budget / minutesForLevel(L); budget = 0; }
  }
  nb.skills[skill] = Math.min(SIM.skills.max, v);
  const after = Math.floor(nb.skills[skill]);
  for (let L = before + 1; L <= after; L++) {
    emit(world, 'skill', nb.id, `${fullName(nb)} reached ${skillLabel(skill)} ${L}.`, { skill, level: L });
    addMoodlet(world, nb, 'skill_up');
    noteDeed(world, nb, { type: 'skill_up', skill, level: L });
  }
  return after - before;
}
