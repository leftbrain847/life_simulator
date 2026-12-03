// The title screen: our logo (SVG), an illustrated street at golden hour, New game / Continue / Load.
import { el, esc, modal } from './dom.js';
import { icon } from './icons.js';

export function logoSvg() {
  return `<svg viewBox="0 0 460 150" role="img" aria-label="Neighborhood">
    <defs>
      <linearGradient id="lgRoof" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff9a6b"/><stop offset="1" stop-color="#ff6a4d"/></linearGradient>
      <linearGradient id="lgWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffaf2"/><stop offset="1" stop-color="#f3e6d3"/></linearGradient>
      <linearGradient id="lgText" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#34405e"/><stop offset="1" stop-color="#232a40"/></linearGradient>
    </defs>
    <g transform="translate(14 18)">
      <path d="M8 52 52 14l44 38" fill="none" stroke="url(#lgRoof)" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="20" y="50" width="64" height="58" rx="10" fill="url(#lgWall)" stroke="#2a2f45" stroke-width="5"/>
      <path d="M52 92c-9-6-15-11-15-17a7 7 0 0 1 15-3 7 7 0 0 1 15 3c0 6-6 11-15 17z" fill="#ef6f91"/>
      <circle cx="98" cy="96" r="14" fill="#2fbf9b"/><circle cx="106" cy="86" r="10" fill="#48d1ad"/><rect x="96" y="104" width="4" height="10" rx="2" fill="#7a5a3f"/>
    </g>
    <text x="138" y="92" font-family="ui-rounded, 'SF Pro Rounded', system-ui, sans-serif" font-weight="900" font-size="54" letter-spacing="-1" fill="url(#lgText)">neighbor</text>
    <text x="138" y="134" font-family="ui-rounded, 'SF Pro Rounded', system-ui, sans-serif" font-weight="900" font-size="40" letter-spacing="4" fill="#ff7a59">HOOD</text>
    <circle cx="276" cy="121" r="5" fill="#ffc94d"/><circle cx="292" cy="121" r="5" fill="#2fbf9b"/><circle cx="308" cy="121" r="5" fill="#5aa9e6"/>
  </svg>`;
}

function sceneSvg() {
  const houses = [[40, '#fffaf2', '#ff7a59'], [190, '#d9ecf7', '#5a6f8f'], [330, '#ffe9c9', '#8f6bd6'], [480, '#e3f2dc', '#ef6f91'], [620, '#fff1e6', '#3d5a80'], [770, '#f0e6ff', '#ff9a6b']];
  return `<svg viewBox="0 0 900 300" preserveAspectRatio="xMidYMax slice">
    <path d="M0 150 C150 100 300 130 450 110 S750 90 900 120 V300 H0z" fill="#b9dd9b"/>
    <path d="M0 190 C200 160 400 180 600 165 S800 170 900 175 V300 H0z" fill="#9fd07f"/>
    ${houses.map(([x, wall, roof], i) => `<g transform="translate(${x} ${150 - (i % 2) * 8})"><path d="M-6 52 50 10l56 42z" fill="${roof}"/><rect x="4" y="48" width="92" height="64" rx="6" fill="${wall}"/><rect x="18" y="62" width="20" height="18" rx="3" fill="#ffe8a3"/><rect x="62" y="62" width="20" height="18" rx="3" fill="#ffe8a3"/><rect x="40" y="80" width="20" height="32" rx="3" fill="${roof}" opacity=".8"/><circle cx="${i % 2 ? 118 : -18}" cy="92" r="18" fill="#6fb24f"/><circle cx="${i % 2 ? 126 : -26}" cy="80" r="12" fill="#86c463"/></g>`).join('')}
    <rect x="0" y="262" width="900" height="16" fill="#e8e1d4"/><rect x="0" y="278" width="900" height="22" fill="#6b6f78"/>
    ${Array.from({ length: 12 }, (_, i) => `<rect x="${i * 80 + 10}" y="287" width="40" height="4" rx="2" fill="#f3e6b8"/>`).join('')}
  </svg>`;
}

/** Show the title. actions: { onNew, onContinue, onLoad(slot) }, saves: createSaves(). Returns { root, close }. */
export function showTitle(host, { saves, onNew, onContinue, onLoad, build = '' }) {
  const root = el('div', 'nb-title');
  const latest = saves.latest();
  root.innerHTML = `<div class="nb-title-sun"></div>
    <div class="nb-cloud" style="top:12%;width:120px;animation-duration:70s;animation-delay:-20s"></div>
    <div class="nb-cloud" style="top:22%;width:80px;animation-duration:95s;animation-delay:-60s"></div>
    <div class="nb-cloud" style="top:8%;width:150px;animation-duration:120s;animation-delay:-5s"></div>
    <div class="nb-title-scene">${sceneSvg()}</div>
    <div class="nb-title-box"><div class="nb-logo">${logoSvg()}<div class="nb-tagline">Make a home. Make friends. Make a life.</div></div>
      <div class="nb-title-menu">
        ${latest ? `<button class="nb-btn primary big" data-a="continue">${icon('play1')} Continue</button>` : ''}
        <button class="nb-btn ${latest ? '' : 'primary'} big" data-a="new">${icon('plus')} New game</button>
        <button class="nb-btn big" data-a="load" ${latest ? '' : 'disabled'}>${icon('save')} Load</button>
      </div></div>
    <div class="nb-build-stamp">${esc(build)}</div>`;
  root.addEventListener('click', (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'new') onNew();
    if (a === 'continue' && latest) onContinue(latest.slot);
    if (a === 'load') pickSlot(host, saves, onLoad);
  });
  host.appendChild(root);
  return { root, close: () => root.remove() };
}

/** A slot picker. mode 'load' lists filled slots; 'save' lists every slot except autosave. */
export function pickSlot(host, saves, onPick, mode = 'load') {
  const list = saves.slots.filter((s) => mode === 'load' || s !== 'auto').map((slot) => ({ slot, meta: saves.read(slot)?.meta || null }));
  const when = (ms) => { if (!ms) return ''; const d = new Date(ms); return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); };
  const m = modal(host, `<h2>${mode === 'load' ? 'Load a game' : 'Save the game'}</h2><p class="nb-muted">${mode === 'load' ? 'Pick a saved neighborhood.' : 'Pick a slot to save into.'}</p>
    <div class="nb-sheetlist">${list.map(({ slot, meta }) => `<button class="nb-slot ${meta ? '' : 'empty'}" data-slot="${slot}" ${mode === 'load' && !meta ? 'disabled' : ''}>${icon(slot === 'auto' ? 'clock' : 'save')}
      <span><b>${slot === 'auto' ? 'Autosave' : 'Slot ' + slot.replace('slot', '')}${meta ? ' · ' + esc(meta.name) : ''}</b><small>${meta ? `Day ${Math.floor((meta.t || 0) / 1440) + 1} · saved ${when(meta.savedAt)}` : 'Empty'}</small></span></button>`).join('')}</div>
    <div class="nb-row" style="margin-top:14px"><span class="nb-grow"></span><button class="nb-btn ghost" data-a="x">Cancel</button></div>`);
  m.card.addEventListener('click', (e) => {
    const s = e.target.closest('[data-slot]'); if (s && !s.disabled) { m.close(); onPick(s.dataset.slot); }
    if (e.target.closest('[data-a=x]')) m.close();
  });
  return m;
}
