// The pure parts of Neighbors in the world: following the sim (track.js) and what floats over a head (icons.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { TRACK, newTrack, stepTrack, animOf, target } from '../src/render/people/track.js';
import { iconFor, moodColor, DOING, WANT, ICONS } from '../src/render/people/icons.js';
import { ANIM_WORDS } from '../src/render/people/behaviours.js';

const n = (o = {}) => ({ id: 'a', pos: { x: 0, z: 0, level: 0 }, facing: 0, action: { anim: 'idle' }, ...o });

test('a track starts where the sim has them, a level up is levelHeight higher', () => {
  const tr = newTrack(n({ pos: { x: 2, z: -1, level: 1 }, facing: 1.2 }));
  assert.deepEqual([tr.x, tr.y, tr.z, tr.yaw, tr.speed], [2, TRACK.levelHeight, -1, 1.2, 0]);
  assert.equal(target(n({ pos: { x: 0, z: 0 } })).y, 0);
});

test('the drawn position eases toward the sim and faces the way it moves', () => {
  const tr = newTrack(n()), dt = 1 / 30;
  let x = 0;
  for (let i = 0; i < 60; i++) { x += 1.2 * dt; stepTrack(tr, n({ pos: { x, z: 0, level: 0 } }), dt); }
  assert.ok(Math.abs(tr.x - x) < 0.2, 'close behind');
  assert.ok(Math.abs(tr.speed - 1.2) < 0.2, `speed ${tr.speed}`);
  assert.ok(Math.abs(tr.yaw - Math.PI / 2) < 0.05, 'moving +x faces +x');
  assert.equal(animOf(n({ action: { anim: 'idle' } }), tr), 'walk');
});

test('a jump further than snap teleports; standing takes the sim facing', () => {
  const tr = newTrack(n());
  stepTrack(tr, n({ pos: { x: 10, z: 0, level: 0 }, facing: -0.5 }), 1 / 30);
  assert.equal(tr.x, 10); assert.equal(tr.speed, 0); assert.equal(tr.yaw, -0.5);
  for (let i = 0; i < 90; i++) stepTrack(tr, n({ pos: { x: 10, z: 0, level: 0 }, facing: 2 }), 1 / 30);
  assert.ok(Math.abs(tr.yaw - 2) < 0.01);
});

test('anim: moving fast is a run, standing never walks, anything else plays as given', () => {
  assert.equal(animOf(n({ action: { anim: 'walk' } }), { speed: 0 }), 'idle');
  assert.equal(animOf(n({ action: { anim: 'run' } }), { speed: 0 }), 'idle');
  assert.equal(animOf(n({ action: null }), { speed: 0 }), 'idle');
  assert.equal(animOf(n({ action: { anim: 'walk' } }), { speed: TRACK.runSpeed + 0.5 }), 'run');
  assert.equal(animOf(n({ action: { anim: 'run' } }), { speed: 1 }), 'run');
  for (const a of ANIM_WORDS.filter((w) => w !== 'walk' && w !== 'run')) assert.equal(animOf(n({ action: { anim: a } }), { speed: 0 }), a);
});

test('bubble icon: interaction first, then anim word, then the lowest need under the threshold', () => {
  assert.equal(iconFor(n({ action: { interaction: 'cook_meal', anim: 'cook' } })), DOING.cook_meal);
  assert.equal(iconFor(n({ action: { interaction: 'unknown_thing', anim: 'read' } })), DOING.read);
  assert.equal(iconFor(n({ action: { anim: 'idle' }, needs: { hunger: 20, energy: 10, fun: 90 } })), WANT.energy);
  assert.equal(iconFor(n({ action: { anim: 'idle' }, needs: { hunger: ICONS.wantBelow + 1 } })), null);
  assert.equal(iconFor({}), null);
});

test('mood colour runs red, amber, green and clamps', () => {
  assert.equal(moodColor(-100), '#e25555'); assert.equal(moodColor(0), '#f0be46'); assert.equal(moodColor(100), '#56c878');
  assert.equal(moodColor(-500), moodColor(-100)); assert.equal(moodColor(undefined), moodColor(0));
  assert.match(moodColor(37), /^#[0-9a-f]{6}$/);
});

test('once the sim says they are doing their action, a drifting track does not walk', async () => {
  const { isMoving } = await import('../src/render/people/track.js');
  const tr = { x: 0, y: 0, z: 0, yaw: 0, speed: 0.3 };
  assert.equal(isMoving({ action: { anim: 'shower', phase: 'walk' } }, tr), true);
  assert.equal(isMoving({ action: { anim: 'shower', phase: 'do' } }, tr), false);
  assert.equal(animOf({ action: { anim: 'shower', phase: 'do' } }, tr), 'shower');
});
