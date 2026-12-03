// The fixed-step clock: real seconds -> game minutes at the chosen speed -> whole sim steps, plus the leftover
// fraction for drawing neighbors between steps. Pure.
import { CONFIG } from '../config.js';
import { LIVE } from './config.js';

export function createClock({ speeds = CONFIG.time.speeds, stepMinutes = CONFIG.time.stepMinutes, maxSteps = LIVE.loop.maxStepsPerFrame, maxFrame = LIVE.loop.maxFrameSeconds } = {}) {
  let acc = 0;
  return {
    /**
     * Advance by realSeconds at speed index. Calls beforeStep() then step(stepMinutes) for each whole step.
     * Returns { steps, alpha } where alpha (0..1) is how far the clock is into the next step.
     */
    advance(realSeconds, speed, step, beforeStep = null) {
      const rate = speeds[speed] || 0;
      acc += Math.min(Math.max(0, realSeconds), maxFrame) * rate;
      let steps = 0;
      while (acc >= stepMinutes && steps < maxSteps) { beforeStep?.(); step(stepMinutes); acc -= stepMinutes; steps++; }
      if (steps >= maxSteps) acc = Math.min(acc, stepMinutes); // drop what we could not catch up on
      return { steps, alpha: rate ? acc / stepMinutes : 1 };
    },
    reset() { acc = 0; },
    get pending() { return acc; },
  };
}

/** Positions and facings of the given neighbors, copied (to interpolate from). */
export function snapshotPositions(neighbors, ids) {
  const out = {};
  for (const id of ids) { const n = neighbors[id]; if (n?.pos) out[id] = { x: n.pos.x, z: n.pos.z, level: n.pos.level || 0, h: (n.pos.level || 0) + (n.pos.rise || 0), facing: n.facing || 0 }; }
  return out;
}

const lerpAngle = (a, b, t) => { const d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); return a + d * t; };

/**
 * Neighbors as the renderer should see them this frame: each one a shallow copy whose pos and facing lie alpha of the
 * way from prev to now; on the stairs the height (level + rise) is blended too. A jump longer than maxJump metres
 * (arriving home, a teleport) or more than a storey is not smoothed.
 */
export function interpolated(neighbors, ids, prev, alpha, maxJump = 3) {
  const out = {};
  for (const id of ids) {
    const n = neighbors[id]; if (!n) continue;
    const p = prev[id];
    if (!n.pos) { out[id] = n; continue; }
    const level = n.pos.level || 0, h = level + (n.pos.rise || 0);
    if (!p || Math.abs(h - (p.h ?? p.level)) > 1 || Math.hypot(n.pos.x - p.x, n.pos.z - p.z) > maxJump) { out[id] = n; continue; }
    const rise = (p.h ?? p.level) + (h - (p.h ?? p.level)) * alpha - level;
    out[id] = { ...n, pos: { ...n.pos, x: p.x + (n.pos.x - p.x) * alpha, z: p.z + (n.pos.z - p.z) * alpha, ...(rise ? { rise } : {}) }, facing: lerpAngle(p.facing, n.facing || 0, alpha) };
  }
  return out;
}

/**
 * Game minutes to run when the player comes back to a hidden tab (pattern from world_builder web/away.js): nothing for
 * short breaks, slower than live play, never more than a cap. speedRate: game minutes per real second at the speed
 * they left it on (0 = paused: nothing passes).
 */
export function awayMinutes(secs, speedRate, A = LIVE.away) {
  if (!(secs >= A.minSeconds) || !(speedRate > 0)) return 0;
  return Math.min(Math.floor(secs * speedRate * A.rate), A.maxMinutes);
}
