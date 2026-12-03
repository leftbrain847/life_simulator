// The pie menu: interactions in a ring round the tap, the target in the hub. Pages of LIVE.ui.piePage with a
// "More" item. Keyboard: arrows move, Enter picks, Esc closes. Pure layout in pieLayout() (tested).
import { el, esc } from './dom.js';
import { icon, actionIcon, hasIcon } from './icons.js';
import { LIVE } from '../app/config.js';

/**
 * Where n items go round (cx, cy) with radius r inside a w x h screen (margin m): angles from the top, clockwise; the
 * centre moves in from the edges so every item fits. Returns { cx, cy, items: [{ x, y, dx, dy }] } (dx/dy from the hub).
 */
export function pieLayout(n, cx, cy, r, w, h, m = 70, itemW = 150) {
  const half = itemW / 2;
  // many choices, or a narrow screen: two columns either side of the hub, so labels never overlap or leave the screen
  if (n > 6 || w < 500) {
    const rows = Math.ceil(n / 2), hub = r * 0.5;
    const off = Math.max(half + 8, Math.min(half + hub + 10, w / 2 - half - 6));
    const x = Math.max(off + half + 6, Math.min(w - off - half - 6, cx));
    const span = (rows - 1) * m;
    // room above the top row for the hub's name and note (they would sit between the columns, under the labels)
    const above = Math.max(m * 0.6, Math.min(m * 1.6, h - span - m * 1.2));
    const y = Math.max(span / 2 + above, Math.min(h - span / 2 - m * 0.6, cy));
    const items = [];
    for (let i = 0; i < n; i++) {
      const right = i >= rows, row = right ? i - rows : i;
      const dx = right ? off : -off, dy = -span / 2 + row * m;
      items.push({ x: x + dx, y: y + dy, dx, dy });
    }
    return { cx: x, cy: y, items, labelY: -span / 2 - above * 0.72 };
  }
  const x = Math.max(r * 1.35 + half + 8, Math.min(w - r * 1.35 - half - 8, cx));
  const y = Math.max(r + m * 0.5, Math.min(h - r - m * 0.5, cy));
  const items = [];
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    const dx = Math.cos(a) * r * 1.35, dy = Math.sin(a) * r;
    items.push({ x: x + dx, y: y + dy, dx, dy });
  }
  return { cx: x, cy: y, items, labelY: null };
}

/**
 * What the pie shows for a list of choices from the sim: the ones you can do now first; a reason shared by several
 * greyed-out choices ("Busy talking") becomes one note instead of a wall of disabled items; at most `keepDisabled`
 * other greyed-out ones stay (they teach what exists). Returns { items, note, hidden } (hidden: dropped count).
 */
export function pieChoices(items, { keepDisabled = LIVE.ui.pieKeepDisabled } = {}) {
  const on = items.filter((it) => !it.disabled), off = items.filter((it) => it.disabled);
  const count = new Map();
  for (const it of off) { const r = typeof it.disabled === 'string' ? it.disabled : ''; count.set(r, (count.get(r) || 0) + 1); }
  let note = '', top = 0;
  for (const [r, n] of count) if (r && n >= 2 && n > top) { note = r; top = n; }
  const rest = off.filter((it) => it.disabled !== note).slice(0, on.length ? keepDisabled : keepDisabled + 2);
  return { items: [...on, ...rest], note, hidden: off.length - rest.length };
}

/**
 * Open a pie. opts: { x, y, title, note?, hubHtml, items, onPick(id, item), onClose() }. Items take the sim's shape
 * ({ id, label, disabled? }) or 3d_engine verbs.js menuFor() entries ({ id, label, icon, far, data }).
 */
export function openPie(host, opts) {
  const root = el('div', 'nb-pie');
  const per = LIVE.ui.piePage, phone = innerWidth < 700;
  const R = LIVE.ui.pieRadius[phone ? 'phone' : 'desktop'];
  let page = 0, focus = -1;
  const pages = []; for (let i = 0; i < opts.items.length; i += per) pages.push(opts.items.slice(i, i + per));
  if (!pages.length) pages.push([]);
  const draw = () => {
    const list = pages[page].map((it) => ({ ...it }));
    if (pages.length > 1) list.push({ id: '__more', label: page + 1 < pages.length ? 'More…' : 'Back', more: true });
    const itemW = phone ? LIVE.ui.pieItemWidth.phone : LIVE.ui.pieItemWidth.desktop;
    const L = pieLayout(list.length, opts.x, opts.y, R + (list.length > 6 ? 14 : 0), innerWidth, innerHeight, 70, itemW);
    root.innerHTML = `<div class="nb-pie-c" style="left:${L.cx}px;top:${L.cy}px">
      <button class="nb-pie-hub" data-a="close" aria-label="Close">${opts.hubHtml || icon('close')}</button>
      ${opts.title ? `<div class="nb-pie-name"${L.labelY != null ? ` style="top:${L.labelY}px"` : ''}>${esc(opts.title)}</div>` : ''}${opts.note ? `<div class="nb-pie-note"${L.labelY != null ? ` style="top:${L.labelY + 26}px"` : ''}>${esc(opts.note)}</div>` : ''}</div>
      ${list.map((it, i) => `<button class="nb-pie-item ${it.disabled ? 'dis' : ''} ${it.more ? 'more' : ''}" data-i="${i}" style="max-width:${itemW}px;left:${L.items[i].x}px;top:${L.items[i].y}px;--fx:${-L.items[i].dx}px;--fy:${-L.items[i].dy}px;animation-delay:${i * 22}ms" ${it.disabled ? `title="${esc(it.disabled)}"` : ''}>
        <span class="pi">${icon(it.more ? 'more' : hasIcon(it.icon) ? it.icon : actionIcon({ interaction: it.id }))}</span><span class="pl">${esc(it.label)}${it.far ? ' <small>· walk there</small>' : ''}${it.cost && !it.disabled ? ` <small class="cost">$${Math.round(it.cost)}</small>` : ''}${it.disabled ? `<br><small>${esc(typeof it.disabled === 'string' ? it.disabled : '')}</small>` : ''}</span></button>`).join('')}`;
    root._list = list;
  };
  const close = () => { root.remove(); removeEventListener('keydown', key); opts.onClose?.(); };
  const choose = (i) => {
    const it = root._list[i]; if (!it) return;
    if (it.more) { page = (page + 1) % pages.length; focus = -1; draw(); return; }
    if (it.disabled) return;
    root.remove(); removeEventListener('keydown', key); opts.onPick(it.id, it);
  };
  const key = (e) => {
    const n = root._list.length;
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { focus = (focus + 1) % n; root.querySelector(`[data-i="${focus}"]`)?.focus(); e.preventDefault(); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { focus = (focus - 1 + n) % n; root.querySelector(`[data-i="${focus}"]`)?.focus(); e.preventDefault(); }
    else if (/^[1-9]$/.test(e.key)) choose(+e.key - 1);
  };
  root.addEventListener('pointerdown', (e) => { if (e.target === root && performance.now() - openedAt > 100) { e.preventDefault(); close(); } });
  // the tap that opened the pie still sends its click (touch); it lands on the hub under the finger: ignore it
  const openedAt = performance.now();
  root.addEventListener('click', (e) => { if (performance.now() - openedAt < 400) return; const b = e.target.closest('[data-i]'); if (b) choose(+b.dataset.i); else if (e.target.closest('[data-a=close]')) close(); });
  addEventListener('keydown', key);
  draw(); host.appendChild(root);
  return { close, root };
}
