// The loading card: the game's logo, what is happening and a progress bar. index.html shows the same card (static)
// while the first script downloads; main.js removes that one and uses this for the 3D side, the creator and moving in.
import { el, esc } from './dom.js';
import { logoSvg } from './title.js';

/** Overall progress 0..1 from weighted steps: [{ done, total, weight }] (a step with total 0 counts as done). */
export function progressOf(steps) {
  let w = 0, got = 0;
  for (const s of steps) { const k = s.weight ?? 1; w += k; got += k * (s.total ? Math.min(1, s.done / s.total) : 1); }
  return w ? got / w : 1;
}

/** Show the loading card over host. Returns { set(fraction 0..1, text?), close() }. */
export function showLoading(host, text = 'Loading…') {
  const root = el('div', 'nb-loading', `<div class="nb-loading-card">${logoSvg()}<p class="nb-loading-text" aria-live="polite">${esc(text)}</p>
    <div class="nb-loading-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></div></div>`);
  host.appendChild(root);
  const bar = root.querySelector('.nb-loading-bar'), fill = bar.querySelector('i'), label = root.querySelector('.nb-loading-text');
  return {
    set(f, t) { const p = Math.round(Math.max(0, Math.min(1, f)) * 100); fill.style.width = `${p}%`; bar.setAttribute('aria-valuenow', String(p)); if (t) label.textContent = t; },
    close() { root.classList.add('out'); setTimeout(() => root.remove(), 250); },
  };
}
