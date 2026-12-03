// STUB (live agent): stand-in for the build agent's src/ui/build.js (openBuildMode(ctx)). Tap two points to draw a
// wall ($70 per metre); that's all, the real build mode brings walls, rooms, doors, paint, floors and roofs.
export function openBuildMode(ctx) {
  const el = document.createElement('div'); el.className = 'nb-stub-mode nb-card';
  el.innerHTML = `<div class="nb-row"><b>Build</b><span class="nb-muted">Stand-in: tap two points on the lot to draw a wall ($70/m).</span></div>`;
  let first = null;
  const tap = (e) => {
    if (e.target !== ctx.canvas) return;
    const g = ctx.view.pickGround(e.clientX, e.clientY); if (!g) return;
    const p = { x: Math.round(g.x), z: Math.round(g.z) };
    if (!first) { first = p; ctx.notify('Now tap where the wall ends.'); return; }
    if (p.x !== first.x && p.z !== first.z) { if (Math.abs(p.x - first.x) > Math.abs(p.z - first.z)) p.z = first.z; else p.x = first.x; }
    const len = Math.hypot(p.x - first.x, p.z - first.z);
    if (len >= 1 && ctx.spend(len * 70, 'Wall')) {
      const L = ctx.lot.levels[0]; L.walls.push({ id: `w${Date.now() % 1e6}`, x0: first.x, z0: first.z, x1: p.x, z1: p.z, height: 2.8, inside: 'paint_white', outside: 'siding_white' });
      ctx.refresh();
    }
    first = null;
  };
  ctx.canvas.addEventListener('click', tap); ctx.host.appendChild(el);
  return { close() { ctx.canvas.removeEventListener('click', tap); el.remove(); } };
}
