// Options: graphics quality, free will, aging, sound; save, load, back to the street or the title.
import { modal } from './dom.js';
import { icon } from './icons.js';

export const DEFAULT_SETTINGS = { quality: 'auto', autonomy: true, aging: true, muted: true, volume: 0.6, music: true, ambient: true };

/** opts: { settings, onChange(settings), onSave(), onLoad(), onHood(), onTitle(), inGame } */
export function openOptions(host, opts) {
  const s = { ...opts.settings };
  const sw = (k, label, sub = '') => `<div class="nb-opt"><span>${label}${sub ? `<br><small class="nb-muted">${sub}</small>` : ''}</span><button class="nb-switch ${s[k] ? 'on' : ''}" data-k="${k}" role="switch" aria-checked="${!!s[k]}" aria-label="${label}"></button></div>`;
  const m = modal(host, '', { onClose: opts.onClose });
  const draw = () => {
    m.card.innerHTML = `<div class="nb-row"><h2 class="nb-grow">Options</h2><button class="nb-iconbtn" data-a="x" style="box-shadow:none" aria-label="Close">${icon('close')}</button></div>
      <h3>Graphics</h3>
      <div class="nb-opt"><span>Quality</span><div class="nb-seg">${['auto', 'low', 'medium', 'high'].map((q) => `<button data-q="${q}" class="${s.quality === q ? 'on' : ''}">${q[0].toUpperCase() + q.slice(1)}</button>`).join('')}</div></div>
      ${opts.inGame ? `<h3>Gameplay</h3>${sw('autonomy', 'Free will', 'Neighbors look after themselves when idle')}${sw('aging', 'Aging', 'Neighbors grow up and grow old')}` : ''}
      <h3>Sound</h3>
      <div class="nb-opt"><span>Sound</span><button class="nb-switch ${!s.muted ? 'on' : ''}" data-k="muted" data-inv="1" role="switch" aria-label="Sound"></button></div>
      <div class="nb-opt"><span>Volume</span><input class="nb-range" type="range" min="0" max="1" step="0.05" value="${s.volume}" data-r="volume" style="flex:1.4"></div>
      ${sw('music', 'Music')}${sw('ambient', 'Birds and crickets')}
      ${opts.inGame ? `<h3>Game</h3><div class="nb-row" style="flex-wrap:wrap;gap:8px">
        <button class="nb-btn primary" data-a="save">${icon('save')} Save</button><button class="nb-btn" data-a="load">Load</button>
        <button class="nb-btn" data-a="hood">${icon('map')} Neighborhood</button><button class="nb-btn ghost" data-a="title">Title screen</button></div>` : ''}
      <p class="nb-muted" style="font-size:12px;margin:16px 0 0">Keys: WASD or arrows pan · Q/E rotate · +/- zoom · Space pause · 1 2 3 speed · Tab next neighbor · V walls</p>`;
  };
  draw();
  const changed = () => opts.onChange?.({ ...s });
  m.card.addEventListener('click', (e) => {
    const k = e.target.closest('[data-k]'); if (k) { const key = k.dataset.k; s[key] = !s[key]; draw(); changed(); return; }
    const q = e.target.closest('[data-q]'); if (q) { s.quality = q.dataset.q; draw(); changed(); return; }
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'x') m.close();
    if (a === 'save') { m.close(); opts.onSave?.(); }
    if (a === 'load') { m.close(); opts.onLoad?.(); }
    if (a === 'hood') { m.close(); opts.onHood?.(); }
    if (a === 'title') { m.close(); opts.onTitle?.(); }
  });
  m.card.addEventListener('input', (e) => { const r = e.target.closest('[data-r]'); if (r) { s[r.dataset.r] = +r.value; changed(); } });
  return m;
}
