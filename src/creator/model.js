// Create-a-Neighbor's household model. Pure: no DOM, no three.js, no clock, no Math.random (every roll takes an rng).
//
// A draft household is { name, funds, members: [Member] } where a Member is
//   { uid, first, last, age, gender, traits: [], aspiration, look, relations: [{ to: uid, kind }] }.
// uids keep relations stable while members are added and removed; toHousehold() swaps them for indexes and adds the
// sim's own partner fields (partner: index, partnerKind), so the result plugs straight into addHousehold().
import { CREATOR } from './config.js';
import { randomLook, inheritLook, normalizeLook, defaultLook, FRAMES } from '../render/people/spec.js';

const pick = (rng, arr) => arr[Math.floor(rng() * arr.length) % arr.length];
const clone = (x) => JSON.parse(JSON.stringify(x));

/** A small seeded rng (mulberry32): the creator's own dice, seeded by the caller. */
export function makeRng(seed = 1) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** The body frame a gender starts on (anyone may pick the other). */
export const frameFor = (gender, rng) => (FRAMES.includes(gender) ? gender : pick(rng, FRAMES));

/** A random first name for a gender, and a family name. */
export function randomFirst(content, gender, rng) { const L = content.first[gender] || content.first.x || content.first.f; return pick(rng, L); }
export function randomLast(content, rng) { return pick(rng, content.last); }

/** Pick n traits that do not conflict (traits: { id: { conflicts? } }). */
export function randomTraits(content, rng, n = content.maxTraits) {
  const ids = Object.keys(content.traits), out = [];
  for (let guard = 0; out.length < n && guard < 200; guard++) { const t = pick(rng, ids); if (!out.includes(t) && traitsFit(content, [...out, t])) out.push(t); }
  return out;
}
/** True when no two of the traits conflict. */
export function traitsFit(content, ids) {
  for (const a of ids) for (const b of content.traits[a]?.conflicts || []) if (ids.includes(b)) return false;
  return true;
}
/** Toggle a trait: on (if there is room and it fits) or off. Returns the new list (unchanged when it cannot go on). */
export function toggleTrait(content, traits, id) {
  if (traits.includes(id)) return traits.filter((t) => t !== id);
  if (!content.traits[id] || traits.length >= content.maxTraits || !traitsFit(content, [...traits, id])) return traits;
  return [...traits, id];
}

let uidN = 0;
/** A fresh member of a life stage, randomised. o: { last, gender, look, wildness }. */
export function newMember(content, rng, age = 'adult', o = {}) {
  const gender = o.gender || pick(rng, ['f', 'm', 'f', 'm', 'x']);
  const frame = frameFor(gender, rng);
  return {
    uid: `m${++uidN}_${Math.floor(rng() * 1e6)}`,
    first: randomFirst(content, gender, rng), last: o.last ?? randomLast(content, rng),
    age: CREATOR.ages.includes(age) ? age : 'adult', gender,
    traits: randomTraits(content, rng), aspiration: pick(rng, Object.keys(content.aspirations)),
    look: o.look ? normalizeLook(o.look) : randomLook(rng, { frame, wildness: o.wildness ?? CREATOR.wildness.default }),
    relations: [],
  };
}

/** A new draft: one adult, or the household passed in (members get uids; relations by index become by uid). */
export function draftOf(content, rng, household = null) {
  if (!household) { const m = newMember(content, rng, 'adult'); return { name: m.last, funds: CREATOR.funds, members: [m] }; }
  const members = (household.members || []).slice(0, CREATOR.maxMembers).map((m) => ({
    uid: `m${++uidN}_${Math.floor(rng() * 1e6)}`, first: m.first || '', last: m.last || household.name || '', age: CREATOR.ages.includes(m.age) ? m.age : 'adult',
    gender: m.gender || 'x', traits: (m.traits || []).filter((t) => content.traits[t]).slice(0, content.maxTraits),
    aspiration: content.aspirations[m.aspiration] ? m.aspiration : Object.keys(content.aspirations)[0], look: normalizeLook(m.look || defaultLook(frameFor(m.gender, rng))), relations: [],
  }));
  (household.members || []).forEach((m, i) => { for (const r of m.relations || []) if (members[i] && members[r.to] && CREATOR.relations[r.kind]) members[i].relations.push({ to: members[r.to].uid, kind: r.kind }); });
  return { name: household.name || members[0]?.last || '', funds: household.funds ?? CREATOR.funds, members };
}

/** Add a member (returns a new draft; unchanged when full). */
export function addMember(draft, member) {
  if (draft.members.length >= CREATOR.maxMembers) return draft;
  return { ...draft, members: [...draft.members, member] };
}
/** Remove a member and every relation to them. */
export function removeMember(draft, uid) {
  return { ...draft, members: draft.members.filter((m) => m.uid !== uid).map((m) => ({ ...m, relations: m.relations.filter((r) => r.to !== uid) })) };
}
/** Change one member's fields (a shallow patch). */
export function updateMember(draft, uid, patch) {
  return { ...draft, members: draft.members.map((m) => (m.uid === uid ? { ...m, ...patch } : m)) };
}

