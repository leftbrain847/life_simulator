// Game state glue: a new neighborhood (street of lots, starter homes, a couple of households already living there),
// moving a household in, who is playable, money, save records. Pure: takes the sim, lot and catalog modules as
// arguments (src/app/modules.js in the game, the stubs in tests), no DOM, no clock.
import { LIVE } from './config.js';
import { streetPlan } from './hood.js';

/** The households the street starts with (originals; the creator makes the player's own). */
export const PREMADE = [
  { name: 'Okonkwo-Hale', funds: 14200, members: [
    { first: 'Tess', last: 'Okonkwo-Hale', age: 'adult', gender: 'f', traits: ['ambitious', 'neat', 'foodie'], aspiration: 'fortune' },
    { first: 'Marcus', last: 'Okonkwo-Hale', age: 'adult', gender: 'm', traits: ['goofball', 'active', 'cheerful'], aspiration: 'family' },
    { first: 'Juniper', last: 'Okonkwo-Hale', age: 'child', gender: 'f', traits: ['creative', 'bookworm'], aspiration: 'creativity' },
  ] },
  { name: 'Varga', funds: 9800, members: [
    { first: 'Lenke', last: 'Varga', age: 'elder', gender: 'f', traits: ['bookworm', 'romantic'], aspiration: 'knowledge' },
    { first: 'Sol', last: 'Varga', age: 'teen', gender: 'x', traits: ['creative', 'loner'], aspiration: 'creativity' },
  ] },
];

/** Empty lots for sale on the street (sizes in metres, prices in dollars). */
export const EMPTY_LOTS = [
  { id: 'lot_empty_a', name: '3 Linden Row', w: 20, d: 16, price: 6500 },
  { id: 'lot_empty_b', name: '9 Linden Row', w: 24, d: 18, price: 8200 },
  { id: 'lot_empty_c', name: '15 Linden Row', w: 18, d: 14, price: 5400 },
];

function addLot(world, lot, objects = [], sim) {
  world.lots[lot.id] = lot;
  for (const o of objects) {
    const obj = { ...o, lot: lot.id, level: o.level || 0, rot: o.rot || 0, color: o.color || 0, state: o.state || {} };
    if (typeof sim.placeObject === 'function') sim.placeObject(world, obj);
    else { const id = obj.id && !world.objects[obj.id] ? obj.id : `o${world.nextId++}`; world.objects[id] = { ...obj, id }; }
  }
}

/** A new game: a world with the street's lots and the premade households moved in. */
export function newGame({ sim, lotApi, seed = LIVE.start.seed }) {
  const world = sim.createWorld({ seed });
  const homes = lotApi.starterHomes().map((h) => ({ lot: h.lot || h, objects: h.objects || h.lot?.objects || [] }));
  const empties = EMPTY_LOTS.map((e) => ({ ...lotApi.emptyLot({ id: e.id, w: e.w, d: e.d }), id: e.id, name: e.name, price: e.price }));
  const order = [];
  // alternate homes and empty lots down the street
  const n = Math.max(homes.length, empties.length);
  for (let i = 0; i < n; i++) { if (homes[i]) order.push(homes[i]); if (empties[i]) order.push({ lot: empties[i], objects: [] }); }
  for (const { lot, objects } of order) { const clean = { ...lot }; delete clean.objects; addLot(world, clean, objects, sim); }
  const street = order.map((o) => o.lot.id);
  // the premade households take the first homes; the rest stay for sale
  PREMADE.forEach((h, i) => { if (homes[i]) sim.addHousehold(world, { name: h.name, funds: h.funds, members: h.members.map((m) => ({ ...m })), lot: homes[i].lot.id }); });
  world.speed = 1;
  if (!world.options) world.options = { autonomy: true, aging: true };
  return { world, app: { street, active: null, camera: null, version: 1 } };
}

/** Street layout for the current lots (see hood.js). */
export function planOf(world, app) { return streetPlan(app.street.map((id) => world.lots[id]).filter(Boolean)); }

/** Which household lives on each lot: { [lotId]: householdId }. */
export function occupants(world) {
  const out = {};
  for (const h of Object.values(world.households)) if (h.lot) out[h.lot] = h.id;
  return out;
}

/** Lots a household could move into: free lots (no household), with the price and whether it can afford it. */
export function lotsForSale(world, app, funds = Infinity) {
  const occ = occupants(world);
  return app.street.filter((id) => !occ[id]).map((id) => {
    const lot = world.lots[id], furnished = Object.values(world.objects).some((o) => o.lot === id);
    const price = lot.price || 0;
    return { id, name: lot.name || id, price, furnished, affordable: price <= funds };
  });
}

/**
 * Move a new household (from the creator: { name, members }) onto a free lot. Funds start at LIVE.start.funds less
 * the lot's price. Returns { ok, householdId?, reason? }.
 */
export function moveInNew(world, app, sim, { name, members }, lotId, startFunds = LIVE.start.funds) {
  const occ = occupants(world);
  const lot = world.lots[lotId];
  if (!lot) return { ok: false, reason: 'No such lot' };
  if (occ[lotId]) return { ok: false, reason: 'Someone already lives there' };
  if (!members?.length) return { ok: false, reason: 'The household has nobody in it' };
  const price = lot.price || 0;
  if (price > startFunds) return { ok: false, reason: `Costs $${price}, the household has $${startFunds}` };
  const hid = sim.addHousehold(world, { name, funds: startFunds - price, members, lot: lotId });
  app.active = { household: hid, lot: lotId };
  return { ok: true, householdId: hid };
}

/** Members of the household who are on its lot (not away), for the HUD and the renderer. */
export function membersOf(world, hid) { return (world.households[hid]?.members || []).map((id) => world.neighbors[id]).filter(Boolean); }

/** Neighbors to draw on a lot: everyone whose lot is this one (the household and any visitors), not away. */
export function onLot(world, lotId) { return Object.values(world.neighbors).filter((n) => n.lot === lotId && !n.away && !n.dead).map((n) => n.id); }

/** Spend from the household's funds; false (and nothing spent) when it can't afford it. */
export function spend(world, hid, amount) {
  const h = world.households[hid]; if (!h || !(amount >= 0)) return false;
  if (h.funds < amount) return false;
  h.funds = Math.round(h.funds - amount); return true;
}
export function refund(world, hid, amount) { const h = world.households[hid]; if (h && amount > 0) h.funds = Math.round(h.funds + amount); }

/** Objects on a lot, as an array. */
export function objectsOn(world, lotId) { return Object.values(world.objects).filter((o) => o.lot === lotId); }

/** Save meta for a slot list: household name, day, clock. */
export function saveMeta(world, app, savedAt) {
  const h = app.active ? world.households[app.active.household] : null;
  return { name: h ? `The ${h.name} household` : 'Neighborhood', household: h?.id || null, t: world.t, savedAt };
}
