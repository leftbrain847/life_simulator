// Print a lot as ASCII (debugging starter homes): node tools/lot_ascii.mjs [starterIndex] [level]
import * as L from '../src/lot/index.js';

export function lotAscii(lot, objects = [], level = 0) {
  const W = 2 * lot.w + 1, D = 2 * lot.d + 1;
  const g = Array.from({ length: D }, () => Array(W).fill(' '));
  const lv = lot.levels[level];
  for (let z = 0; z < lot.d; z++) for (let x = 0; x < lot.w; x++) {
    const f = lv?.floors[`${x},${z}`];
    g[2 * z + 1][2 * x + 1] = f ? (f.startsWith('grass') ? ',' : f.startsWith('stone') || f === 'concrete' ? ':' : '.') : ' ';
  }
  for (const w of lv?.walls || []) for (const u of L.wallUnits(w)) {
    const [k, rest] = u.key.split(':');
    const [x, z] = rest.split(',').map(Number);
    if (k === 'h') g[2 * z][2 * x + 1] = '-';
    if (k === 'v') g[2 * z + 1][2 * x] = '|';
    if (k === 'd') g[2 * z + 1][2 * x + 1] = '\\';
    if (k === 'a') g[2 * z + 1][2 * x + 1] = '/';
  }
  for (const w of lv?.walls || []) for (const u of L.wallUnits(w)) for (const p of [[u.x0, u.z0], [u.x1, u.z1]]) g[2 * p[1]][2 * p[0]] = '+';
  for (const o of lv?.openings || []) {
    const w = lv.walls.find((w) => w.id === o.wall);
    const { dx, dz } = L.wallDir(w);
    const [a, b] = L.openingSpan(o);
    for (let s = a + 0.05; s < b; s += 0.25) {
      const x = w.x0 + dx * s, z = w.z0 + dz * s;
      const gx = dz === 0 ? 2 * Math.floor(x) + 1 : 2 * Math.round(x), gz = dx === 0 ? 2 * Math.floor(z) + 1 : 2 * Math.round(z);
      if (g[gz]?.[gx] !== undefined) g[gz][gx] = o.kind === 'door' ? 'D' : 'W';
    }
  }
  for (const st of lv?.stairs || []) {
    const R = L.stairsRect(st);
    for (let z = R.z0; z < R.z1; z++) for (let x = R.x0; x < R.x1; x++) g[2 * z + 1][2 * x + 1] = '=';
  }
  const legend = new Map();
  let code = 65;
  for (const o of objects.filter((o) => (o.level || 0) === level)) {
    const it = L.itemOf(o.item);
    if (!it || it.wallMounted || it.onSurface || L.layerOf(it) === 'rug' || L.layerOf(it) === 'ceiling') continue;
    if (!legend.has(o.item)) legend.set(o.item, String.fromCharCode(code++ > 90 ? code + 6 : code - 1));
    const R = L.footprintRect(it, o);
    for (let z = R.z0; z < R.z1; z++) for (let x = R.x0; x < R.x1; x++) g[2 * z + 1][2 * x + 1] = legend.get(o.item);
  }
  for (const p of level === 0 ? lot.landscape || [] : []) g[2 * Math.floor(p.z) + 1][2 * Math.floor(p.x) + 1] = p.kind === 'tree' ? 'T' : '*';
  return g.map((r) => r.join('')).join('\n') + '\n' + [...legend].map(([k, v]) => `${v}=${k}`).join(' ');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const homes = L.starterHomes();
  const i = +(process.argv[2] || 0), level = +(process.argv[3] || 0);
  const h = homes[i];
  console.log(h.name);
  console.log(lotAscii(h, h.objects, level));
  console.log(L.rooms(h, level, h.objects).map((r) => `${r.id}:${r.kind}(${r.area})`).join(' '));
}
