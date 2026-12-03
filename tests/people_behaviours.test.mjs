// Which body each anim word gets (src/render/people/behaviours.js) and the world_builder layer machinery it rides on
// (vendor/world_builder/body_map.js): pure, no WebGL.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BEHAVIOURS, ANIM_WORDS, behaviourOf, itemFor, layersOf, seedOf } from '../src/render/people/behaviours.js';
import { blend, cycle } from '../vendor/world_builder/body_map.js';

const ARCH_WORDS = ['idle', 'walk', 'run', 'sit', 'sleep', 'eat', 'cook', 'shower', 'toilet', 'talk', 'laugh', 'wave', 'hug', 'kiss', 'argue', 'dance',
  'read', 'watch_tv', 'computer', 'exercise', 'clean', 'fix', 'play', 'cry', 'phone', 'paint', 'instrument', 'bath', 'think'];

test('every anim word in the contract has a behaviour; unknown words stand idle', () => {
  for (const w of ARCH_WORDS) assert.ok(ANIM_WORDS.includes(w), w);
  assert.equal(behaviourOf('juggle').name, 'idle');
  for (const w of ANIM_WORDS) assert.ok(['idle', 'walk', 'run', 'talk'].includes(behaviourOf(w).clip), w);
});

test('every layer a word uses exists in body_pose.js or poses.js', () => {
  const src = readFileSync(new URL('../vendor/world_builder/body_pose.js', import.meta.url), 'utf8') + readFileSync(new URL('../src/render/people/poses.js', import.meta.url), 'utf8');
  for (const l of layersOf()) assert.match(src, new RegExp(`\\n\\s+${l}\\(n, it, w`), l);
});

test('furniture: defaults where they stand, or what the sim says', () => {
  const tr = { x: 1, y: 3, z: 2, yaw: 0.5, speed: 0 }, n = { id: 'a', action: { anim: 'eat' } };
  const it = itemFor(n, tr, behaviourOf('eat'), { scale: 0.9, seed: 7 });
  assert.equal(it.sit, BEHAVIOURS.furniture.seat); assert.deepEqual(it.front, BEHAVIOURS.furniture.table);
  assert.equal(it.y, 3); assert.equal(it.sc, 0.9); assert.equal(it.heading, 0.5); assert.equal(it.bed, undefined);
  const told = itemFor({ action: { anim: 'eat', spot: { seat: 0.4, front: { ahead: 0.5, top: 0.7 } } } }, tr, behaviourOf('eat'));
  assert.equal(told.sit, 0.4); assert.deepEqual(told.front, { ahead: 0.5, top: 0.7 });
  const bed = itemFor({ action: { anim: 'sleep' } }, tr, behaviourOf('sleep'));
  assert.deepEqual(bed.bed, { x: 1, z: 2, top: BEHAVIOURS.furniture.bed.top, head: 0.5 + Math.PI }); // the sim faces a sleeper toward the bed's foot
  const named = itemFor({ action: { anim: 'sleep', spot: { bed: { x: 4, z: 5, head: 1 } } } }, tr, behaviourOf('sleep'));
  assert.deepEqual(named.bed, { x: 4, z: 5, top: BEHAVIOURS.furniture.bed.top, head: 1 });
  assert.equal(itemFor(n, tr, behaviourOf('walk')).gait, 1);
});

test('seeds are stable per id and differ between ids', () => {
  assert.equal(seedOf('n1'), seedOf('n1')); assert.notEqual(seedOf('n1'), seedOf('n2'));
});

test('layer weights ease in, hold steady at full, and ease out (body_map blend, local fix)', () => {
  const w = new Map(), seen = [];
  for (let i = 0; i < 8; i++) { blend(w, ['sit'], 0.1); seen.push(w.get('sit')); }
  assert.ok(seen.slice(3).every((x) => x === 1), `held: ${seen}`);
  for (let i = 0; i < 4; i++) blend(w, [], 0.1);
  assert.equal(w.has('sit'), false);
});

test('rhythms are deterministic in seed and time', () => {
  assert.equal(cycle(3, 1.25, [2, 0.5]), cycle(3, 1.25, [2, 0.5]));
  assert.ok(cycle(3, 1.25, [2, 0.5]) >= 0 && cycle(3, 1.25, [2, 0.5]) <= 1);
});
