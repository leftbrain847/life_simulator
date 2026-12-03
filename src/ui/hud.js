// The live-mode HUD: clock, funds, speed, the selected neighbor's panel (needs, mood, skills, career, friends,
// goals), household portraits, the action queue, toasts and a log, mode switch, wall and level tools.
import { el, esc, setHtml } from './dom.js';
import { icon, actionIcon } from './icons.js';
import { portraitSvg, moodFace } from './portrait.js';
import { clockOf, money, needColor, NEEDS, NEED_LABEL, SKILL_LABEL, moodWord, relWord, relationsOf, skillOf, AGE_LABEL, pretty, queueItems, careerInfo } from './format.js';
import { MOODLETS } from '../content/moodlets.js';
import { LIVE } from '../app/config.js';

const TABS = [['needs', 'bolt', 'Needs'], ['mood', 'smile', 'Mood'], ['skills', 'spark', 'Skills'], ['career', 'briefcase', 'Career'], ['friends', 'people', 'Friends'], ['goals', 'target', 'Goals']];
const WALL_ICON = { up: 'wallsUp', cutaway: 'wallsCut', down: 'wallsDown' };
const WALL_NEXT = { up: 'cutaway', cutaway: 'down', down: 'up' };
const ASP_LABEL = { family: 'Big Happy Family', fortune: 'Money in the Bank', knowledge: 'Lifelong Learner', creativity: 'Creative Spirit', romance: 'Heartfelt Romantic', popularity: 'Life of the Party' };

/**
 * ctx: { world(), active() -> { household, lot }, selected(), select(id), speed(), setSpeed(i), mode(), setMode(m),
 *        walls(), setWalls(m), level(), setLevel(n), levels(), focusSelected(), cancel(id, index), openOptions(), click() }
 */
