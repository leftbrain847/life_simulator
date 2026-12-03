// STUB (live agent): a stand-in for the build agent's src/lot/index.js until it is merged. Enough of the Lot API to
// make starter homes and empty lots for the street, and a coarse canPlace for the buy-mode stub.
const rect = (walls, x0, z0, x1, z1, inside, outside) => {
  const w = (a, b, c, d) => walls.push({ id: `w${walls.length + 1}`, x0: a, z0: b, x1: c, z1: d, height: 2.8, inside, outside });
  w(x0, z0, x1, z0); w(x1, z0, x1, z1); w(x1, z1, x0, z1); w(x0, z1, x0, z0);
};
const fill = (floors, x0, z0, x1, z1, mat) => { for (let x = x0; x < x1; x++) for (let z = z0; z < z1; z++) floors[`${x},${z}`] = mat; };

export function emptyLot({ id, w = 20, d = 16, name = 'Empty lot', price = 9000 }) {
  return { id, name, w, d, price, value: price, levels: [{ walls: [], openings: [], floors: {} }], roof: { style: 'gable', color: '#5a4a42' }, terrain: { grass: '#6fae4f' } };
}

function house(id, name, price, ox, oz, W, D, palette) {
  const lot = emptyLot({ id, w: 22, d: 18, name, price });
  const L = lot.levels[0];
  rect(L.walls, ox, oz, ox + W, oz + D, palette.inside, palette.outside);
  const mid = ox + Math.round(W * 0.58);
  L.walls.push({ id: 'w5', x0: mid, z0: oz, x1: mid, z1: oz + D, height: 2.8, inside: palette.inside2, outside: palette.inside });
  L.walls.push({ id: 'w6', x0: mid, z0: oz + 4, x1: ox + W, z1: oz + 4, height: 2.8, inside: 'tile_white', outside: palette.inside2 });
  L.openings.push({ id: 'd1', wall: 'w3', at: W - 3.5, kind: 'door', item: 'door_basic' });
  L.openings.push({ id: 'd2', wall: 'w5', at: D - 2.5, kind: 'door', item: 'door_basic' });
  L.openings.push({ id: 'd3', wall: 'w6', at: 1.5, kind: 'door', item: 'door_basic' });
  L.openings.push({ id: 'n1', wall: 'w3', at: 2, kind: 'window', item: 'window_basic' });
  L.openings.push({ id: 'n2', wall: 'w1', at: 3, kind: 'window', item: 'window_basic' });
  L.openings.push({ id: 'n3', wall: 'w2', at: 6, kind: 'window', item: 'window_basic' });
  fill(L.floors, ox, oz, mid, oz + D, palette.floor);
  fill(L.floors, mid, oz + 4, ox + W, oz + D, 'carpet_beige');
  fill(L.floors, mid, oz, ox + W, oz + 4, 'tile_white');
  lot.roof = { style: 'gable', color: palette.roof };
  const o = (item, x, z, rot = 0, color = 0) => ({ item, lot: id, x: ox + x, z: oz + z, level: 0, rot, color, state: {} });
  const objects = [
    o('fridge_basic', 0, 0), o('stove_basic', 1, 0), o('counter_kitchen', 2, 0), o('sink_kitchen', 3, 0),
    o('table_dining_4', 1, 3), o('chair_dining', 1, 2), o('chair_dining', 2, 4, 2),
    o('sofa_3', 1, D - 2, 2), o('table_coffee', 1, D - 3.6 | 0), o('tv_flat', 1, D - 6 | 0, 0),
    o('lamp_floor', 0, D - 2), o('plant_floor', mid - ox - 1, 0), o('bookshelf', mid - ox - 1, D - 3, 3),
    o('rug_rect', 1, D - 5 | 0), o('stereo', 4, D - 2, 2), o('trash_can', 4, 0),
    o('toilet_basic', mid - ox, 0), o('shower_stall', W - 1, 0), o('sink_kitchen', mid - ox + 1, 0),
    o('bed_double', W - 3, D - 3, 2), o('lamp_floor', W - 1, 5), o('computer_desktop', mid - ox, 5, 1), o('easel', W - 1, D - 1, 3),
  ];
  return { ...lot, objects };
}

export function starterHomes() {
  return [
    house('home_maple', '12 Maple Way', 18500, 4, 3, 12, 10, { inside: 'paint_cream', inside2: 'paint_sage', outside: 'siding_white', floor: 'oak_planks', roof: '#6b4f45' }),
    house('home_birch', '4 Birch Lane', 16000, 5, 4, 11, 9, { inside: 'paint_sky', inside2: 'paint_white', outside: 'siding_blue', floor: 'walnut_planks', roof: '#4e5a66' }),
    house('home_cedar', '7 Cedar Court', 21000, 3, 3, 13, 11, { inside: 'paint_blush', inside2: 'paint_cream', outside: 'brick_red', floor: 'oak_planks', roof: '#46525a' }),
  ];
}

export function canPlace(lot, objects, item, x, z, rot) {
  const fw = rot % 2 ? item.footprint[1] : item.footprint[0], fd = rot % 2 ? item.footprint[0] : item.footprint[1];
  if (x < 0 || z < 0 || x + fw > lot.w || z + fd > lot.d) return { ok: false, reason: 'Outside the lot' };
  return { ok: true };
}
export function lotValue(lot, objects, catalog) { return (lot.price || 0) + objects.reduce((s, o) => s + (catalog.find((c) => c.id === o.item)?.price || 0), 0); }
