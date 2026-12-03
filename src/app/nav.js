// The sim's pathfinder, backed by the lot model's walk grid (src/lot createNav: walls, doors, furniture, diagonals).
// The sim asks for tile cells between two tiles of one level (engine/household/grid.js pathBetween); the lot answers in metre
// waypoints. Navs are cached per world and lot and rebuilt when the sim bumps the lot's layout revision. Pure.
import { objectsOn } from './game.js';

/**
 * lotPathfinder(lotApi, sim) -> (world, lotId, level, from, to) => [{x, z}] | null
 * from / to are tiles ({x, z} integers); the cells come back without the start tile, ending at or next to the goal.
 */
export function lotPathfinder(lotApi, sim = {}) {
  const navs = new WeakMap(); // world -> Map(lotId:level -> { rev, nav })
  return function pathfinder(world, lotId, level, from, to) {
    const lot = world.lots[lotId];
    if (!lot || typeof lotApi.createNav !== 'function') return null;
    let byLot = navs.get(world); if (!byLot) navs.set(world, (byLot = new Map()));
    const rev = world.layoutRev?.[lotId] || 0;
    let c = byLot.get(lotId);
    if (!c || c.rev !== rev || c.lot !== lot) {
      // the sim's own virtual things (a puddle) do not block anyone
      const objs = objectsOn(world, lotId).filter((o) => !(sim.itemOf?.(world, o)?.virtual));
      c = { rev, lot, nav: lotApi.createNav(lot, objs) };
      byLot.set(lotId, c);
    }
    let pts;
    try { pts = c.nav.route({ x: from.x + 0.5, z: from.z + 0.5, level }, { x: to.x + 0.5, z: to.z + 0.5, level }); } catch { return null; }
    if (!pts || !pts.length) return null;
    return toCells(pts, from);
  };
}

/** Metre waypoints -> tile cells: floored, repeats dropped, the start tile left out. */
export function toCells(pts, from) {
  const out = [];
  for (const p of pts) {
    const cell = { x: Math.floor(p.x), z: Math.floor(p.z) };
    const last = out[out.length - 1] || from;
    if (cell.x === last.x && cell.z === last.z) continue;
    out.push(cell);
  }
  return out;
}
