// The new-household path on the real street (real sim, lot model and catalog): after the creator there is always a
// home the household can afford, the neighborhood opens it, and moving in works. Guards "no Move in here button".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/index.js';
import { CATALOG } from '../src/content/catalog.js';
import * as lotApi from '../src/lot/index.js';
import { newGame, lotsForSale, moveInNew, occupants } from '../src/app/game.js';
import { LIVE } from '../src/app/config.js';

lotApi.useGameCatalog(CATALOG);
const fresh = () => newGame({ sim, lotApi, catalog: CATALOG, seed: LIVE.start.seed });

test('move in: the starting funds buy a furnished home on the street, and moving in there works', () => {
  const { world, app } = fresh();
  const sale = lotsForSale(world, app, LIVE.start.funds);
  const home = sale.filter((l) => l.furnished && l.affordable).sort((a, b) => a.price - b.price)[0];
  assert.ok(home, `a furnished home under ${LIVE.start.funds}: ${JSON.stringify(sale)}`);
  const r = moveInNew(world, app, sim, { name: 'Tester', members: [{ first: 'Ada', age: 'adult' }] }, home.id);
  assert.ok(r.ok, r.reason);
  assert.equal(occupants(world)[home.id], r.householdId);
});

test('move in: every premade household has its own home and the street keeps homes and lots for sale', () => {
  const { world, app } = fresh();
  const hh = Object.values(world.households).filter((h) => h.lot);
  assert.equal(hh.length, 5);
  assert.equal(new Set(hh.map((h) => h.lot)).size, 5);
  const sale = lotsForSale(world, app, LIVE.start.funds);
  assert.ok(sale.some((l) => l.furnished) && sale.some((l) => !l.furnished));
  assert.ok(sale.every((l) => !l.furnished || l.price > 0));
});
