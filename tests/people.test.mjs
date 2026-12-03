// Neighbors' looks (src/render/people/spec.js) and motions (src/render/people/motions.js): pure, no WebGL.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { defaultLook, normalizeLook, toSpec, randomLook, inheritLook, baseFor, personsFor, stableKey, PERSONS, OUTFITS, HAIR, SHOES, OUTFIT_KINDS, STAGES, lightness } from '../src/render/people/spec.js';
import { MOTIONS, clipFor, resolveChannels } from '../src/render/people/motions.js';
import { ANIM_WORDS, BEHAVIOURS, behaviourOf } from '../src/render/people/behaviours.js';
import { limitsOf, isAngleChannel, keyedClip } from '../vendor/3d_engine/motion_author.js';
import { PEOPLE_CONFIG } from '../src/render/people/config.js';

const rngOf = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const ASSETS = new URL('../public/assets/people/', import.meta.url);

test('every packed person a look can name ships, with its garments', () => {
  for (const id of Object.keys(PERSONS)) {
    assert.ok(existsSync(new URL(`${id}/${id}.gltf`, ASSETS)), `${id}.gltf`);
    assert.ok(existsSync(new URL(`${id}/${id}.s.gltf`, ASSETS)), `${id}.s.gltf (phones)`);
  }
  const meshes = (id) => JSON.parse(readFileSync(new URL(`${id}.json`, ASSETS))).meshes;
  for (const o of Object.values(OUTFITS)) { assert.ok(meshes(o.suit).includes('suit')); if (o.shirt) assert.ok(meshes(o.shirt).includes('shirt'), o.label); }
  for (const h of Object.values(HAIR)) if (h.from) assert.ok(meshes(h.from).includes('hair'));
  for (const s of Object.values(SHOES)) if (s.from) assert.ok(meshes(s.from).includes('shoes'));
  assert.ok(existsSync(new URL('morphs.gltf', ASSETS)));
});

test('a default look is complete and normalizes to itself', () => {
  for (const f of ['f', 'm']) {
    const L = defaultLook(f);
    assert.deepEqual(normalizeLook(L), L);
    assert.deepEqual(Object.keys(L.outfits), OUTFIT_KINDS);
  }
});

test('normalizeLook drops junk and clamps', () => {
  const L = normalizeLook({ frame: 'q', skin: 'red', hair: 'mohawk', values: { height: 9, bogus: 1, nose_length: 'x' }, colors: { lips: '#AABBCC', skin: '#000000' }, outfits: { formal: { style: 'cape', top: '#123456' } } });
  assert.equal(L.frame, 'f');
  assert.equal(L.skin, PEOPLE_CONFIG.defaults.skin);
  assert.equal(L.hair, PEOPLE_CONFIG.defaults.hair.f);
  assert.equal(L.values.height, PEOPLE_CONFIG.valueRange._[1]);
  assert.ok(!('bogus' in L.values) && !('nose_length' in L.values));
  assert.deepEqual(L.colors, { lips: '#aabbcc' });
  assert.equal(L.outfits.formal.top, '#123456');
  assert.ok(OUTFITS[L.outfits.formal.style]);
});

test('toSpec picks the base by frame and skin tone, and names only shipped garments', () => {
  const light = { ...defaultLook('f'), skin: '#f3d9c6' }, deep = { ...defaultLook('m'), skin: '#5a3726' };
  assert.equal(PERSONS[baseFor(light)].frame, 'f'); assert.equal(PERSONS[baseFor(light)].tone, 'light');
  assert.equal(PERSONS[baseFor(deep)].frame, 'm'); assert.equal(PERSONS[baseFor(deep)].tone, 'deep');
  for (const age of STAGES) for (const outfit of OUTFIT_KINDS) for (const look of [light, deep]) {
    const s = toSpec(look, { age, outfit });
    for (const p of personsFor(s)) assert.ok(PERSONS[p], `${p} ships`);
    assert.equal(s.choices.hat, 'none');
    assert.ok(s.scale > 0.5 && s.scale <= 1);
  }
  // a child is shaped younger and drawn smaller than an adult; an elder greys
  const c = toSpec(light, { age: 'child' }), a = toSpec(light, { age: 'adult' }), e = toSpec(light, { age: 'elder' });
  assert.ok(c.values.age < 0 && c.scale < a.scale);
  assert.ok(e.values.age > 0);
  assert.ok(lightness(e.colors.hair_color) > lightness(a.colors.hair_color));
  // sleepwear is the tee in soft colours with slippers
  const sl = toSpec(light, { outfit: 'sleep' });
  assert.equal(sl.choices.shoes.split('_')[0], SHOES.slippers.from);
});

