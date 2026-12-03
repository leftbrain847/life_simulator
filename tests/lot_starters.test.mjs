import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/lot/index.js';

const homes = L.starterHomes();
const front = (h) => ({ x: h.w / 2, z: h.d - 0.5, level: 0 }); // the street edge

test('starters: seven furnished homes plus empty lots of different sizes', () => {
  assert.equal(homes.length, 7);
  const ids = new Set(homes.map((h) => h.id));
  assert.equal(ids.size, 7);
  assert.equal(new Set(homes.map((h) => h.name)).size, 7);
  for (const h of homes) {
    assert.ok(h.objects.length > 30, `${h.name} is furnished`);
    assert.ok(h.w >= 28 && h.w <= 34 && h.d >= 18 && h.d <= 24, `${h.name} is 30x20-ish`);
    assert.ok(h.price > h.w * h.d * L.LOT.costs.landPerTile);
    for (const o of h.objects) assert.equal(o.lot, h.id);
  }
  const empties = L.emptyLots();
  assert.ok(empties.length >= 2 && empties.length <= 4);
  assert.ok(new Set(empties.map((e) => `${e.w}x${e.d}`)).size >= 2);
  for (const e of empties) assert.deepEqual(e.objects, []);
  assert.equal(L.neighborhoodLots().length, homes.length + empties.length);
});

test('starters: fresh copies each call and deterministic', () => {
  const again = L.starterHomes();
  assert.deepEqual(JSON.parse(JSON.stringify(again)), JSON.parse(JSON.stringify(homes)));
  again[0].levels[0].walls.length = 0;
  assert.ok(L.starterHomes()[0].levels[0].walls.length > 0);
});

test('starters: one home has two storeys joined by stairs', () => {
  const two = homes.find((h) => h.levels.length > 1 && h.levels[0].stairs.length);
  assert.ok(two);
  assert.ok(two.objects.some((o) => o.level === 1));
});

test('starters: every object passes the placement rules where it stands', () => {
  for (const h of homes) {
    for (const o of h.objects) {
      const r = L.canPlace(h, h.objects, o.item, o.x, o.z, o.rot, o.level, { ignore: o.id });
      assert.ok(r.ok, `${h.name}: ${o.item} at ${o.x},${o.z}: ${r.reason}`);
    }
  }
});

test('starters: every kitchen, bathroom and bedroom is sensibly furnished', () => {
  const need = {
    kitchen: [['fridge'], ['stove'], ['sink_kitchen'], ['counter']],
    bathroom: [['toilet'], ['sink']],
    bedroom: [['bed']],
  };
  for (const h of homes) {
    const kinds = [];
    for (let level = 0; level < h.levels.length; level++) {
      for (const r of L.rooms(h, level, h.objects)) {
        kinds.push(...r.kinds);
        const inRoom = h.objects.filter((o) => (o.level || 0) === level && r.tiles.includes(`${o.x},${o.z}`));
        const tags = new Set(inRoom.flatMap((o) => [o.item, ...(L.itemOf(o.item).tags || [])]));
        for (const kind of r.kinds) for (const any of need[kind] || []) assert.ok(any.some((t) => tags.has(t)), `${h.name} ${r.id} ${kind} lacks ${any}`);
      }
    }
    for (const k of ['kitchen', 'bathroom', 'bedroom', 'living']) assert.ok(kinds.includes(k), `${h.name} has a ${k}`);
    // a full bathroom somewhere (shower or bath)
    assert.ok(h.objects.some((o) => /shower|bathtub/.test(o.item)), `${h.name} can wash`);
    // seats at the dining table
    assert.ok(h.objects.some((o) => /table_dining/.test(o.item)));
  }
  // the family home has two bedrooms
  assert.ok(L.rooms(homes[1], 0, homes[1].objects).filter((r) => r.kind === 'bedroom').length >= 2);
});

