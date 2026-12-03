// The neighborhood screen: an illustrated map of the street. Occupied lots show their household, free lots their
// price. Pick a household to play, or create one and choose where it moves in.
import { el, esc } from './dom.js';
import { icon } from './icons.js';
import { portraitSvg } from './portrait.js';
import { money, AGE_LABEL, careerInfo } from './format.js';
import { LIVE } from '../app/config.js';
import { occupants, lotsForSale, membersOf } from '../app/game.js';
import { houseBox } from '../render/scene.js';

/** Ridge and hip lines over a top-down roof rectangle (gable: one ridge along the long side; hip: ridge and corners). */
function roofLines(style, x, z, w, d) {
  const L = 'stroke="rgba(255,255,255,.38)" stroke-width="0.35" stroke-linecap="round" fill="none"';
  const along = w >= d, r = Math.min(w, d) / 2;
  const ridge = along ? `M${x + (style === 'hip' ? r : 0)} ${z + d / 2}H${x + w - (style === 'hip' ? r : 0)}` : `M${x + w / 2} ${z + (style === 'hip' ? r : 0)}V${z + d - (style === 'hip' ? r : 0)}`;
  if (style === 'flat') return `<rect x="${x + 0.8}" y="${z + 0.8}" width="${w - 1.6}" height="${d - 1.6}" rx="0.4" ${L}/>`;
  if (style !== 'hip') return `<path d="${ridge}" ${L}/><path d="M${x} ${z + d}h${w}" stroke="rgba(0,0,0,.18)" stroke-width="0.5"/>`;
  const [a, b] = along ? [[x + r, z + d / 2], [x + w - r, z + d / 2]] : [[x + w / 2, z + r], [x + w / 2, z + d - r]];
  const hips = along ? `M${x} ${z}L${a[0]} ${a[1]}L${x} ${z + d}M${x + w} ${z}L${b[0]} ${b[1]}L${x + w} ${z + d}` : `M${x} ${z}L${a[0]} ${a[1]}L${x + w} ${z}M${x} ${z + d}L${b[0]} ${b[1]}L${x + w} ${z + d}`;
  return `<path d="${ridge}" ${L}/><path d="${hips}" ${L} stroke-width="0.25"/>`;
}

/** The ground-floor door nearest the street edge (z = d), in lot metres, or null. */
function frontDoor(lot) {
  const lv = lot.levels?.[0]; let best = null;
  for (const o of lv?.openings || []) {
    if (o.kind !== 'door') continue;
    const w = lv.walls.find((x) => x.id === o.wall); if (!w) continue;
    const len = Math.hypot(w.x1 - w.x0, w.z1 - w.z0) || 1, t = Math.min(1, ((o.at || 0) + 0.5) / len);
    const p = { x: w.x0 + (w.x1 - w.x0) * t, z: w.z0 + (w.z1 - w.z0) * t };
    if (!best || p.z > best.z) best = p;
  }
  return best;
}

const hash = (s) => [...String(s)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 2166136261);

/**
 * opts: { world, app, plan, streetName, choosing: { name, members } | null, startFunds,
 *         onPlay(householdId), onCreate(), onMoveIn(lotId), onBack(), onCancelChoose() }
 */
