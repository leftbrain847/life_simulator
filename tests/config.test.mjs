import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../src/config.js';

test('config: speeds start paused and rise', () => {
  assert.equal(CONFIG.time.speeds[0], 0);
  for (let i = 1; i < CONFIG.time.speeds.length; i++) assert.ok(CONFIG.time.speeds[i] > CONFIG.time.speeds[i - 1]);
});
