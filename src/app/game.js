// Game state glue: a new neighborhood (street of lots, starter homes, a couple of households already living there),
// moving a household in, who is playable, money, save records. Pure: takes the sim, lot and catalog modules as
// arguments (src/app/modules.js in the game, the stubs in tests), no DOM, no clock.
import { LIVE } from './config.js';
import { streetPlan } from './hood.js';

/** The households the street starts with (originals; the creator makes the player's own). */
export const PREMADE = [
  { name: 'Okonkwo-Hale', home: 'lot2', funds: 14200, members: [
    { first: 'Tess', last: 'Okonkwo-Hale', age: 'adult', gender: 'f', traits: ['ambitious', 'neat', 'foodie'], aspiration: 'fortune', partner: 1, partnerKind: 'married', career: { id: 'business', level: 2 } },
    { first: 'Marcus', last: 'Okonkwo-Hale', age: 'adult', gender: 'm', traits: ['goofball', 'active', 'cheerful'], aspiration: 'family', career: { id: 'culinary', level: 1 } },
    { first: 'Juniper', last: 'Okonkwo-Hale', age: 'child', gender: 'f', traits: ['creative', 'bookworm'], aspiration: 'creativity' },
  ] },
  { name: 'Varga', home: 'lot3', funds: 9800, members: [
    { first: 'Lenke', last: 'Varga', age: 'elder', gender: 'f', traits: ['bookworm', 'romantic'], aspiration: 'knowledge' },
    { first: 'Sol', last: 'Varga', age: 'teen', gender: 'x', traits: ['creative', 'loner'], aspiration: 'creativity' },
  ] },
  { name: 'Castellano', home: 'lot4', funds: 6400, members: [
    { first: 'Rafa', last: 'Castellano', age: 'adult', gender: 'm', traits: ['genius', 'night_owl', 'music_lover'], aspiration: 'knowledge', partner: 1, partnerKind: 'married', career: { id: 'tech', level: 3 } },
    { first: 'Priya', last: 'Castellano', age: 'adult', gender: 'f', traits: ['kind', 'early_bird', 'perfectionist'], aspiration: 'family', career: { id: 'medicine', level: 2 } },
  ] },
  { name: 'Whitlock', home: 'lot5', funds: 11800, members: [
    { first: 'Graham', last: 'Whitlock', age: 'adult', gender: 'm', traits: ['snob', 'neat', 'ambitious'], aspiration: 'fortune', career: { id: 'law', level: 4 } },
    { first: 'Ada', last: 'Whitlock', age: 'teen', gender: 'f', traits: ['outgoing', 'romantic', 'active'], aspiration: 'popularity' },
    { first: 'Pip', last: 'Whitlock', age: 'child', gender: 'm', traits: ['goofball', 'clumsy'], aspiration: 'athletics' },
  ] },
  { name: 'Bellamy', home: 'lot6', funds: 21500, members: [
    { first: 'Opal', last: 'Bellamy', age: 'elder', gender: 'f', traits: ['creative', 'gloomy', 'family_oriented'], aspiration: 'creativity', partner: 1, partnerKind: 'married' },
    { first: 'Hugo', last: 'Bellamy', age: 'elder', gender: 'm', traits: ['early_bird', 'kind', 'foodie'], aspiration: 'family' },
    { first: 'Teo', last: 'Bellamy', age: 'adult', gender: 'm', traits: ['active', 'hot_headed', 'outgoing'], aspiration: 'athletics', career: { id: 'athletics', level: 2 } },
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
  sim.touchLot?.(world, lot.id); // the sim caches paths and rooms per lot revision
  for (const o of objects) addObjectTo(world, sim, { ...o, lot: lot.id });
}

/** Put an object on a lot through the sim (addObject, or the older placeObject), else directly. Returns its id. */
export function addObjectTo(world, sim, o) {
  const obj = { ...o, level: o.level || 0, rot: o.rot || 0, color: o.color || 0, state: o.state || {} };
  if (typeof sim.addObject === 'function') return sim.addObject(world, obj);
  if (typeof sim.placeObject === 'function') return sim.placeObject(world, obj);
  const id = obj.id && !world.objects[obj.id] ? obj.id : `o${world.nextId++}`; world.objects[id] = { ...obj, id }; return id;
}

/** A new game: a world with the street's lots and the premade households moved in. */
export function newGame({ sim, lotApi, catalog = null, pathfinder = null, seed = LIVE.start.seed }) {
  const world = sim.createWorld({ seed, ...(catalog ? { catalog } : {}), ...(pathfinder ? { pathfinder } : {}) });
  const homes = lotApi.starterHomes().map((h) => ({ lot: h.lot || h, objects: h.objects || h.lot?.objects || [] }));
  // empty lots: the lot model's own (emptyLots(), priced), else ours made with emptyLot()
  const empties = typeof lotApi.emptyLots === 'function' ? lotApi.emptyLots()
    : EMPTY_LOTS.map((e) => ({ ...lotApi.emptyLot({ id: e.id, w: e.w, d: e.d }), id: e.id, name: e.name, price: e.price }));
  const order = [];
  // homes and empty lots mixed on both sides of the street (lots alternate sides: H E E H H E E H ... puts homes and
  // empty lots on each side), the rest of either kind at the end
  const hs = [...homes], es = empties.map((lot) => ({ lot, objects: [] }));
  for (let i = 0; hs.length || es.length; i++) { const want = [0, 3].includes(i % 4) ? hs : es; order.push((want.length ? want : want === hs ? es : hs).shift()); }
  for (const { lot, objects } of order) { const clean = { ...lot }; delete clean.objects; addLot(world, clean, objects, sim); }
  const street = order.map((o) => o.lot.id);
  // each premade household moves into its own home (PREMADE[i].home), else one of the last homes nobody took; the
  // rest stay for sale for the player (the first, cheapest among them)
  const free = homes.map((h) => h.lot.id), take = (id) => { const i = free.indexOf(id); return i >= 0 ? free.splice(i, 1)[0] : null; };
  const lots = PREMADE.map((h) => take(h.home));
  PREMADE.forEach((h, i) => { lots[i] ??= free.length > 1 ? free.pop() : null; });
  PREMADE.forEach((h, i) => { if (lots[i]) sim.addHousehold(world, { name: h.name, funds: h.funds, members: h.members.map((m) => ({ ...m })), lot: lots[i] }); });
  world.active = null; // nobody is played until the player picks a household (the sim makes the first one active)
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
  sim.setActiveHousehold?.(world, hid);
  return { ok: true, householdId: hid };
}

/** Members of the household who are on its lot (not away), for the HUD and the renderer. */
export function membersOf(world, hid) { return (world.households[hid]?.members || []).map((id) => world.neighbors[id]).filter(Boolean); }

/** Neighbors to draw on a lot: everyone whose lot is this one (the household and any visitors), not away. */
export function onLot(world, lotId) { return Object.values(world.neighbors).filter((n) => whereIs(n) === lotId && !n.away && !n.dead && !n.deceased).map((n) => n.id); }

/** The lot a neighbor is on now: the sim's `at` (visitors included), else their home `lot`. */
export const whereIs = (n) => (n.at !== undefined ? n.at : n.lot);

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

/**
 * Make the sim's objects on a lot match a list edited by buy or build mode (which edit a plain array in place):
 * new ids are added, missing ones removed (anyone using them stops), changed place, turn, level or colour moved.
 * Goes through the sim so its lot caches stay right. Returns { added, removed, moved } id lists.
 */
export function syncLotObjects(world, sim, lotId, list) {
  const out = { added: [], removed: [], moved: [] };
  const want = new Map(list.map((o) => [o.id, o]));
  for (const o of objectsOn(world, lotId)) {
    if (want.has(o.id)) continue;
    if (typeof sim.removeObject === 'function') sim.removeObject(world, o.id); else delete world.objects[o.id];
    out.removed.push(o.id);
  }
  for (const o of list) {
    const cur = world.objects[o.id];
    if (!cur) { const id = addObjectTo(world, sim, { ...o, lot: lotId }); o.id = id; out.added.push(id); continue; }
    if (cur.x === o.x && cur.z === o.z && (cur.rot || 0) === (o.rot || 0) && (cur.level || 0) === (o.level || 0) && (cur.color || 0) === (o.color || 0)) continue;
    const to = { x: o.x, z: o.z, rot: o.rot || 0, level: o.level || 0 };
    if (typeof sim.moveObject === 'function') sim.moveObject(world, o.id, to); else Object.assign(cur, to);
    cur.color = o.color || 0;
    out.moved.push(o.id);
  }
  if (out.added.length + out.removed.length + out.moved.length) sim.touchLot?.(world, lotId);
  return out;
}

/** Wall bounding box of a lot's ground level (lot metres), or null for an empty lot. */
export function houseBox(lot) {
  const walls = lot.levels?.[0]?.walls || [];
  if (!walls.length) return null;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const w of walls) { minX = Math.min(minX, w.x0, w.x1); maxX = Math.max(maxX, w.x0, w.x1); minZ = Math.min(minZ, w.z0, w.z1); maxZ = Math.max(maxZ, w.z0, w.z1); }
  return { minX, maxX, minZ, maxZ, w: maxX - minX, d: maxZ - minZ };
}