export function showHood(host, opts) {
  const { world, app, plan } = opts;
  const root = el('div', 'nb-hood');
  const occ = occupants(world);
  const funds = opts.choosing ? opts.startFunds : Infinity;
  const forSale = new Map(lotsForSale(world, app, funds).map((l) => [l.id, l]));
  let sel = null;

  // map extents in street metres
  const S = LIVE.street;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  const rects = {};
  for (const id of app.street) {
    const tf = plan[id], lot = world.lots[id]; if (!tf || !lot) continue;
    const x0 = tf.rot ? tf.x - lot.w : tf.x, z0 = tf.rot ? tf.z - lot.d : tf.z;
    rects[id] = { x: x0, z: z0, w: lot.w, d: lot.d, flip: !!tf.rot };
    minX = Math.min(minX, x0); maxX = Math.max(maxX, x0 + lot.w); minZ = Math.min(minZ, z0); maxZ = Math.max(maxZ, z0 + lot.d);
  }
  const pad = 6;
  let P = false; // portrait: the road runs down the screen (x and z swapped when drawing); extra room under the tip and over the button
  const vbOf = () => (P ? [minZ - pad, minX - pad - 8, maxZ - minZ + pad * 2, maxX - minX + pad * 2 + 22] : [minX - pad, minZ - pad - 4, maxX - minX + pad * 2, maxZ - minZ + pad * 2 + 4]);
  let vb = vbOf();

  const lotSvg = (id) => {
    const r = rects[id], lot = world.lots[id], hid = occ[id], h = hid && world.households[hid];
    const box = houseBox(lot), sale = forSale.get(id), hh = hash(id);
    const dim = opts.choosing && !(sale && sale.affordable);
    const pulse = opts.choosing && sale?.affordable;
    // house drawn top-down in lot coords, flipped for south-side lots
    const tx = (x) => (r.flip ? r.x + r.w - x : r.x + x), tz = (z) => (r.flip ? r.z + r.d - z : r.z + z);
    let house = '';
    if (box) {
      const x0 = Math.min(tx(box.minX), tx(box.maxX)), z0 = Math.min(tz(box.minZ), tz(box.maxZ));
      const roof = lot.roof?.color || LIVE.hood.roofColors[hh % LIVE.hood.roofColors.length];
      const tall = lot.levels.length > 1, sh = tall ? 1.1 : 0.6; // a two-storey house casts a longer shadow
      // the walk from the front door to the street
      const door = frontDoor(lot);
      const walk = door ? `<rect x="${tx(door.x) - 0.9}" y="${Math.min(tz(door.z), tz(lot.d))}" width="1.8" height="${Math.abs(tz(lot.d) - tz(door.z))}" fill="#e8dfcf"/>` : '';
      house = `${walk}<rect x="${x0 + sh * 0.7}" y="${z0 + sh}" width="${box.w}" height="${box.d}" rx="0.8" fill="rgba(40,50,30,.25)"/>
        <rect x="${x0}" y="${z0}" width="${box.w}" height="${box.d}" rx="0.8" fill="${roof}"/>${roofLines(lot.roof?.style, x0, z0, box.w, box.d)}`;
    }
    const trees = [0.15, 0.85].map((f, i) => `<circle cx="${r.x + r.w * f}" cy="${r.z + (r.flip ? r.d * 0.85 : r.d * 0.15) + i}" r="${1.4 + ((hh >>> i) % 3) * 0.3}" fill="${LIVE.hood.treeGreens[(hh >>> (i + 2)) % 4]}"/>`).join('');
    const label = h ? `<tspan font-weight="900">${esc(h.name)}</tspan>` : sale ? (sale.furnished ? 'Home for sale' : 'Empty lot') : '';
    const sub = h ? `${h.members.length === 1 ? '1 person' : `${h.members.length} people`}${app.active?.household === hid ? ' · yours' : ''}` : sale ? money(sale.price) : '';
    const ly = P ? r.x + r.w - 5 : r.flip ? r.z + r.d + 2.6 : r.z - 3.4, lx = P ? r.z + r.d / 2 : r.x + r.w / 2;
    return `<g class="nb-lot ${sel === id ? 'sel' : ''} ${dim ? 'dim' : ''} ${pulse ? 'pulse' : ''}" data-lot="${id}"><g ${P ? 'transform="matrix(0 1 1 0 0 0)"' : ''}>
      <rect class="lotbg" x="${r.x}" y="${r.z}" width="${r.w}" height="${r.d}" rx="1.2" fill="${h ? '#8fcf6c' : sale?.furnished ? '#a6d98a' : '#c4e3a8'}"/>
      <rect class="lotring" x="${r.x}" y="${r.z}" width="${r.w}" height="${r.d}" rx="1.2" fill="none" stroke="rgba(255,255,255,.7)" stroke-width="0.35" ${h ? '' : 'stroke-dasharray="1 0.8"'}/>
      ${trees}${house}
      
      </g></g>
      ${!box ? `<g transform="translate(${P ? r.z + r.d / 2 : r.x + r.w / 2} ${P ? r.x + r.w / 2 - 3 : r.z + r.d / 2})"><rect x="-3.2" y="-1.6" width="6.4" height="3.2" rx="0.8" fill="#ff7a59"/><text y="0.9" text-anchor="middle" font-size="2" font-weight="900" fill="#fff">SALE</text></g>` : ''}
      <g class="lbl" data-lot="${id}"><rect x="${lx - 9}" y="${ly - 0.2}" width="18" height="${sub ? 4.6 : 2.8}" rx="1.4" fill="rgba(255,250,242,.95)"/>
      <text x="${lx}" y="${ly + 1.9}" text-anchor="middle" font-size="1.9" fill="#2a2f45" font-weight="700">${label}</text>
      ${sub ? `<text x="${lx}" y="${ly + 3.8}" text-anchor="middle" font-size="1.5" fill="#7d8196" font-weight="700">${esc(sub)}</text>` : ''}</g>`;
  };

  const roadW = S.road, walkW = S.sidewalk;
  const mapSvg = () => `<svg viewBox="${vb.join(' ')}" preserveAspectRatio="xMidYMid meet">
    <rect x="${vb[0] - 200}" y="${vb[1] - 200}" width="${vb[2] + 400}" height="${vb[3] + 400}" fill="#b5dc95"/>
    <g ${P ? 'transform="matrix(0 1 1 0 0 0)"' : ''}>
    <rect x="-1000" y="${-roadW / 2 - walkW}" width="2000" height="${walkW}" fill="#efe9dd"/>
    <rect x="-1000" y="${roadW / 2}" width="2000" height="${walkW}" fill="#efe9dd"/>
    <rect x="-1000" y="${-roadW / 2}" width="2000" height="${roadW}" fill="#6b6f78"/>
    <path d="M-1000 0H1000" stroke="#f3e6b8" stroke-width="0.3" stroke-dasharray="2.2 2.8"/></g>
    <text x="${P ? roadW / 2 - 1 : vb[0] + 3}" y="${P ? vb[1] + vb[3] - 3 : roadW / 2 - 1}" ${P ? `transform="rotate(-90 ${roadW / 2 - 1} ${vb[1] + vb[3] - 3})"` : ''} font-size="1.8" font-weight="900" fill="rgba(255,255,255,.7)" letter-spacing="0.3">${esc((opts.streetName || 'Linden Row').toUpperCase())}</text>
    ${app.street.filter((id) => rects[id]).map(lotSvg).join('')}
  </svg>`;

  root.innerHTML = `<div class="nb-hood-top nb-card" style="margin:calc(8px + var(--sat)) 8px 0;border-radius:18px;padding-top:10px">
      <button class="nb-iconbtn" data-a="back" aria-label="Back" style="box-shadow:none">${icon('back')}</button>
      <div class="nb-grow"><h1>${esc(opts.streetName || 'Linden Row')}</h1><p>${Object.values(world.households).filter((h) => h.lot).length} households · ${forSale.size} lots for sale</p></div>
    </div>
    <div class="nb-hood-map"></div>
    <div class="nb-hood-bar">${opts.choosing ? `<button class="nb-btn ghost nb-card" data-a="cancelchoose">${icon('close')} Cancel</button>` : `<button class="nb-btn primary big" data-a="create">${icon('plus')} New household</button>`}</div>
    ${opts.choosing ? `<div class="nb-hood-hint nb-card">${icon('home')} Choose a home for the ${esc(opts.choosing.name)} household · ${money(opts.startFunds)}</div>`
    : !app.active ? `<div class="nb-hood-hint nb-card">${icon('people')} Tap a family to play them, or start your own with New household</div>` : ''}`;
  const map = root.querySelector('.nb-hood-map');
  let info = null;
  const draw = () => { const r = map.getBoundingClientRect(); P = r.height > r.width * 1.15; vb = vbOf(); map.innerHTML = mapSvg(); };
  const onResize = () => draw(); addEventListener('resize', onResize);
  draw();

  const showInfo = (id) => {
    info?.remove(); info = null; sel = id; draw();
    if (!id) return;
    const lot = world.lots[id], hid = occ[id], h = hid && world.households[hid], sale = forSale.get(id);
    info = el('div', 'nb-hood-info nb-card');
    if (h) {
      const mem = membersOf(world, hid);
      info.innerHTML = `<div class="nb-row"><div class="nb-grow"><h2>The ${esc(h.name)} household</h2><div class="nb-muted" style="font-weight:700;font-size:13px">${esc(lot.name || id)}</div></div><button class="nb-iconbtn" data-a="close" style="box-shadow:none">${icon('close')}</button></div>
        <div class="members">${mem.map((n) => `<div class="member">${portraitSvg(n, 52)}<span>${esc(n.first)}</span><small class="nb-muted">${AGE_LABEL[n.age] || ''}</small>${n.career?.id ? `<small class="job">${esc(careerInfo(n.career)?.title || '')}</small>` : ''}</div>`).join('')}</div>
        <div class="facts"><span class="nb-fact">${icon('money')} ${money(h.funds)}</span><span class="nb-fact">${mem.length === 1 ? '1 person' : `${mem.length} people`}</span></div>
        ${opts.choosing ? '<div class="nb-muted">Someone already lives here.</div>' : `<button class="nb-btn primary big" style="width:100%" data-a="play" data-h="${hid}">${icon('play1')} Play the ${esc(h.name)}s</button>`}`;
    } else if (sale) {
      const can = !opts.choosing || sale.affordable;
      info.innerHTML = `<div class="nb-row"><div class="nb-grow"><h2>${esc(lot.name || id)}</h2><div class="nb-muted" style="font-weight:700;font-size:13px">${sale.furnished ? 'Furnished starter home' : 'Empty lot'} · ${lot.w} × ${lot.d} m</div></div><button class="nb-iconbtn" data-a="close" style="box-shadow:none">${icon('close')}</button></div>
        <div class="facts"><span class="nb-fact">${icon('money')} ${money(sale.price)}</span>${opts.choosing ? `<span class="nb-fact">Left after: ${money(opts.startFunds - sale.price)}</span>` : ''}</div>
        ${opts.choosing ? `<button class="nb-btn primary big" style="width:100%" data-a="movein" data-lot="${id}" ${can ? '' : 'disabled'}>${icon('home')} ${can ? 'Move in here' : 'Too expensive'}</button>`
          : `<button class="nb-btn mint big" style="width:100%" data-a="create">${icon('plus')} Create a household to move in</button>`}`;
    }
    root.appendChild(info);
  };

  root.addEventListener('click', (e) => {
    if (!opts.choosing) root.querySelector('.nb-hood-hint')?.remove(); // the tip has done its job once they tap
    const a = e.target.closest('[data-a]');
    if (a) {
      const k = a.dataset.a;
      if (k === 'back') opts.onBack?.();
      if (k === 'create') opts.onCreate?.();
      if (k === 'close') showInfo(null);
      if (k === 'play') opts.onPlay?.(a.dataset.h);
      if (k === 'movein') opts.onMoveIn?.(a.dataset.lot);
      if (k === 'cancelchoose') opts.onCancelChoose?.();
      return;
    }
    const g = e.target.closest('[data-lot]');
    if (g) showInfo(g.dataset.lot); else if (e.target.closest('svg') && !e.target.closest('[data-lot]')) showInfo(null);
  });
  host.appendChild(root); draw();
  // when choosing, open the first affordable lot so the next step is obvious
  if (opts.choosing) { const first = [...forSale.values()].sort((a, b) => b.furnished - a.furnished).find((l) => l.affordable); if (first) showInfo(first.id); }
  return { root, close: () => { removeEventListener('resize', onResize); root.remove(); } };
}
