// HUD helpers (no DOM): clock text, money, need colours, relationships, pie layout, camera rig and gestures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clockOf, money, needColor, pretty, moodWord, relWord, relationsOf, skillOf, eventsFor, actionLabel, toastPlan } from '../src/ui/format.js';
import { pieLayout, pieChoices } from '../src/ui/pie.js';
import { actionIcon, icon, hasIcon } from '../src/ui/icons.js';
import { createDollhouseRig, createGestures, keyStep } from '../src/render/camera.js';
import { LIVE } from '../src/app/config.js';

test('clock: day, weekday and 12-hour time from game minutes', () => {
  assert.deepEqual((({ day, short, time, ampm }) => ({ day, short, time, ampm }))(clockOf(6 * 60)), { day: 1, short: 'Mon', time: '6:00', ampm: 'AM' });
  const c = clockOf(1440 + 13 * 60 + 5); assert.equal(c.day, 2); assert.equal(c.short, 'Tue'); assert.equal(c.time, '1:05'); assert.equal(c.ampm, 'PM');
  assert.equal(clockOf(0).time, '12:00'); assert.equal(clockOf(12 * 60).ampm, 'PM');
});

test('money and labels', () => {
  assert.equal(money(20000), '$20,000'); assert.equal(money(-50.4), '-$50'); assert.equal(money(0), '$0');
  assert.equal(pretty('grab_snack'), 'Grab Snack');
  assert.equal(actionLabel({ interaction: 'take_shower' }), 'Take Shower'); assert.equal(actionLabel({ label: 'Nap', interaction: 'nap' }), 'Nap');
});

test('need colours run red to green', () => {
  assert.equal(needColor(0), LIVE.ui.needColors[0]); assert.equal(needColor(100), LIVE.ui.needColors.at(-1));
  assert.equal(needColor(-20), needColor(0)); assert.match(needColor(37), /^#[0-9a-f]{6}$/);
});

test('mood and relationship words', () => {
  assert.equal(moodWord(80), 'Elated'); assert.equal(moodWord(-90), 'Miserable'); assert.equal(moodWord(0), 'Fine');
  assert.equal(relWord({ friendship: 80, romance: 0 }), 'Best friend');
  assert.equal(relWord({ friendship: 10, romance: 70 }), 'Sweetheart');
  assert.equal(relWord({ friendship: 10, romance: 0, flags: ['married'] }), 'Spouse');
  assert.equal(relWord({ friendship: -60, romance: 0 }), 'Rival');
  const rels = { 'a|b': { a: 'a', b: 'b', friendship: 10, romance: 0 }, 'a|c': { a: 'a', b: 'c', friendship: 70, romance: 20 }, 'b|c': { a: 'b', b: 'c', friendship: 5, romance: 0 } };
  assert.deepEqual(relationsOf(rels, 'a').map((r) => r.other), ['c', 'b']);
});

test('skills read numbers or {level, xp}', () => {
  assert.deepEqual(skillOf(3.25), { level: 3, progress: 0.25 });
  assert.deepEqual(skillOf({ level: 4, xp: 30, next: 60 }), { level: 4, progress: 0.5 });
  assert.deepEqual(skillOf(undefined), { level: 0, progress: 0 });
});

test('toasts only for the played household', () => {
  const ev = [{ who: 'n1', text: 'a' }, { who: 'n9', text: 'b' }, { who: null, text: 'c' }, { who: null, household: 'h2', text: 'd' }, { who: ['n9', 'n2'], text: 'e' }];
  assert.deepEqual(eventsFor(ev, ['n1', 'n2'], 'h1').map((e) => e.text), ['a', 'c', 'e']);
});

test('icons: every action gets one', () => {
  assert.equal(actionIcon({ interaction: 'cook_meal' }), 'cook');
  assert.equal(actionIcon({ interaction: 'kiss' }), 'heart');
  assert.equal(actionIcon({ interaction: 'mystery', anim: 'read' }), 'book');
  assert.ok(hasIcon('hunger') && icon('nope').includes('<svg'));
});

test('pie layout: items ring the hub and stay on screen', () => {
  for (const [x, y] of [[5, 5], [385, 840], [200, 400]]) {
    const L = pieLayout(8, x, y, 112, 390, 844, 70, 130);
    assert.equal(L.items.length, 8);
    for (const it of L.items) { assert.ok(it.x - 65 >= 0 && it.x + 65 <= 390, `x ${it.x}`); assert.ok(it.y >= 0 && it.y <= 844, `y ${it.y}`); }
    assert.ok(L.items[0].y < L.cy, 'the first item is at the top');
  }
});

test('pie layout: no two choices overlap, on a phone or a desktop, few or many', () => {
  for (const [w, h, itemW, r] of [[390, 844, 130, 112], [390, 844, LIVE.ui.pieItemWidth.phone, 112], [1440, 900, LIVE.ui.pieItemWidth.desktop, 124], [844, 390, 160, 124], [1440, 900, 160, 124]]) {
    for (const n of [2, 4, 6, 9]) {
      const L = pieLayout(n, w * 0.8, h * 0.85, r, w, h, 70, itemW);
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const a = L.items[i], b = L.items[j];
        assert.ok(Math.abs(a.x - b.x) >= itemW - 1 || Math.abs(a.y - b.y) >= 60, `${w}x${h} n=${n}: ${i} and ${j} overlap`);
      }
      for (const it of L.items) assert.ok(it.x - itemW / 2 >= 0 && it.x + itemW / 2 <= w && it.y - 30 >= 0 && it.y + 30 <= h, `${w}x${h} n=${n}: off screen`);
    }
  }
});

