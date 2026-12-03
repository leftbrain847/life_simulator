// Figure build retries (src/render/people/retry.js): a growing wait, a stand-in after the last try, a new look starts over.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RETRY, newRetry, mayBuild, failed, succeeded } from '../src/render/people/retry.js';

test('a failed look waits longer each time, then gives up to a stand-in', () => {
  const r = newRetry();
  assert.equal(mayBuild(r, 'a', 0), true);
  let t = 0, waits = [];
  for (let i = 1; i <= RETRY.tries; i++) {
    const what = failed(r, 'a', t);
    assert.equal(what, i < RETRY.tries ? 'retry' : 'stand-in');
    assert.equal(mayBuild(r, 'a', t + 0.01), false, 'not again at once');
    waits.push(r.at - t); t = r.at;
    assert.equal(mayBuild(r, 'a', t), i < RETRY.tries);
  }
  for (let i = 1; i < waits.length; i++) assert.ok(waits[i] > waits[i - 1]);
  assert.equal(mayBuild(r, 'a', 1e9), false, 'given up for good on this look');
  assert.equal(mayBuild(r, 'b', t), true, 'a new look tries at once');
  failed(r, 'b', t); assert.equal(r.fails, 1);
  succeeded(r); assert.equal(mayBuild(r, 'b', t), true);
});
