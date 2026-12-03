// The Sim API (see ARCHITECTURE.md): world_builder's household engine (vendor/world_builder/engine/household, an
// unchanged copy) with this game (src/game) poured in. This file only sets the game and wraps a few calls:
//   createWorld / load pass the game; step runs the engine one tick at a time so that after every tick nb.prev is
//   the tick's starting position (render blending) and world.options.aging (the new-game option) is honoured;
//   the game's routine events (GAME.routineEvent) are dropped after each step.
import * as engine from '../../vendor/world_builder/engine/household/index.js';
import { SIM, setGame } from '../../vendor/world_builder/engine/household/index.js';
import { GAME } from '../game/index.js';

setGame(GAME);

export * from '../../vendor/world_builder/engine/household/index.js';
export { GAME };

export function createWorld(opts = {}) {
  return engine.createWorld({ game: GAME, ...opts });
}

export function load(str, opts = {}) {
  return engine.load(str, { game: GAME, ...opts });
}

// Milestones and wishes already true when a household is made (a parent's "Have a child") count as done, with no
// points, mood or news: the engine's addHousehold checks aspirations straight away. (To move upstream.)
export function addHousehold(world, spec) {
  const seq = world.eventSeq;
  const hid = engine.addHousehold(world, spec);
  const members = new Set(world.households[hid].members);
  const MOODLET = { milestone: 'milestone', wish: 'lifetime_wish' };
  world.events = world.events.filter((e) => {
    if (e.n <= seq || !MOODLET[e.kind] || !members.has(e.who)) return true;
    const nb = world.neighbors[e.who];
    nb.points -= e.points || 0;
    nb.moodlets = nb.moodlets.filter((m) => m.id !== MOODLET[e.kind]);
    return false;
  });
  return hid;
}

// world.options (set by the app): { aging: false } stops people growing older
function applyOptions(world) {
  SIM.life.aging = world.options?.aging ?? true;
}

// Workaround for an engine bug (drop once world_builder fixes it upstream): when someone still on the lot is sent
// off at the start of their work or school shift, the engine's tick then lets free will pick an action for them
// while they are on no lot, and a social crashes in gridFor(undefined). Holding free will through that one tick
// avoids it; from the next tick they are away and skipped.
function holdBeforeShift(world, nb, T) {
  if (nb.away || !nb.at || nb.at !== nb.lot || !(nb.autonomy || nb.npc)) return null;
  const s = engine.nextShift(world, nb);
  if (!(s && world.t < s.start && world.t + T >= s.start - 1e-9)) return null;
  const was = { nb, autonomy: nb.autonomy, npc: nb.npc };
  nb.autonomy = false; nb.npc = false; // restored right after the tick
  return was;
}

// advance dtMinutes of game time in whole ticks (the remainder stays in world.acc); returns the ticks run.
// After each tick nb.prev is where the neighbor stood when the tick began, so a renderer can blend prev -> pos
// with alphaOf(world). (The engine itself only sets prev on some moves, and on arriving it sets it mid-step.)
// A jump further than anyone can walk in a tick (placed on a lot, back from work) keeps the engine's prev = pos.
export function step(world, dtMinutes) {
  if (!(dtMinutes > 0)) return 0;
  applyOptions(world);
  const T = SIM.tickMinutes;
  const reach = 2 * SIM.move.runTilesPerMinute * T + 1;
  const seq = world.eventSeq;
  let acc = world.acc + dtMinutes; // the engine sees one tick at a time; the rest waits here
  let n = 0;
  const held = [];
  while (acc >= T - 1e-9 && n < 200000) {
    acc -= T;
    world.acc = 0;
    const start = new Map();
    for (const nb of Object.values(world.neighbors)) {
      if (nb.deceased) continue;
      if (nb.pos) start.set(nb, { x: nb.pos.x, z: nb.pos.z, at: nb.at });
      const h = holdBeforeShift(world, nb, T);
      if (h) held.push(h);
    }
    try { n += engine.step(world, T); acc += world.acc; } finally { for (const h of held.splice(0)) { h.nb.autonomy = h.autonomy; h.nb.npc = h.npc; } }
    for (const [nb, s] of start) {
      if (!nb.pos) continue;
      const walked = nb.at === s.at && Math.hypot(nb.pos.x - s.x, nb.pos.z - s.z) <= reach;
      nb.prev = walked ? { x: s.x, z: s.z } : { x: nb.pos.x, z: nb.pos.z };
    }
  }
  world.acc = Math.max(0, acc);
  if (world.eventSeq !== seq && GAME.routineEvent) world.events = world.events.filter((e) => e.n <= seq || !GAME.routineEvent(e));
  return n;
}
