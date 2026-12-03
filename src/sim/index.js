// The Sim API (see ARCHITECTURE.md): world_builder's household engine (vendor/world_builder/engine/household, an
// unchanged copy) with this game (src/game) poured in. This file only sets the game and wraps a few calls:
//   createWorld / load pass the game; step honours world.options.aging (the new-game option) and drops the game's
//   routine events (GAME.routineEvent). The engine sets nb.prev at the start of every tick (blend with alphaOf).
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

// world.options (set by the app): { aging: false } stops people growing older
function applyOptions(world) {
  SIM.life.aging = world.options?.aging ?? true;
}

// advance dtMinutes of game time in whole ticks (the remainder stays in world.acc); returns the ticks run
export function step(world, dtMinutes) {
  if (!(dtMinutes > 0)) return 0;
  applyOptions(world);
  const seq = world.eventSeq;
  const n = engine.step(world, dtMinutes);
  if (world.eventSeq !== seq && GAME.routineEvent) world.events = world.events.filter((e) => e.n <= seq || !GAME.routineEvent(e));
  return n;
}
