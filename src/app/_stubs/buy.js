// STUB (live agent): stand-in for the furniture agent's src/ui/buy.js (openBuyMode(ctx)). A catalog strip; pick an
// item, move the ghost over the lot, tap to buy and place; tap a placed object with nothing picked to sell it.
export function openBuyMode(ctx) {
  const el = document.createElement('div'); el.className = 'nb-stub-mode nb-card';
  const items = ctx.catalog.filter((c) => c.category !== 'build');
  let pick = null, rot = 0, at = null;
  el.innerHTML = `<div class="nb-row"><b>Buy</b><span class="nb-muted">Stand-in catalog</span><span class="nb-grow"></span><button class="nb-btn" data-a="rot">Rotate</button></div>
    <div class="nb-stub-strip">${items.map((c) => `<button class="nb-stub-item" data-id="${c.id}"><i style="background:${c.colors?.[0] || '#ccc'}"></i><span>${c.name}</span><b>$${c.price}</b></button>`).join('')}</div>`;
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-id]'); if (b) { pick = ctx.catalog.find((c) => c.id === b.dataset.id); el.querySelectorAll('.nb-stub-item').forEach((x) => x.classList.toggle('on', x === b)); }
    if (e.target.closest('[data-a=rot]')) { rot = (rot + 1) % 4; show(); }
  });
  const show = () => { if (!pick || !at) return ctx.view.ghost(null); const fp = rot % 2 ? [pick.footprint[1], pick.footprint[0]] : pick.footprint; const x = Math.round(at.x - fp[0] / 2), z = Math.round(at.z - fp[1] / 2); at.tx = x; at.tz = z; at.ok = ctx.lotApi.canPlace(ctx.lot, (typeof ctx.objects === 'function' ? ctx.objects() : ctx.objects), pick, x, z, rot, 0).ok && ctx.funds() >= pick.price; ctx.view.ghost(pick, x, z, rot, at.ok); };
  const move = (e) => { if (!pick) return; const g = ctx.view.pickGround(e.clientX, e.clientY); if (g) { at = g; show(); } };
  const tap = (e) => {
    if (e.target !== ctx.canvas) return;
    if (pick) { move(e); if (at?.ok && ctx.spend(pick.price, pick.name)) { ctx.addObject({ item: pick.id, x: at.tx, z: at.tz, rot, level: 0, color: 0, state: {} }); ctx.notify(`Bought ${pick.name}.`); } return; }
    const hit = ctx.view.pick(e.clientX, e.clientY);
    if (hit.kind === 'object') { const o = (typeof ctx.objects === 'function' ? ctx.objects() : ctx.objects).find((x) => x.id === hit.id); const it = o && ctx.catalog.find((c) => c.id === o.item); if (it) { ctx.removeObject(o.id); ctx.refund(Math.round(it.price * 0.7)); ctx.notify(`Sold ${it.name} for $${Math.round(it.price * 0.7)}.`); } }
  };
  const key = (e) => { if (e.key === 'r' || e.key === 'R') { rot = (rot + 1) % 4; show(); } if (e.key === 'Escape') { pick = null; ctx.view.ghost(null); } };
  ctx.canvas.addEventListener('pointermove', move); ctx.canvas.addEventListener('click', tap); addEventListener('keydown', key);
  ctx.host.appendChild(el);
  return { close() { ctx.canvas.removeEventListener('pointermove', move); ctx.canvas.removeEventListener('click', tap); removeEventListener('keydown', key); ctx.view.ghost(null); el.remove(); } };
}