test('camera rig: limits, follow, easing and save state', () => {
  const rig = createDollhouseRig(LIVE.camera);
  rig.setView({ pitch: 9, dist: 1000 });
  assert.equal(rig.goal.pitch, LIVE.camera.pitch.max); assert.equal(rig.goal.dist, LIVE.camera.dist.max);
  rig.setBounds({ minX: 0, maxX: 10, minZ: 0, maxZ: 10 }); rig.setFocus(50, -5);
  assert.deepEqual([rig.goal.x, rig.goal.z], [10, 0]);
  rig.snap(); let v = rig.update(0.016);
  assert.ok(v.pos.y > 0, 'camera above the ground'); assert.deepEqual(v.look, { x: 10, y: 0, z: 0 });
  rig.follow(() => ({ x: 4, z: 6 })); for (let i = 0; i < 200; i++) v = rig.update(0.05);
  assert.ok(Math.abs(v.look.x - 4) < 1e-3 && Math.abs(v.look.z - 6) < 1e-3);
  rig.pan(30, 0); assert.equal(rig.following, false, 'panning lets go');
  const s = rig.state; const r2 = createDollhouseRig(LIVE.camera); r2.state = s; assert.deepEqual(r2.state, s);
});

test('camera rig: panning right moves the focus to the left of the view', () => {
  const rig = createDollhouseRig(LIVE.camera); rig.setView({ yaw: 0 }); rig.setFocus(0, 0);
  rig.pan(100, 0); assert.ok(rig.goal.x < 0 && Math.abs(rig.goal.z) < 1e-9);
  rig.setFocus(0, 0); rig.move(0, 1); assert.ok(rig.goal.z < 0, 'forward is away from the camera');
});

