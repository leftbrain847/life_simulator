// Create-a-Neighbor's household model (src/creator/model.js): pure, no DOM.
import test from 'node:test';
import assert from 'node:assert/strict';
import { STUB_CONTENT as C0 } from '../src/creator/_stubs.js';
import { CREATOR } from '../src/creator/config.js';
import { makeRng, newMember, draftOf, addMember, removeMember, updateMember, setRelation, relationOf, problems, toHousehold, toggleTrait, traitsFit, randomTraits, childOf, createHistory, labelOf } from '../src/creator/model.js';
import { normalizeLook, lightness } from '../src/render/people/spec.js';

const content = C0;

test('a new draft has one adult with a full, valid personality and look', () => {
  const d = draftOf(content, makeRng(1));
  assert.equal(d.members.length, 1); const m = d.members[0];
  assert.equal(m.age, 'adult'); assert.equal(m.traits.length, content.maxTraits); assert.ok(traitsFit(content, m.traits));
  assert.ok(content.aspirations[m.aspiration]); assert.deepEqual(normalizeLook(m.look), m.look);
  assert.deepEqual(problems(d, content), []);
});

test('randomising is deterministic in the seed', () => {
  const a = newMember(content, makeRng(7), 'teen'), b = newMember(content, makeRng(7), 'teen');
  assert.deepEqual({ ...a, uid: 0 }, { ...b, uid: 0 });
  assert.equal(a.age, 'teen');
});

test('up to 8 members; removing one drops relations to them', () => {
  const rng = makeRng(2); let d = draftOf(content, rng);
  for (let i = 0; i < 10; i++) d = addMember(d, newMember(content, rng, 'child'));
  assert.equal(d.members.length, CREATOR.maxMembers);
  const [a, b] = d.members; d = setRelation(d, a.uid, b.uid, 'parent').draft;
  assert.equal(relationOf(d, a.uid, b.uid), 'parent'); assert.equal(relationOf(d, b.uid, a.uid), 'child');
  d = removeMember(d, b.uid);
  assert.equal(d.members.length, 7); assert.deepEqual(d.members[0].relations, []);
});

test('relations: both sides, partners are grown-ups, a new partner replaces the old', () => {
  const rng = makeRng(3); let d = draftOf(content, rng);
  d = addMember(d, newMember(content, rng, 'adult')); d = addMember(d, newMember(content, rng, 'elder')); d = addMember(d, newMember(content, rng, 'child'));
  const [a, b, c, kid] = d.members.map((m) => m.uid);
  assert.match(setRelation(d, a, kid, 'spouse').error, /grown-ups/);
  d = setRelation(d, a, b, 'spouse').draft;
  assert.equal(relationOf(d, b, a), 'spouse');
  d = setRelation(d, a, c, 'partner').draft;
  assert.equal(relationOf(d, a, b), null); assert.equal(relationOf(d, b, a), null); assert.equal(relationOf(d, c, a), 'partner');
  d = setRelation(d, a, kid, 'sibling').draft; d = setRelation(d, a, kid, null).draft;
  assert.equal(relationOf(d, kid, a), null);
  assert.ok(setRelation(d, a, a, 'sibling').error);
});

test('what blocks moving in', () => {
  const rng = makeRng(4); let d = draftOf(content, rng);
  const kid = newMember(content, rng, 'child'); d = addMember(removeMember(d, d.members[0].uid), kid);
  assert.ok(problems(d, content).some((p) => /adult or elder/.test(p)));
  d = draftOf(content, rng); d = updateMember(d, d.members[0].uid, { first: '  ', traits: ['neat', 'slob'] });
  const ps = problems(d, content);
  assert.ok(ps.some((p) => /first name/.test(p))); assert.ok(ps.some((p) => /clash|traits/.test(p)));
  assert.ok(problems({ ...draftOf(content, rng), name: '' }, content).some((p) => /Name the household/.test(p)));
});

test('traits: three at most, no clashing pair', () => {
  let t = [];
  for (const id of ['neat', 'slob', 'cheerful', 'bookworm', 'creative']) t = toggleTrait(content, t, id);
  assert.deepEqual(t, ['neat', 'cheerful', 'bookworm']);
  assert.deepEqual(toggleTrait(content, t, 'neat'), ['cheerful', 'bookworm']);
  for (let s = 1; s < 30; s++) assert.ok(traitsFit(content, randomTraits(content, makeRng(s))));
});

test('the household out: indexes, the sim partner fields, plain JSON looks', () => {
  const rng = makeRng(5); let d = draftOf(content, rng);
  d = addMember(d, newMember(content, rng, 'adult')); d = addMember(d, newMember(content, rng, 'child'));
  const [a, b, c] = d.members.map((m) => m.uid);
  d = setRelation(d, a, b, 'spouse').draft; d = setRelation(d, a, c, 'parent').draft;
  const h = toHousehold(d);
  assert.equal(h.members.length, 3); assert.equal(h.funds, CREATOR.funds);
  assert.deepEqual(h.members[0].relations, [{ to: 1, kind: 'spouse' }, { to: 2, kind: 'parent' }]);
  assert.equal(h.members[0].partner, 1); assert.equal(h.members[0].partnerKind, 'married');
  assert.deepEqual(h.members[2].relations, [{ to: 0, kind: 'child' }]);
  assert.deepEqual(JSON.parse(JSON.stringify(h)), h);
  for (const k of ['first', 'last', 'age', 'gender', 'traits', 'aspiration', 'look', 'relations']) assert.ok(k in h.members[0], k);
  // and back in: an existing household opens with its relations
  const again = toHousehold(draftOf(content, rng, h));
  assert.deepEqual(again.members.map((m) => m.relations), h.members.map((m) => m.relations));
});

test('genetics: a child of two members takes their family name and skin between theirs', () => {
  const rng = makeRng(6), a = newMember(content, rng, 'adult'), b = newMember(content, rng, 'adult');
  a.look.skin = '#f3d9c6'; b.look.skin = '#5a3726';
  const k = childOf(content, rng, a, b, 'child');
  assert.equal(k.age, 'child'); assert.equal(k.last, a.last);
  const L = lightness(k.look.skin); assert.ok(L < lightness(a.look.skin) && L > lightness(b.look.skin));
});

test('undo and redo', () => {
  const h = createHistory({ n: 0 });
  h.push({ n: 1 }); h.push({ n: 2 }); h.push({ n: 2 });
  assert.equal(h.undo().n, 1); assert.equal(h.undo().n, 0); assert.equal(h.canUndo, false);
  assert.equal(h.redo().n, 1); h.push({ n: 5 }); assert.equal(h.canRedo, false); assert.equal(h.now.n, 5);
});

test('every slider in the creator is a look value with a label', async () => {
  const { PEOPLE_CONFIG } = await import('../src/render/people/config.js');
  for (const g of [...CREATOR.body, ...CREATOR.face, ...CREATOR.hair]) for (const id of g.ids) { assert.ok(PEOPLE_CONFIG.lookValueIds.has(id), id); assert.ok(labelOf(id).length > 1); }
  for (const p of CREATOR.facePresets) for (const id of Object.keys(p.values)) assert.ok(PEOPLE_CONFIG.lookValueIds.has(id), id);
});
