// A day at work tires a Neighbor but leaves them an evening: from full needs, the longest shift of every career (the
// engine's per-hour work toll plus the career's own workNeeds) ends with energy and hygiene well above the floor that
// sends them straight to bed unwashed (the Whitlock playtest: a lawyer home at energy 12, hygiene 3 by 2 am).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CAREERS } from '../src/content/careers.js';
import { SIM } from '../vendor/world_builder/engine/household/config.js';

const LEFT = { energy: 35, hygiene: 45, fun: 30, hunger: 30 };

test('careers: the longest shift of every job leaves energy, hygiene, fun and hunger for the evening', () => {
  const base = SIM.careers.workNeedsPerHour;
  for (const c of Object.values(CAREERS)) {
    const hours = Math.max(...c.levels.map((l) => l.hours));
    for (const [need, min] of Object.entries(LEFT)) {
      const left = 100 + ((base[need] || 0) + (c.workNeeds[need] || 0)) * hours;
      assert.ok(left >= min, `${c.id}: ${need} ${left.toFixed(0)} after ${hours} h (want >= ${min})`);
    }
  }
});