test('gestures: tap, drag, right-drag rotate, pinch zoom, long press', () => {
  const rig = createDollhouseRig(LIVE.camera), g = createGestures(rig, LIVE.camera);
  g.down({ id: 1, x: 100, y: 100, button: 0, pointerType: 'mouse' }, 0);
  assert.equal(g.up({ id: 1, x: 102, y: 101 }, 100), 'tap');
  g.down({ id: 1, x: 100, y: 100, button: 0, pointerType: 'mouse' }, 0);
  const x0 = rig.goal.x; g.move({ id: 1, x: 200, y: 100 }); assert.equal(g.up({ id: 1, x: 200, y: 100 }, 50), null); assert.notEqual(rig.goal.x, x0);
  const yaw = rig.goal.yaw; g.down({ id: 1, x: 0, y: 0, button: 2, pointerType: 'mouse' }, 0); g.move({ id: 1, x: 80, y: 0 }); g.up({ id: 1, x: 80, y: 0 }); assert.notEqual(rig.goal.yaw, yaw);
  const d = rig.goal.dist; g.down({ id: 1, x: 100, y: 100, pointerType: 'touch' }, 0); g.down({ id: 2, x: 200, y: 100, pointerType: 'touch' }, 0);
  g.move({ id: 2, x: 300, y: 100 }); assert.ok(rig.goal.dist < d, 'spreading fingers zooms in'); g.up({ id: 2 }); assert.equal(g.up({ id: 1 }), null, 'a pinch is not a tap');
  g.down({ id: 3, x: 10, y: 10, pointerType: 'touch' }, 0); assert.equal(g.up({ id: 3, x: 10, y: 10 }, 900), 'long');
  const z = rig.goal.dist; g.wheel(100); assert.ok(rig.goal.dist > z, 'wheel down zooms out');
});

test('camera rig: runs on its own defaults (game-agnostic)', async () => {
  const { DOLLHOUSE } = await import('../src/render/camera.js');
  const rig = createDollhouseRig(); rig.setView({ dist: 1e6 }); assert.equal(rig.goal.dist, DOLLHOUSE.dist.max);
});

test('camera keys: held actions pan, turn and zoom', () => {
  const rig = createDollhouseRig(LIVE.camera); rig.setView({ yaw: 0 }); rig.setFocus(0, 0);
  const d = rig.goal.dist, y = rig.goal.yaw;
  keyStep(rig, new Set(['right', 'rotL', 'in']), 0.5, LIVE.camera);
  assert.ok(rig.goal.x > 0); assert.ok(rig.goal.yaw > y); assert.ok(rig.goal.dist < d);
  keyStep(rig, new Set(), 1); // nothing held: nothing moves
});

test('pie choices: a shared reason becomes one note; possible choices first; a couple of other greyed ones stay', () => {
  const busy = (id) => ({ id, label: id, disabled: 'Busy talking' });
  const r = pieChoices([busy('chat'), { id: '__select', label: 'Switch' }, busy('hug'), busy('joke'), { id: 'wave', label: 'Wave', disabled: 'Too far' }, { id: 'x', label: 'X', disabled: 'Too tired' }, { id: 'y', label: 'Y', disabled: 'Not now' }]);
  assert.equal(r.note, 'Busy talking');
  assert.deepEqual(r.items.map((i) => i.id), ['__select', 'wave', 'x']);
  assert.equal(r.hidden, 4);
  // nothing shared: no note, everything possible stays
  const s = pieChoices([{ id: 'a', label: 'A' }, { id: 'b', label: 'B', disabled: 'Too tired' }]);
  assert.equal(s.note, '');
  assert.deepEqual(s.items.map((i) => i.id), ['a', 'b']);
  // all busy: just the note
  const t = pieChoices([busy('a'), busy('b')]);
  assert.deepEqual([t.note, t.items.length], ['Busy talking', 0]);
});

test('toasts: quiet kinds go to the log only, wants in one batch add up, repeats show once', () => {
  const p = toastPlan([
    { kind: 'want', who: 'a', text: '"Shower" done! +50 points', points: 50 },
    { kind: 'meal', who: 'a', text: 'Tess made Stew.' },
    { kind: 'want', who: 'b', text: '"Chat" done! +75 points', points: 75 },
    { kind: 'broken', who: null, text: 'The toilet broke.' },
    { kind: 'broken', who: null, text: 'The toilet broke.' },
  ], { quiet: ['meal'] });
  assert.deepEqual(p.map((x) => [x.kind, x.quiet]), [['want', false], ['meal', true], ['broken', false]]);
  assert.equal(p[0].text, '2 wants done! +125 points');
  assert.equal(p[0].who, null);
});