/** What a is to b (a relation kind), or null. */
export function relationOf(draft, a, b) { return draft.members.find((m) => m.uid === a)?.relations.find((r) => r.to === b)?.kind ?? null; }
/**
 * Set what a is to b (kind, or null to clear); b's side is set to the matching kind. A spouse or partner replaces any
 * other partner either had. Returns { draft, error? }: unchanged with an error when the pair cannot hold it.
 */
export function setRelation(draft, a, b, kind) {
  const R = CREATOR.relations, A = draft.members.find((m) => m.uid === a), B = draft.members.find((m) => m.uid === b);
  if (!A || !B || a === b) return { draft, error: 'pick two members' };
  if (kind && !R[kind]) return { draft, error: 'unknown relation' };
  if (kind && R[kind].grown && !(CREATOR.grownUps.includes(A.age) && CREATOR.grownUps.includes(B.age))) return { draft, error: 'partners are grown-ups' };
  const romantic = (k) => k && R[k]?.grown;
  const members = draft.members.map((m) => {
    let rel = m.relations.filter((r) => !((m.uid === a && r.to === b) || (m.uid === b && r.to === a)));
    if (romantic(kind)) rel = rel.filter((r) => !(romantic(r.kind) && (m.uid === a || m.uid === b || r.to === a || r.to === b)));
    if (kind && m.uid === a) rel.push({ to: b, kind });
    if (kind && m.uid === b) rel.push({ to: a, kind: R[kind].back });
    return { ...m, relations: rel };
  });
  return { draft: { ...draft, members } };
}

/** Problems that keep the household from moving in: [] when it can. */
export function problems(draft, content) {
  const out = [];
  if (!draft.members.length) out.push('Add someone to the household.');
  if (draft.members.length > CREATOR.maxMembers) out.push(`At most ${CREATOR.maxMembers} members.`);
  if (draft.members.length && !draft.members.some((m) => CREATOR.grownUps.includes(m.age))) out.push('A household needs an adult or elder.');
  if (!String(draft.name || '').trim()) out.push('Name the household.');
  for (const m of draft.members) {
    const who = m.first?.trim() || 'Someone';
    if (!m.first?.trim()) out.push('Every member needs a first name.');
    if (!m.last?.trim()) out.push(`${who} needs a last name.`);
    if (m.traits.length !== content.maxTraits) out.push(`${who} needs ${content.maxTraits} traits.`);
    if (!traitsFit(content, m.traits)) out.push(`${who} has traits that clash.`);
    if (!content.aspirations[m.aspiration]) out.push(`${who} needs an aspiration.`);
  }
  return [...new Set(out)];
}

/** The finished household: { name, funds, members: [{ first, last, age, gender, traits, aspiration, look, relations: [{ to: index, kind }], partner?, partnerKind? }] }. */
export function toHousehold(draft) {
  const index = new Map(draft.members.map((m, i) => [m.uid, i]));
  return {
    name: draft.name.trim(), funds: draft.funds,
    members: draft.members.map((m) => {
      const relations = m.relations.filter((r) => index.has(r.to)).map((r) => ({ to: index.get(r.to), kind: r.kind }));
      const p = relations.find((r) => r.kind === 'spouse' || r.kind === 'partner');
      return {
        first: m.first.trim(), last: m.last.trim(), age: m.age, gender: m.gender, traits: [...m.traits], aspiration: m.aspiration,
        look: clone(m.look), relations, ...(p ? { partner: p.to, partnerKind: p.kind === 'spouse' ? 'married' : 'partner' } : {}),
      };
    }),
  };
}

/** A child's look from two members' (genetics), for a new member of age. */
export function childOf(content, rng, a, b, age = 'child', o = {}) {
  const gender = o.gender || pick(rng, ['f', 'm']);
  const look = inheritLook(a.look, b.look, rng, { frame: frameFor(gender, rng) });
  const m = newMember(content, rng, age, { gender, look, last: a.last });
  return m;
}

/** Undo and redo over snapshots of the draft (plain JSON). */
export function createHistory(first, depth = CREATOR.undoDepth) {
  const past = [], future = []; let now = clone(first);
  return {
    get now() { return now; },
    /** Record a new state (clears redo). Same state again records nothing. */
    push(s) { const j = JSON.stringify(s); if (j === JSON.stringify(now)) return now; past.push(now); if (past.length > depth) past.shift(); now = JSON.parse(j); future.length = 0; return now; },
    undo() { if (past.length) { future.push(now); now = past.pop(); } return now; },
    redo() { if (future.length) { past.push(now); now = future.pop(); } return now; },
    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; },
  };
}

/** A slider's label from its control id. */
export function labelOf(id) { return CREATOR.labels[id] || (id.charAt(0).toUpperCase() + id.slice(1)).replace(/_/g, ' '); }