export function createHud(host, ctx) {
  const root = el('div', 'nb-hud');
  root.innerHTML = `
    <div class="nb-top">
      <div class="nb-clock nb-card"><div class="dial">${icon('clock')}</div><div><div class="t"></div><div class="d"></div></div></div>
      <div class="nb-funds nb-card">${icon('money')}<span></span></div>
      <span class="nb-grow"></span>
      <div class="nb-speed nb-card">${[0, 1, 2, 3].map((s) => `<button data-speed="${s}" aria-label="${s ? 'Speed ' + s : 'Pause'}" title="${s ? 'Speed ' + s + ' (' + s + ')' : 'Pause (space)'}">${icon(['pause', 'play1', 'play2', 'play3'][s])}</button>`).join('')}</div>
      <button class="nb-iconbtn log" data-a="log" aria-label="Notifications" title="Notifications">${icon('bell')}</button>
      <button class="nb-iconbtn" data-a="options" aria-label="Options" title="Options (Esc)">${icon('gear')}</button>
    </div>
    <div class="nb-paused-banner nb-hidden">Paused</div>
    <div class="nb-coach nb-card nb-hidden"><span class="cstep"></span><span class="ctext"></span><button data-a="coachx" aria-label="Hide tips">${icon('close')}</button></div>
    <div class="nb-toasts"></div>
    <div class="nb-queue"></div>
    <div class="nb-tools">
      <button class="nb-iconbtn" data-a="walls" aria-label="Walls" title="Walls: up, cutaway, down (V)"></button>
      <button class="nb-iconbtn" data-a="lvup" aria-label="Level up" title="Level up (Page Up)">${icon('levelUp')}</button>
      <div class="lv"></div>
      <button class="nb-iconbtn" data-a="lvdown" aria-label="Level down" title="Level down (Page Down)">${icon('levelDown')}</button>
      <button class="nb-iconbtn" data-a="focus" aria-label="Find neighbor" title="Find the selected neighbor (F)">${icon('focus')}</button>
    </div>
    <div class="nb-modes nb-card">
      <button data-mode="live" title="Live mode (F1)">${icon('live')}<span>Live</span></button>
      <button data-mode="buy" title="Buy mode (F2)">${icon('buy')}<span>Buy</span></button>
      <button data-mode="build" title="Build mode (F3)">${icon('build')}<span>Build</span></button>
    </div>
    <div class="nb-modehost"></div>
    <div class="nb-sheet nb-card collapsed">
      <div class="nb-sheet-head" data-a="sheet"><div class="grip"></div><div class="bigp"></div><div class="who"><b></b><small></small></div><div class="mf"></div></div>
      <div class="nb-minis" data-a="sheet" style="padding:0 14px 10px;justify-content:space-between"></div>
      <div class="nb-family"></div>
      <div class="nb-tabs">${TABS.map(([id, ic, label]) => `<button data-tab="${id}" title="${label}">${icon(ic)}<span>${label}</span></button>`).join('')}</div>
      <div class="nb-body"></div>
    </div>`;
  host.appendChild(root);
  const $ = (s) => root.querySelector(s);
  const sheet = $('.nb-sheet'), body = $('.nb-body'), queueEl = $('.nb-queue'), toasts = $('.nb-toasts');
  let insetAt = 0, insetCache = { left: 0, bottom: 0 };
  function measureInsets() {
    const r = sheet.getBoundingClientRect(); if (!r.width || getComputedStyle(sheet).display === 'none') return { left: 0, bottom: 0 };
    if (r.width > innerWidth * 0.9) return { left: 0, bottom: Math.min(r.height, innerHeight * 0.5) }; // phone bottom sheet
    // a side panel docked on the left (landscape phones, or tall on desktop): frame the lot in the space beside it
    return { left: r.left < 40 && r.right < innerWidth * 0.5 && r.height > innerHeight * LIVE.ui.sidePanelInset ? r.right : 0, bottom: 0 };
  }
  let tab = 'needs', lastFunds = null, lastSel = null, needsBuilt = null, queueSig = '', famSig = '', logEl = null, acc = 1;

  // phone: the sheet's height positions the queue and toasts above it
  const ro = new ResizeObserver(() => root.style.setProperty('--sheet-h', `${sheet.getBoundingClientRect().height}px`)); ro.observe(sheet);
  const desktop = () => matchMedia('(min-width: 701px) and (min-height: 501px)').matches;
  const syncSheet = () => { if (desktop()) sheet.classList.remove('collapsed'); root.classList.toggle('sheet-open', !sheet.classList.contains('collapsed')); };
  syncSheet(); addEventListener('resize', syncSheet);

  // mini need rings (phone, collapsed sheet)
  $('.nb-minis').innerHTML = NEEDS.map((k) => `<div class="nb-mini" data-need="${k}" title="${NEED_LABEL[k]}"><svg class="ring" viewBox="0 0 30 30"><circle cx="15" cy="15" r="12.5" fill="#fff" stroke="rgba(42,47,69,.08)" stroke-width="4"/><circle class="arc" cx="15" cy="15" r="12.5" fill="none" stroke-width="4" stroke-linecap="round" stroke-dasharray="78.5" stroke-dashoffset="78.5"/></svg>${icon(k)}</div>`).join('');

  root.addEventListener('click', (e) => {
    const sp = e.target.closest('[data-speed]'); if (sp) { ctx.click?.(); ctx.setSpeed(+sp.dataset.speed); return; }
    const md = e.target.closest('[data-mode]'); if (md) { ctx.click?.(); ctx.setMode(md.dataset.mode); return; }
    const tb = e.target.closest('[data-tab]'); if (tb) { ctx.click?.(); ctx.coach?.('needs'); tab = tb.dataset.tab; needsBuilt = null; if (sheet.classList.contains('collapsed')) { sheet.classList.remove('collapsed'); syncSheet(); } refresh(true); return; }
    const fm = e.target.closest('[data-member]'); if (fm) { ctx.click?.(); if (ctx.selected() === fm.dataset.member) ctx.focusSelected(); else ctx.select(fm.dataset.member); refresh(true); return; }
    const q = e.target.closest('[data-q]'); if (q) { ctx.click?.(); ctx.cancel(ctx.selected(), +q.dataset.q); refresh(true); return; }
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'options') { ctx.click?.(); ctx.openOptions(); }
    if (a === 'walls') { ctx.click?.(); ctx.setWalls(WALL_NEXT[ctx.walls()]); refresh(true); }
    if (a === 'lvup') { ctx.click?.(); ctx.setLevel(Math.min(ctx.levels() - 1, ctx.level() + 1)); refresh(true); }
    if (a === 'lvdown') { ctx.click?.(); ctx.setLevel(Math.max(0, ctx.level() - 1)); refresh(true); }
    if (a === 'focus') { ctx.click?.(); ctx.focusSelected(); }
    if (a === 'coachx') { ctx.click?.(); ctx.coach?.('dismissed'); }
    if (a === 'log') { ctx.click?.(); toggleLog(); }
    if (a === 'sheet' && !desktop() && performance.now() - swipedAt > 400) { ctx.click?.(); sheet.classList.toggle('collapsed'); syncSheet(); refresh(true); if (!sheet.classList.contains('collapsed')) ctx.coach?.('needs'); }
  });
  // swipe the sheet head up/down on phones
  let swipe = null, swipedAt = 0;
  $('.nb-sheet-head').addEventListener('pointerdown', (e) => { swipe = e.clientY; });
  $('.nb-sheet-head').addEventListener('pointerup', (e) => { if (swipe == null || desktop()) return; const d = e.clientY - swipe; swipe = null; if (Math.abs(d) > 30) { swipedAt = performance.now(); sheet.classList.toggle('collapsed', d > 0); syncSheet(); refresh(true); } });

  // ---------------------------------------------------------------- pieces
  const neighbor = () => { const w = ctx.world(); return w?.neighbors[ctx.selected()] || null; };
  function drawTop(w) {
    const c = clockOf(w.t);
    setHtml($('.nb-clock .t'), `${c.time}<small>${c.ampm}</small>`);
    setHtml($('.nb-clock .d'), `${c.short} · Day ${c.day}`);
    const dial = $('.nb-clock .dial'); const h = c.h24 + c.min / 60;
    dial.classList.toggle('night', h < 5.5 || h >= 21); dial.classList.toggle('dusk', (h >= 5.5 && h < 7) || (h >= 18.5 && h < 21));
    const hh = w.households[ctx.active()?.household];
    const f = hh ? hh.funds : 0;
    setHtml($('.nb-funds span'), money(f));
    if (lastFunds != null && f !== lastFunds) { const fe = $('.nb-funds'); fe.classList.remove('flash-up', 'flash-down'); void fe.offsetWidth; fe.classList.add(f > lastFunds ? 'flash-up' : 'flash-down'); }
    lastFunds = f;
    const sp = ctx.speed();
    root.querySelectorAll('[data-speed]').forEach((b) => b.classList.toggle('on', +b.dataset.speed === sp));
    $('.nb-paused-banner').classList.toggle('nb-hidden', sp !== 0);
    const m = ctx.mode();
    root.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === m));
    root.classList.toggle('mode-build', m === 'build'); root.classList.toggle('mode-buy', m === 'buy');
    setHtml($('[data-a=walls]'), icon(WALL_ICON[ctx.walls()] || 'wallsCut'));
    const lv = ctx.levels(); setHtml($('.nb-tools .lv'), `${ctx.level() + 1}/${lv}`);
    for (const s of ['[data-a=lvup]', '[data-a=lvdown]', '.nb-tools .lv']) $(s).classList.toggle('nb-hidden', lv < 2);
  }

  function drawFamily(w) {
    const hh = w.households[ctx.active()?.household]; if (!hh) return;
    const sel = ctx.selected();
    const sig = hh.members.map((id) => `${id}:${w.neighbors[id]?.away ? 1 : 0}:${Math.round((w.neighbors[id]?.mood || 0) / 20)}:${w.neighbors[id]?.age}`).join(',') + '|' + sel;
    if (sig === famSig) return; famSig = sig;
    $('.nb-family').innerHTML = hh.members.map((id) => {
      const n = w.neighbors[id]; if (!n) return '';
      return `<button data-member="${id}" class="${id === sel ? 'on' : ''} ${n.away ? 'away' : ''}" title="${esc(n.first)}${n.away ? ' (away)' : ''}">${portraitSvg(n, 44)}${n.away ? `<span class="awaytag">${n.away.kind === 'school' ? 'school' : 'work'}</span>` : `<span class="dot" style="background:${needColor((n.mood + 100) / 2)}"></span>`}</button>`;
    }).join('');
  }

  function drawHead(n) {
    if (n.id !== lastSel) { setHtml($('.bigp'), portraitSvg(n, 52)); lastSel = n.id; needsBuilt = null; queueSig = ''; }
    setHtml($('.who b'), esc(`${n.first} ${n.last || ''}`));
    setHtml($('.who small'), `${AGE_LABEL[n.age] || ''} · ${moodWord(n.mood)}${n.away ? ` · at ${n.away.kind === 'school' ? 'school' : 'work'}` : ''}`);
    setHtml($('.mf'), moodFace(n.mood, 40));
    for (const k of NEEDS) {
      const v = n.needs?.[k] ?? 0, m = root.querySelector(`.nb-mini[data-need=${k}] .arc`);
      m.setAttribute('stroke-dashoffset', String(78.5 * (1 - v / 100))); m.setAttribute('stroke', needColor(v));
    }
  }

  function drawNeeds(n) {
    if (needsBuilt !== n.id) {
      body.innerHTML = `<div class="nb-needs">${NEEDS.map((k) => `<div class="nb-need" data-need="${k}"><div class="ni">${icon(k)}</div><div class="nl"><span>${NEED_LABEL[k]}</span><div class="nbar"><i></i></div></div></div>`).join('')}</div>`;
      body._html = null; needsBuilt = n.id;
    }
    for (const k of NEEDS) {
      const v = n.needs?.[k] ?? 0, row = body.querySelector(`.nb-need[data-need=${k}]`); if (!row) continue;
      const bar = row.querySelector('i'); bar.style.width = `${Math.max(3, v)}%`; bar.style.background = needColor(v);
      row.classList.toggle('low', v < 20);
    }
  }

  function moodHtml(n, w) {
    const ms = [...(n.moodlets || [])].map((m) => ({ ...m, label: m.label || MOODLETS[m.id]?.label, text: m.text || MOODLETS[m.id]?.text })).sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
    const left = (m) => { const mins = (m.until ?? Infinity) - w.t; if (!Number.isFinite(mins)) return ''; return mins >= 60 ? `${Math.round(mins / 60)} h left` : `${Math.max(1, Math.round(mins))} min left`; };
    return `<div class="nb-moodrow">${moodFace(n.mood, 44)}<div class="nb-grow"><div class="mw">${moodWord(n.mood)}</div><div class="nb-moodmeter"><i style="left:${(n.mood + 100) / 2}%"></i></div></div></div>
      <div class="nb-moodlets">${ms.length ? ms.map((m) => `<div class="nb-moodlet ${m.amount >= 0 ? 'pos' : 'neg'}" title="${esc(m.text || '')}"><div><div>${esc(m.label || pretty(m.id))}</div><small>${left(m)}</small></div><b>${m.amount > 0 ? '+' : ''}${Math.round(m.amount)}</b></div>`).join('') : '<div class="nb-empty">No strong feelings right now.</div>'}</div>
      <div class="nb-traits">${(n.traits || []).map((t) => `<span class="nb-trait">${esc(pretty(t))}</span>`).join('')}</div>`;
  }
  function skillsHtml(n) {
    const sk = Object.entries(n.skills || {});
    if (!sk.length) return '<div class="nb-empty">No skills yet.</div>';
    return sk.map(([k, v]) => { const s = skillOf(v); return `<div class="nb-skill"><span>${esc(ctx.sim?.skillLabel?.(k) || SKILL_LABEL[k] || pretty(k))}</span><div class="nb-pips">${Array.from({ length: 10 }, (_, i) => `<i class="${i < s.level ? 'on' : i === s.level && s.progress > 0 ? 'part' : ''}" style="--p:${Math.round(s.progress * 100)}%"></i>`).join('')}</div><b>${s.level}</b></div>`; }).join('');
  }
  function careerHtml(n, w) {
    const c = careerInfo(typeof ctx.sim?.careerOf === 'function' ? ctx.sim.careerOf(w, n.id) : n.career);
    if (!c) return `<div class="nb-empty">${n.age === 'child' || n.age === 'teen' ? 'Goes to school on weekdays.' : 'No job yet. Look for one on a computer or in the paper.'}</div>`;
    const hours = c.from != null && c.to != null ? `${fmtHour(c.from)} – ${fmtHour(c.to)}` : '';
    const perf = c.performance;
    return `<div class="nb-career"><div class="job"><div class="ji">${icon('briefcase')}</div><div><b>${esc(c.title)}</b><small>${esc(c.track)} · Level ${c.level}</small></div></div>
      ${hours ? `<div class="nb-kv"><span>Hours</span>${hours}</div>` : ''}${c.days ? `<div class="nb-kv"><span>Days</span>${c.days}</div>` : ''}
      ${c.pay != null ? `<div class="nb-kv"><span>Pay</span>${money(c.pay)} a shift</div>` : ''}
      <div class="nb-kv"><span>Performance</span>${perf > 50 ? 'Excellent' : perf > 15 ? 'Good' : perf > -15 ? 'Steady' : 'Slipping'}</div>
      <div class="nb-perf"><i style="left:${(perf + 100) / 2}%"></i></div>
      ${c.next ? `<div class="nb-kv"><span>Next</span>${esc(c.next.title)}${c.next.ready ? ' · ready' : ''}</div>${(c.next.needs || []).map((r) => `<div class="nb-kv"><span>${r.done ? icon('check') : '·'}</span>${esc(r.text)}</div>`).join('')}` : ''}
      ${n.away ? `<div class="nb-kv"><span>Back at</span>${clockOf(n.away.until).time} ${clockOf(n.away.until).ampm}</div>` : ''}</div>`;
  }
  function friendsHtml(n, w) {
    const rs = relationsOf(w.rels, n.id).filter((r) => w.neighbors[r.other]);
    if (!rs.length) return '<div class="nb-empty">No one knows them yet. Go say hello!</div>';
    const bar = (v, cls) => `<div class="nb-relbar ${cls} ${v < 0 ? 'neg' : ''}"><i style="left:${v < 0 ? 50 + v / 2 : 50}%;width:${Math.abs(v) / 2}%"></i></div>`;
    return `<div class="nb-rels">${rs.map((r) => { const o = w.neighbors[r.other]; return `<div class="nb-rel">${portraitSvg(o, 38)}<div class="rn"><b>${esc(o.first)} ${esc(o.last || '')}</b><small>${relWord(r)}</small></div><div class="rb">${bar(r.friendship, 'f')}${r.romance ? `<div class="nb-relbar r"><i style="left:0;width:${Math.max(0, r.romance)}%"></i></div>` : ''}</div></div>`; }).join('')}</div>`;
  }
  function goalsHtml(n, w) {
    const asp = typeof ctx.sim?.aspirationOf === 'function' ? ctx.sim.aspirationOf(w, n.id) : null;
    const wants = asp?.wants || n.wants || [];
    const pts = asp?.points ?? n.rewardPoints ?? n.points ?? w.households[n.household]?.rewardPoints;
    const aspName = asp?.label || ASP_LABEL[n.aspiration] || pretty(n.aspiration || 'none');
    const wish = asp?.wish ? asp.wish.text : n.lifetimeWish ? (n.lifetimeWish.label || pretty(n.lifetimeWish.id || n.lifetimeWish)) : '';
    return `${pts != null ? `<div class="nb-row" style="margin-bottom:10px"><span class="nb-grow" style="font-weight:800">Wants</span><span class="nb-points">${icon('star')} ${Math.round(pts)} points</span></div>` : ''}
      <div class="nb-wants">${wants.length ? wants.map((x) => `<div class="nb-want">${esc(x.text || x.label || pretty(x.id))}<b>${icon('star')} ${x.points ?? ''}</b></div>`).join('') : '<div class="nb-empty">No wants right now.</div>'}</div>
      <div class="nb-asp"><div class="ai">${icon('target')}</div><div><b>${esc(aspName)}</b><small>${wish ? 'Lifetime wish: ' + esc(wish) + (asp?.wish?.done ? ' (done!)' : '') : esc(asp?.desc || 'Aspiration')}</small></div></div>
      ${asp?.milestones?.length ? `<div class="nb-wants">${asp.milestones.map((m) => `<div class="nb-want ${m.done ? 'done' : ''}">${m.done ? icon('check') + ' ' : ''}${esc(m.text)}<b>${icon('star')} ${m.points}</b></div>`).join('')}</div>` : ''}`;
  }
  const fmtHour = (h) => { const c = clockOf(h * 60); return `${c.time} ${c.ampm}`; };

  function drawQueue(n) {
    if (!n || n.away) {
      const sig = n ? `away:${n.away.until}` : 'none';
      if (sig !== queueSig) { queueSig = sig; queueEl.innerHTML = n ? `<div class="nb-card" style="padding:10px 14px;font-weight:800;display:flex;gap:8px;align-items:center">${icon('briefcase')} At ${n.away.kind === 'school' ? 'school' : 'work'} until ${clockOf(n.away.until).time} ${clockOf(n.away.until).ampm}</div>` : ''; }
      return;
    }
    const items = queueItems(ctx.world(), n, ctx.sim);
    const sig = items.map((a) => `${a.id}:${a.label}:${a.current ? 1 : 0}:${a.auto ? 1 : 0}`).join(',');
    if (sig !== queueSig) {
      queueSig = sig;
      queueEl.innerHTML = items.map((a, i) => `<button class="nb-qi ${a.current ? 'cur' : ''} ${a.auto ? 'auto' : ''}" data-q="${i}" ${a.cancellable ? '' : 'disabled'} title="${esc(a.label)}${a.cancellable ? ' (tap to cancel)' : ''}">${a.current ? `<span class="nb-qlabel">${esc(a.label)}</span>` : ''}${icon(actionIcon({ interaction: a.id, anim: a.anim }))}${a.current ? '<span class="bar"><i></i></span>' : ''}${a.cancellable ? `<span class="x">${icon('close')}</span>` : ''}</button>`).join('');
    }
    const bar = queueEl.querySelector('.bar i'); if (bar && items[0]?.current) bar.style.width = `${Math.round(items[0].progress * 100)}%`;
  }

  function refresh(force = false) {
    const w = ctx.world(); if (!w) return;
    drawTop(w); drawFamily(w);
    const n = neighbor();
    if (!n) { setHtml(body, '<div class="nb-empty">Tap a member of your household.</div>'); drawQueue(null); return; }
    drawHead(n); drawQueue(n);
    root.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    if (sheet.classList.contains('collapsed') && !force) return;
    if (tab === 'needs') drawNeeds(n);
    else { needsBuilt = null; setHtml(body, tab === 'mood' ? moodHtml(n, w) : tab === 'skills' ? skillsHtml(n) : tab === 'career' ? careerHtml(n, w) : tab === 'friends' ? friendsHtml(n, w) : goalsHtml(n, w)); }
  }

  // ---------------------------------------------------------------- toasts and log
  const log = [];
  /** A toast (quiet: the log only). Returns { update(text) } for a toast that is still showing, else null. */
  function toast({ text, kind = 'info', who = null, quiet = false }) {
    const w = ctx.world(); const n = who && w?.neighbors[who];
    log.unshift({ t: w?.t ?? 0, text, kind }); if (log.length > LIVE.ui.logMax) log.pop();
    if (logEl) drawLog();
    if (quiet) return null;
    const ic = { money: 'money', career: 'briefcase', need: 'bolt', bills: 'money', want: 'star', skill: 'spark', social: 'chat', romance: 'heart', save: 'save' }[kind] || 'bell';
    const t = el('div', `nb-toast nb-card k-${kind}`, `${n ? portraitSvg(n, 32) : `<span class="ticon">${icon(ic)}</span>`}<span>${esc(text)}</span>`);
    toasts.prepend(t);
    while (toasts.children.length > 3) toasts.lastChild.remove();
    t.addEventListener('click', () => t.remove());
    let timer = 0;
    const later = () => { clearTimeout(timer); timer = setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, LIVE.ui.toastSeconds * 1000); };
    later();
    return { update(next) { if (!t.isConnected) return false; setHtml(t.querySelector('span:last-child'), esc(next)); log[0] && (log[0].text = next); later(); return true; } };
  }
  function drawLog() {
    logEl.innerHTML = `<div class="nb-row"><h3 class="nb-grow">Notifications</h3><button class="nb-iconbtn" data-a="log" style="box-shadow:none;width:36px;height:36px">${icon('close')}</button></div>
      ${log.length ? log.map((e) => { const c = clockOf(e.t); return `<div class="e"><small>Day ${c.day} ${c.time}${c.ampm.toLowerCase()}</small><span>${esc(e.text)}</span></div>`; }).join('') : '<div class="nb-empty">Nothing yet.</div>'}`;
  }
  function toggleLog() { if (logEl) { logEl.remove(); logEl = null; return; } logEl = el('div', 'nb-log nb-card'); root.appendChild(logEl); drawLog(); }

  return {
    root, modeHost: $('.nb-modehost'), toast,
    /** Call every frame; panels redraw a few times a second. */
    update(dt) { acc += dt; drawTop(ctx.world()); if (acc >= 0.15) { acc = 0; refresh(); } },
    refresh: () => refresh(true),
    /** Canvas pixels covered by the docked sheet: { left, bottom } for view.setInsets. */
    insets() {
      const now = performance.now(); if (now - insetAt < 250) return insetCache; insetAt = now;
      insetCache = measureInsets(); return insetCache;
    },
    openSheet(open = true) { sheet.classList.toggle('collapsed', !open); syncSheet(); refresh(true); },
    /** The coach bar: state from app/coach.js coachState(). */
    setCoach(st) {
      const c = $('.nb-coach'); c.classList.toggle('nb-hidden', !st.next);
      if (st.next) { setHtml(c.querySelector('.cstep'), `${st.index}/${st.total}`); setHtml(c.querySelector('.ctext'), esc(st.next.text)); }
    },
    setTab(t) { tab = t; needsBuilt = null; refresh(true); },
    dispose() { ro.disconnect(); removeEventListener('resize', syncSheet); root.remove(); },
  };
}