test('pie columns leave room above the top row for the name and note', () => {
  const L = pieLayout(3, 200, 120, 112, 390, 844, 70, 150);
  const top = Math.min(...L.items.map((i) => i.y)) - L.cy;
  assert.ok(L.labelY != null && L.labelY + 26 + 24 <= top - 22, `name ${L.labelY} above row ${top}`);
  assert.ok(L.cy + L.labelY >= 0, 'name on screen');
  assert.equal(pieLayout(4, 600, 400, 112, 1200, 800).labelY, null);
});

test('loading progress: weighted steps, empty steps count as done', async () => {
  const { progressOf } = await import('../src/ui/loading.js');
  assert.equal(progressOf([{ done: 0, total: 7 }]), 0);
  assert.equal(progressOf([{ done: 7, total: 7 }]), 1);
  assert.equal(progressOf([{ done: 1, total: 1, weight: 1 }, { done: 1, total: 2, weight: 2 }]), 2 / 3);
  assert.equal(progressOf([{ done: 0, total: 0 }]), 1);
  assert.equal(progressOf([{ done: 9, total: 3 }]), 1);
});

test('installable: the manifest and icons are self-hosted, with relative paths (works under /life_simulator/)', async () => {
  const { readFileSync, existsSync } = await import('node:fs');
  const root = new URL('../', import.meta.url);
  const m = JSON.parse(readFileSync(new URL('public/manifest.webmanifest', root), 'utf8'));
  assert.equal(m.start_url, './'); assert.equal(m.scope, './'); assert.equal(m.display, 'standalone');
  for (const k of ['theme_color', 'background_color']) assert.match(m[k], /^#[0-9a-f]{6}$/);
  const sizes = m.icons.map((i) => i.sizes);
  assert.ok(sizes.includes('192x192') && sizes.includes('512x512') && m.icons.some((i) => i.purpose === 'maskable'));
  for (const i of m.icons) { assert.ok(!/^(\/|https?:)/.test(i.src), `${i.src} is relative`); assert.ok(existsSync(new URL(`public/${i.src}`, root)), `${i.src} exists`); }
  const html = readFileSync(new URL('index.html', root), 'utf8');
  for (const [, href] of html.matchAll(/(?:href|src)="([^"]+)"/g)) assert.ok(href.startsWith('./'), `${href} is relative`);
  assert.ok(!/serviceWorker/.test(readFileSync(new URL('src/main.js', root), 'utf8')), 'no service worker');
});

test('portraits follow the look: skin, hair colour and style, eyes, everyday top', async () => {
  const { portraitColors, portraitSvg, hairStyleOf } = await import('../src/ui/portrait.js');
  const look = { skin: '#8a5a3b', hair: 'bun', hairColor: '#a33b2b', eyes: '#3a7d44', outfits: { everyday: { top: '#123456' } } };
  const n = { id: 'n1', age: 'adult', gender: 'f', look };
  const c = portraitColors(n);
  assert.equal(c.skin, '#8a5a3b'); assert.equal(c.hair, '#a33b2b'); assert.equal(c.eyes, '#3a7d44'); assert.equal(c.shirt, '#123456');
  assert.equal(hairStyleOf(n), 'bun');
  const svg = portraitSvg(n);
  for (const col of ['#8a5a3b', '#a33b2b', '#3a7d44', '#123456']) assert.ok(svg.includes(col), col);
  assert.ok(!portraitSvg({ ...n, look: { ...look, hair: 'bald' } }).includes('#a33b2b'), 'bald: no hair drawn');
  assert.ok(['crop', 'side_part', 'bob', 'ponytail', 'bun', 'curled_bob'].includes(hairStyleOf({ id: 'x', gender: 'm' })));
});
