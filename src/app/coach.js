// The first-day coach: a slim bar that walks a new player through the core moves once, then gets out of the way.
// Pattern from world_builder web/coach.js (a5d559c): steps are derived from what has actually happened (flags the
// game sets as the player acts), never from a timer. Pure.
export const COACH_STEPS = [
  { id: 'order', text: 'Tap something in the house and pick what to do', done: (f) => f.ordered },
  { id: 'needs', text: 'Open the needs panel to see how they feel', done: (f) => f.needs },
  { id: 'speed', text: 'Speed time up with the arrows at the top', done: (f) => f.speed },
  { id: 'social', text: 'Tap another Neighbor to say hello', done: (f) => f.social },
  { id: 'buy', text: 'Open Buy to add something to the home', done: (f) => f.buy },
];

/** flags: { ordered, needs, speed, social, buy, dismissed }. -> { done, total, next, index (1-based), finished } */
export function coachState(flags = {}) {
  const done = COACH_STEPS.filter((s) => s.done(flags)).length;
  const next = flags.dismissed ? null : COACH_STEPS.find((s) => !s.done(flags)) ?? null;
  return { done, total: COACH_STEPS.length, next, index: next ? COACH_STEPS.indexOf(next) + 1 : COACH_STEPS.length, finished: !next };
}
