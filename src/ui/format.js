// Pure helpers for the HUD: clock and money text, need colours, labels. No DOM.
import { LIVE } from '../app/config.js';

export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const NEEDS = ['hunger', 'energy', 'bladder', 'hygiene', 'fun', 'social', 'comfort', 'room'];
export const NEED_LABEL = { hunger: 'Hunger', energy: 'Energy', bladder: 'Bladder', hygiene: 'Hygiene', fun: 'Fun', social: 'Social', comfort: 'Comfort', room: 'Room' };
export const SKILL_LABEL = { cooking: 'Cooking', mechanical: 'Handiness', charisma: 'Charisma', body: 'Fitness', logic: 'Logic', creativity: 'Creativity', cleaning: 'Tidiness' };

/** Day number (1-based), weekday name and 12-hour clock from world.t (game minutes since day 1, 00:00). Day 1 is a Monday. */
export function clockOf(t) {
  const m = Math.max(0, Math.floor(t)), day = Math.floor(m / 1440) + 1, mm = m % 1440, h24 = Math.floor(mm / 60), min = mm % 60;
  const h12 = h24 % 12 || 12, ampm = h24 < 12 ? 'AM' : 'PM';
  return { day, weekday: DAYS[day % 7], short: DAYS[day % 7].slice(0, 3), time: `${h12}:${String(min).padStart(2, '0')}`, ampm, h24, min };
}

/** $12,340 (negative: -$50). */
export function money(n) { const v = Math.round(n || 0); return `${v < 0 ? '-' : ''}$${Math.abs(v).toLocaleString('en-US')}`; }

/** Colour for a need value 0..100, red to green through the configured stops. */
export function needColor(v, stops = LIVE.ui.needColors) {
  const x = Math.max(0, Math.min(100, v)) / 100 * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(x)), t = x - i;
  const a = stops[i], b = stops[i + 1];
  const p = (s, k) => parseInt(s.slice(1 + k * 2, 3 + k * 2), 16);
  return '#' + [0, 1, 2].map((k) => Math.round(p(a, k) + (p(b, k) - p(a, k)) * t).toString(16).padStart(2, '0')).join('');
}

/** 'grab_snack' -> 'Grab Snack'. */
export const pretty = (id = '') => String(id).split('_').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');

/** Mood word for -100..100. */
export function moodWord(m) { return m >= 60 ? 'Elated' : m >= 25 ? 'Happy' : m >= 5 ? 'Content' : m > -15 ? 'Fine' : m > -40 ? 'Uneasy' : m > -70 ? 'Unhappy' : 'Miserable'; }

/** Relationship word from friendship / romance. */
export function relWord(r) {
  if (r.flags?.includes('married')) return 'Spouse';
  if (r.flags?.includes('partner') || r.romance >= 60) return 'Sweetheart';
  if (r.romance >= 30) return 'Crush';
  const f = r.friendship;
  return f >= 70 ? 'Best friend' : f >= 40 ? 'Good friend' : f >= 15 ? 'Friend' : f > -15 ? 'Acquaintance' : f > -50 ? 'Disliked' : 'Rival';
}

/** Relationships of one neighbor, as [{ other, friendship, romance, flags }], strongest first. */
export function relationsOf(rels, id) {
  const out = [];
  for (const r of Object.values(rels || {})) { if (r.a === id) out.push({ other: r.b, ...r }); else if (r.b === id) out.push({ other: r.a, ...r }); }
  return out.sort((x, y) => Math.abs(y.friendship) + y.romance - (Math.abs(x.friendship) + x.romance));
}

/** Skill level and progress from a value that may be a number (3.4) or { level, xp } . */
export function skillOf(v) {
  if (v && typeof v === 'object') { const level = v.level || 0; const p = v.progress ?? (v.xp != null && v.next ? v.xp / v.next : 0); return { level, progress: Math.max(0, Math.min(1, p)) }; }
  const n = Number(v) || 0; return { level: Math.floor(n), progress: n - Math.floor(n) };
}