test('starters: every object can be used, reached on foot from the street', () => {
  for (const h of homes) {
    const bad = L.unreachableObjects(h, h.objects, front(h));
    assert.deepEqual(bad.map((o) => `${o.item}@${o.x},${o.z},L${o.level}`), [], h.name);
  }
});

test('starters: every room can be walked into from the front door', () => {
  for (const h of homes) {
    const nav = L.createNav(h, h.objects);
    for (let level = 0; level < h.levels.length; level++) {
      for (const r of L.rooms(h, level)) {
        const g = nav.grid(level);
        // any free cell of the room is reachable
        const free = r.tiles.flatMap((k) => {
          const [x, z] = k.split(',').map(Number);
          return [[x + 0.25, z + 0.25], [x + 0.75, z + 0.75]];
        }).filter(([x, z]) => { const [i, j] = L.cellOf(g, x, z); return !g.blocked[j * g.nx + i]; });
        assert.ok(free.length, `${h.name} ${r.id} has floor space`);
        // (a cell boxed in between furniture corners may be shut off; the room is not)
        assert.ok(free.some(([x, z]) => nav.route(front(h), { x, z, level }).length), `${h.name} ${r.id} (${r.kind}) reachable`);
      }
    }
  }
});

test('starters: roofs cover the homes', () => {
  for (const h of homes) {
    const plan = L.roofPlan(h);
    assert.ok(plan.length >= 1);
    const top = Math.max(...plan.map((p) => p.level));
    assert.equal(top, h.levels.length - 1);
  }
});

test('starters: every seat in a room with a TV faces the TV', () => {
  const DIR = [[0, 1], [1, 0], [0, -1], [-1, 0]]; // rot / spot face 0..3: +z, +x, -z, -x
  let checked = 0;
  for (const h of homes) {
    for (let level = 0; level < h.levels.length; level++) {
      const here = h.objects.filter((o) => (o.level || 0) === level);
      for (const tv of here.filter((o) => (L.itemOf(o.item).tags || []).includes('tv'))) {
        const [tw, td] = L.itemOf(tv.item).footprint, c = tv.rot % 2 ? { x: tv.x + td / 2, z: tv.z + tw / 2 } : { x: tv.x + tw / 2, z: tv.z + td / 2 };
        const room = L.roomAt(h, level, c.x, c.z);
        for (const o of here) {
          const it = L.itemOf(o.item);
          if (!/sofa|loveseat|chair_lounge/.test(o.item)) continue;
          const seat = L.spotsWorld(it, o)[0];
          if (L.roomAt(h, level, seat.x, seat.z)?.index !== room?.index) continue;
          const [dx, dz] = DIR[seat.face], vx = c.x - seat.x, vz = c.z - seat.z;
          assert.ok((dx * vx + dz * vz) / Math.hypot(vx, vz) > 0.5, `${h.name}: ${o.item} at ${o.x},${o.z} r${o.rot} looks away from ${tv.item} at ${tv.x},${tv.z}`);
          checked++;
        }
      }
    }
  }
  assert.ok(checked >= homes.length, `${checked} seats checked`);
});

test('starters: a flipped variant is the plan mirrored, not a copy', () => {
  const byId = Object.fromEntries(homes.map((h) => [h.id, h]));
  const a = byId.lot1, b = byId.lot4;
  assert.equal(a.objects.length, b.objects.length);
  const sofaA = a.objects.find((o) => /sofa/.test(o.item)), sofaB = b.objects.find((o) => /sofa|loveseat/.test(o.item));
  assert.equal(sofaB.item, 'loveseat');
  assert.equal(sofaB.x, a.w - sofaA.x - 2);
  const bedA = a.objects.find((o) => o.item === 'bed_double'), bedB = b.objects.find((o) => o.item === 'bed_double_deluxe');
  assert.ok(bedB && bedB.x === a.w - bedA.x - 2 && bedB.z === bedA.z);
  assert.notDeepEqual(Object.values(a.levels[0].floors).sort(), Object.values(b.levels[0].floors).sort());
});
