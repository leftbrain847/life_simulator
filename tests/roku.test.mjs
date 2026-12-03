// Runs the Roku build's own tests (roku/tests: BrightScript compile, sim unit tests in the brs-cli simulator, a
// scripted session, the package security gate). Skipped when roku/node_modules is missing: install with
// `cd roku && npm ci` (brighterscript and brs-node live there, not in the root package).
import { test } from 'node:test';
import assert from 'node:assert';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROKU = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'roku');
const ready = existsSync(join(ROKU, 'node_modules', '.bin', 'brs-cli')) && existsSync(join(ROKU, 'node_modules', '.bin', 'bsc'));

if (!ready) {
  test.skip('roku: BrightScript build and tests (roku/node_modules missing; run `cd roku && npm ci`)', () => {});
} else {
  test('roku: BrightScript build and tests pass', { timeout: 1_200_000 }, () => {
    let out = '';
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT; // run as a standalone test run, not as a child of this one
    try {
      out = execFileSync(process.execPath, ['--test', '--test-reporter=tap', 'tests/roku_brs.test.mjs'], { cwd: ROKU, env, encoding: 'utf8', timeout: 1_200_000, maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) {
      assert.fail(`roku tests failed:\n${e.stdout || ''}\n${e.stderr || ''}`);
    }
    assert.match(out, /# fail 0/, out);
  });
}
