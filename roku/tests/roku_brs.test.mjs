// End to end for Neighborhood Lite on Roku: compile the BrightScript, run the sim unit tests and a scripted session
// in the brs-cli simulator, build the sideload zip and pass it through the security gate.
// Adapted from kart_roku tests/brs.test.mjs (source commit 235f725).
import { test } from 'node:test';
import assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdtempSync, symlinkSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, CONFIG, build, collect } from '../scripts/build.mjs';
import { checkZip } from '../scripts/check-package.mjs';
import { makeZip, readZip } from '../scripts/zip.mjs';
import { generate } from '../scripts/gen_catalog.mjs';

const bin = (name) => join(ROOT, 'node_modules', '.bin', name);
const run = (cmd, args, timeout = 300_000) => execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8', timeout, maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });

test('BrightScript passes the brighterscript compiler checks', () => {
  const out = run(bin('bsc'), ['--project', 'bsconfig.json', '--stagingDir', join(mkdtempSync(join(tmpdir(), 'bsc-')), 'stage')]);
  assert.doesNotMatch(out, /error BS\d+/, out);
});

test('sim rules: unit tests in the simulator (needs, free will, paths, job, bills, socials, fire)', () => {
  const out = run(bin('brs-cli'), ['-n', 'tests/sim_test.brs', 'source/config.brs', 'source/catalog_gen.brs', 'source/home.brs', 'source/sim.brs']);
  const m = out.match(/RESULT pass=(\d+) fail=(\d+)/);
  assert.ok(m, out);
  assert.equal(m[2], '0', out);
  assert.ok(Number(m[1]) >= 70, out);
});

test('the built zip runs a scripted session end to end', () => {
  const zip = build();
  const out = run(bin('brs-cli'), ['-n', '-k', 'autotest=1', zip], 600_000);
  assert.match(out, /AUTOTEST OK/, out);
  const m = out.match(/AUTOTEST frames=(\d+) menus=(\d+) orders=(\d+) views=(\d+) switched=(\d+) walls=(\w+) bought=(\d+) sold=(\d+) autos=(\d+)/);
  assert.ok(m, out);
  assert.ok(Number(m[2]) >= 2, 'opened action menus');
  assert.ok(Number(m[3]) >= 2, 'gave orders from menus');
  assert.equal(m[4], '4', 'turned the view all the way round');
  assert.equal(m[5], '1', 'switched neighbor');
  assert.equal(m[6], 'up', 'options menu changed the walls');
  assert.equal(m[7], '1', 'bought an item');
  assert.equal(m[8], '1', 'sold it again');
  assert.ok(Number(m[9]) >= 3, 'free will ran');
});

test('the zip passes the security gate and stays small', () => {
  const zip = readFileSync(build());
  const { problems, files } = checkZip(zip);
  assert.deepEqual(problems, []);
  assert.ok(zip.length < CONFIG.maxBytes);
  assert.ok(files.includes('manifest') && files.includes('source/main.brs'));
  assert.ok(files.every((f) => !f.startsWith('tests/') && !f.startsWith('node_modules/') && !f.startsWith('art_raw/')));
});

test('the security gate rejects secrets, network code and stray files', () => {
  const good = collect();
  const bad = (extra) => checkZip(makeZip([...good, ...extra])).problems.join('\n');
  assert.match(bad([{ name: 'source/net.brs', data: Buffer.from('x = CreateObject("roUrlTransfer")') }]), /roUrlTransfer/);
  assert.match(bad([{ name: 'source/net.brs', data: Buffer.from('x = CreateObject("ROURLTRANSFER")') }]), /roUrlTransfer/);
  assert.match(bad([{ name: 'source/net.brs', data: Buffer.from('u = "HTTPS://example.com"') }]), /https:\/\//);
  assert.match(bad([{ name: 'source/k.brs', data: Buffer.from('k = "ghp_' + 'a'.repeat(36) + '"') }]), /secret/);
  assert.match(bad([{ name: '.env', data: Buffer.from('X=1') }]), /not in an allowed folder/);
  assert.match(bad([{ name: 'source/run.sh', data: Buffer.from('echo') }]), /file type not allowed/);
  assert.match(checkZip(makeZip(good.filter((e) => e.name !== 'manifest'))).problems.join('\n'), /manifest missing/);
});

test('zip round-trips and builds are byte-identical', () => {
  const entries = [{ name: 'a.txt', data: Buffer.from('hello') }, { name: 'd/b.bin', data: Buffer.alloc(1000, 7) }];
  const back = readZip(makeZip(entries));
  assert.deepEqual(back.map((e) => [e.name, e.data.toString('hex')]), entries.map((e) => [e.name, e.data.toString('hex')]));
  assert.ok(readFileSync(build()).equals(readFileSync(build())));
});

test('build refuses symlinks in packaged folders', () => {
  const root = mkdtempSync(join(tmpdir(), 'pkg-'));
  for (const p of CONFIG.include) cpSync(join(ROOT, p), join(root, p), { recursive: true });
  symlinkSync('/etc/hostname', join(root, 'source', 'leak.brs'));
  assert.throws(() => collect(root), /symlinks are not allowed/);
});

test('the generated catalog matches the shared catalog', () => {
  assert.equal(readFileSync(join(ROOT, 'source/catalog_gen.brs'), 'utf8'), generate(), 'run node scripts/gen_catalog.mjs');
});

test('every sprite the game names exists in the atlas table', () => {
  const table = readFileSync(join(ROOT, 'source/sprites_gen.brs'), 'utf8');
  const has = (n) => table.includes(`t["${n}"]`);
  const content = JSON.parse(readFileSync(join(ROOT, 'scripts/sprites/content.json'), 'utf8'));
  for (const id of [...content.items, ...Object.keys(content.composites)]) for (let r = 0; r < 4; r++) assert.ok(has(`${id}_r${r}_00`), `${id} r${r}`);
  for (const nb of content.neighbors) for (const p of content.poses) for (let r = 0; r < 4; r++) assert.ok(has(`nb_${nb.id}_${p}_r${r}`), `${nb.id} ${p} ${r}`);
  for (const f of ['in', 'bath', 'out']) for (const a of ['a', 'b']) for (const k of ['wall_full', 'wall_stub', 'door_full', 'door_stub', 'window_full']) assert.ok(has(`wall_${k}_${f}_${a}`), `wall ${k} ${f} ${a}`);
  for (const u of ['cursor', 'cursor_ok', 'cursor_bad', 'ring', 'blob', 'privacy', 'panel', 'pointer', 'heart', 'bubble']) assert.ok(has(`ui_${u}`), u);
  for (const p of readZip(readFileSync(build())).map((e) => e.name).filter((n) => n.startsWith('images/atlas/'))) assert.ok(table.includes(`pkg:/${p}`), p);
});

test('manifest has the required keys', () => {
  const manifest = readFileSync(join(ROOT, 'manifest'), 'utf8');
  for (const k of CONFIG.manifestRequired) assert.match(manifest, new RegExp(`^${k}=\\S`, 'm'));
});
