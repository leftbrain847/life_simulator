// When to try building a Neighbor's figure again after it failed (a missing or broken asset). Pure.
// Each look (spec key) gets a few tries with a growing wait; after the last one the Neighbor stays a stand-in until
// their look changes. A changed look starts over.

export const RETRY = {
  first: 2, // s before the second try
  factor: 3, // each wait this many times the last
  tries: 4, // tries per look, the first included
};

/** A fresh retry record. */
export const newRetry = () => ({ key: '', fails: 0, at: 0 });

/** May a build for this look start now (time in seconds)? */
export function mayBuild(r, key, now) {
  if (r.key !== key) return true; // a new look: try at once
  return r.fails < RETRY.tries && now >= r.at;
}

/** Record a failure. Returns 'retry' (another try is due at r.at) or 'stand-in' (no more tries for this look). */
export function failed(r, key, now, C = RETRY) {
  if (r.key !== key) { r.key = key; r.fails = 0; }
  r.fails++;
  r.at = now + C.first * Math.pow(C.factor, r.fails - 1);
  return r.fails >= C.tries ? 'stand-in' : 'retry';
}

/** Record a success (the look built). */
export function succeeded(r) { r.key = ''; r.fails = 0; r.at = 0; }