test('the same spec has the same key; a changed one another', () => {
  const a = toSpec(defaultLook('f')), b = toSpec(defaultLook('f'));
  assert.equal(stableKey(a), stableKey(b));
  assert.notEqual(stableKey(a), stableKey(toSpec({ ...defaultLook('f'), hair: 'ponytail' })));
});

test('randomLook is deterministic per seed, in range, and wildness widens it', () => {
  const a = randomLook(rngOf(5), { frame: 'm' }), b = randomLook(rngOf(5), { frame: 'm' });
  assert.deepEqual(a, b);
  assert.deepEqual(normalizeLook(a), a);
  const spread = (w) => { let s = 0; for (let i = 1; i < 40; i++) { const L = randomLook(rngOf(i), { wildness: w }); s += Math.abs(L.values.height || 0) + Math.abs(L.values.nose_length || 0); } return s; };
  assert.ok(spread(1) > spread(0) * 1.3);
  // parts: only the face changes
  const from = randomLook(rngOf(9), { frame: 'f' }), face = randomLook(rngOf(10), { from, parts: ['face'] });
  assert.equal(face.hair, from.hair); assert.deepEqual(face.outfits, from.outfits);
  for (const id of PEOPLE_CONFIG.bodyIds) assert.equal(face.values[id], from.values[id]);
});

test('a child inherits from both parents', () => {
  const ma = { ...defaultLook('f'), skin: '#f3d9c6', eyes: '#3b6b8a', values: { nose_length: 1, height: 0.5 } };
  const pa = { ...defaultLook('m'), skin: '#5a3726', eyes: '#3b2a1e', values: { nose_length: -1, jaw_width: 0.8 } };
  for (let s = 1; s < 30; s++) {
    const k = inheritLook(ma, pa, rngOf(s));
    const L = lightness(k.skin); assert.ok(L <= lightness(ma.skin) + 1e-9 && L >= lightness(pa.skin) - 1e-9, 'skin between the parents');
    assert.ok([ma.eyes, pa.eyes].includes(k.eyes));
    if (k.values.nose_length != null) assert.ok(Math.abs(k.values.nose_length) <= 1 + PEOPLE_CONFIG.genes.mutation + 1e-9);
    assert.deepEqual(normalizeLook(k), k);
  }
  assert.equal(inheritLook(ma, pa, rngOf(3), { frame: 'm' }).frame, 'm');
});

test('every anim word has a clip, and occasions pick outfits', () => {
  for (const w of ANIM_WORDS) { const c = clipFor(behaviourOf(w).clip); assert.ok(c.kind === 'capture' || MOTIONS.some((m) => m.name === c.name), w); }
  assert.equal(clipFor('nonsense').name, 'idle');
  for (const k of Object.values(BEHAVIOURS.outfit)) assert.ok(OUTFIT_KINDS.includes(k));
});

test('authored motions: closed loops, every channel keyed first, joints inside their limits', () => {
  for (const m of MOTIONS) {
    const first = m.keys[0], last = m.keys.at(-1);
    assert.equal(last.t, m.duration, m.name);
    for (const k of m.keys) for (const n of Object.keys(k)) assert.ok(n in first, `${m.name}: ${n} keyed first`);
    for (const k of m.keys) for (const [n, v] of Object.entries(k)) {
      if (!isAngleChannel(n)) continue;
      const lim = limitsOf(n); const vals = Array.isArray(v) ? v : [v];
      vals.forEach((x, i) => { if (lim[i]) assert.ok(x >= lim[i][0] && x <= lim[i][1], `${m.name} ${n}[${i}] = ${x}`); });
    }
    const kc = keyedClip(m), a = kc.sample(0), b = kc.sample(m.duration - 1e-6);
    for (const n of Object.keys(a)) { const x = [a[n]].flat(), y = [b[n]].flat(); x.forEach((v, i) => assert.ok(Math.abs(v - y[i]) < 0.05, `${m.name} loops at ${n}`)); }
  }
});

