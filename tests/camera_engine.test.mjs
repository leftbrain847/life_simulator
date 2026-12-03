// The game's camera is the engine's dollhouse rig with LIVE.camera: walls up keep it above the walls.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDollhouseRig, keyStep } from '../src/render/camera.js';
import { LIVE } from '../src/app/config.js';

test('LIVE.camera on the engine rig: walls up lift the lowest tilt, keys use the game names', () => {
  const rig = createDollhouseRig(LIVE.camera);
  rig.setWalls('cutaway'); rig.tilt(-10); assert.equal(rig.goal.pitch, LIVE.camera.pitch.min);
  rig.setWalls('up'); assert.equal(rig.goal.pitch, LIVE.camera.wallsUp.pitch);
  rig.setFocus(0, 0, true); rig.setView({ yaw: 0 }); const d = rig.goal.dist;
  keyStep(rig, new Set(['forward']), 0.1, LIVE.camera);
  assert.ok(Math.abs(rig.goal.z + LIVE.camera.keyPan * d * 0.1) < 1e-9);
});