/** The label of an action or queued item. */
export function actionLabel(a) { return a?.label || pretty(a?.interaction || a?.id || ''); }

/** Events worth a toast for the household the player runs (its members, or household-wide ones). */
export function eventsFor(events, memberIds, householdId) {
  const set = new Set(memberIds);
  return events.filter((e) => e.who == null ? (e.household == null || e.household === householdId) : set.has(e.who) || (Array.isArray(e.who) && e.who.some((w) => set.has(w))));
}

/** Ages as words. */
export const AGE_LABEL = { baby: 'Baby', toddler: 'Toddler', child: 'Child', teen: 'Teen', young: 'Young adult', adult: 'Adult', elder: 'Elder' };

/**
 * The action queue to show: the sim's queueOf when it has one ({ label, id, current, progress, cancellable, by }),
 * else read from the neighbor (action + queue). Each item: { label, id, current, progress, cancellable, auto, anim }.
 */
export function queueItems(world, n, sim = null) {
  if (!n) return [];
  if (typeof sim?.queueOf === 'function') {
    return sim.queueOf(world, n.id).map((q) => ({ label: q.label || pretty(q.id), id: q.id, current: !!q.current, progress: q.progress || 0, cancellable: q.cancellable !== false, auto: q.by === 'self' || q.by === 'auto' || !!q.auto, anim: q.anim }));
  }
  const items = [...(n.action ? [{ ...n.action, current: true }] : []), ...(n.queue || [])];
  return items.map((a) => ({ label: actionLabel(a), id: a.interaction || a.id, current: !!a.current, progress: a.current ? (a.phase === 'walk' ? 0 : a.progress || 0) : 0, cancellable: true, auto: !!a.auto, anim: a.anim }));
}

const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']; // the sim's day 0 is a Monday

/**
 * A job for the career tab from the sim's careerOf ({ title, track, level, pay (per hour), hours, start, days,
 * performance, dailyPay, next }) or a bare { title, hours: [from, to], pay } record.
 * Returns { title, track, level, from, to, days: 'Mon Tue ...', pay (a shift), performance, next }.
 */
export function careerInfo(c) {
  if (!c) return null;
  const from = Array.isArray(c.hours) ? c.hours[0] : c.start ?? null;
  const to = Array.isArray(c.hours) ? c.hours[1] : c.start != null && c.hours != null ? c.start + c.hours : null;
  return {
    title: c.title || pretty(c.id || ''), track: c.track || pretty(c.id || ''), level: c.level ?? 1, from, to,
    days: Array.isArray(c.days) ? c.days.map((d) => WEEKDAY_SHORT[((d % 7) + 7) % 7]).join(' ') : '',
    pay: c.dailyPay ?? c.pay ?? null, performance: Math.max(-100, Math.min(100, c.performance || 0)), next: c.next || null,
  };
}

/**
 * Which of a batch of the household's events pop up and how: kinds in cfg.quiet only go to the log; several wants
 * done in one batch become one line with the points added up; the same sentence twice shows once.
 * Returns [{ text, kind, who, quiet, points? }] in order.
 */
export function toastPlan(events, cfg = { quiet: [] }) {
  const out = [], seen = new Set();
  let want = null;
  for (const e of events) {
    const text = e.text || pretty(e.kind);
    if (seen.has(text)) continue; seen.add(text);
    const who = Array.isArray(e.who) ? e.who[0] : e.who;
    if (e.kind === 'want') {
      if (!want) { want = { text, kind: 'want', who, quiet: false, points: e.points || 0, n: 1 }; out.push(want); }
      else { want.n++; want.points += e.points || 0; want.who = null; want.text = `${want.n} wants done! +${want.points} points`; }
      continue;
    }
    out.push({ text, kind: e.kind, who, quiet: cfg.quiet.includes(e.kind) });
  }
  return out;
}