test('resolveChannels scales targets to the body and keeps seats at furniture height', () => {
  const body = { restHips: [0, 0.8, 0], k: 0.8, scale: 0.9 };
  const f = resolveChannels({ hipsD: [0, -0.1, 0], handL: [0.1, 1, 0.3] }, 'floor', body);
  assert.deepEqual(f.hips.map((x) => +x.toFixed(3)), [0, 0.72, 0]);
  assert.deepEqual(f.handL.map((x) => +x.toFixed(3)), [0.08, 0.8, 0.24]);
  assert.ok(!('hipsD' in f));
  const s = resolveChannels({ hips: [0, 0.57, 0], handR: [0, 0.1, 0.3] }, 'seat', body);
  assert.ok(Math.abs(s.hips[1] * body.scale - 0.57) < 1e-9, 'hips on the seat in world metres');
  assert.ok(Math.abs(s.handR[1] - (s.hips[1] + 0.08)) < 1e-9);
});

test('life stages: a child is small mostly by scale, not by a deep age shape (deep age pulls the arms into the torso)', () => {
  const look = defaultLook('f');
  const kid = toSpec(look, { age: 'child' }), teen = toSpec(look, { age: 'teen' }), adult = toSpec(look, { age: 'adult' });
  assert.ok(kid.values.age >= -0.55, `child age shape ${kid.values.age} is past where the arms stay outside the body`);
  assert.ok(kid.values.age < teen.values.age && teen.values.age < (adult.values.age || 0) + 1e-9);
  assert.ok(kid.scale < teen.scale && teen.scale <= adult.scale);
  assert.ok(kid.scale * (1 + (kid.values.height || 0) * 0.15) < 0.85, 'a child stands well below an adult');
});

test('the standing idle under the layers is the authored one (the capture idle clasps the hands, too high on a child)', () => {
  assert.deepEqual(clipFor('idle'), { kind: 'authored', name: 'idle' });
});

test('modern clothes: styles carry their shape and weave into the spec; preset looks are complete and survive normalizing', async () => {
  const { PRESET_LOOKS, presetsFor, presetOf, presetOutfit } = await import('../src/render/people/spec.js');
  const { flattenPixels } = await import('../src/render/people/cloth.js');
  const look = defaultLook('f'); look.outfits.everyday = presetOutfit('summer');
  const s = toSpec(look, { outfit: 'everyday' });
  assert.ok(s.values.suit_hem < 1, 'a midi dress is shorter than the packed one'); assert.ok(s.detail.suit < 0.5, 'and plainer');
  for (const [id, p] of Object.entries(PRESET_LOOKS)) {
    assert.ok(OUTFITS[p.style] && SHOES[p.shoes], id);
    for (const k of p.kinds) assert.ok(OUTFIT_KINDS.includes(k), `${id} ${k}`);
    const l = defaultLook('m'); l.outfits[p.kinds[0]] = presetOutfit(id);
    assert.equal(presetOf(normalizeLook(l).outfits[p.kinds[0]]), id, `${id} survives normalizeLook`);
  }
  for (const k of OUTFIT_KINDS) assert.ok(presetsFor(k).length >= 1, k);
  assert.ok(!Object.values(PRESET_LOOKS).some((p) => p.pattern === 'pinstripe'));
  // the weave flattens toward the mean, keeping the mean
  const px = new Uint8ClampedArray([40, 40, 40, 255, 200, 200, 200, 255]); const mean = flattenPixels(px, 0.25);
  assert.ok(Math.abs(mean - 120) < 1); assert.ok(px[0] > 90 && px[4] < 150);
});
