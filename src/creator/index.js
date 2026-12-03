// Create-a-Neighbor: make or edit a household of up to eight Neighbors. A big turning 3D stage (stage.js) and a panel of
// tabs (Body, Face, Hair, Clothes, Personality) per member, randomise with a wildness, undo/redo, and "genetics" (a child
// from two members' looks). Phone: the stage on top and a bottom sheet; desktop: the stage left, the panel right.
//
//   const close = openCreator(host, { household?, onDone(household), onCancel(), base: 'assets/', seed })
//
// household = { name, funds?, members: [{ first, last, age, gender, traits, aspiration, look, relations }] } (model.js).
// Player text (names) goes into the page as text, never as HTML.
import './creator.css';
import { CREATOR } from './config.js';
import { loadContent } from './content.js';
import {
  makeRng, newMember, draftOf, addMember, removeMember, updateMember, setRelation, relationOf, problems, toHousehold, toggleTrait,
  randomTraits, randomFirst, randomLast, childOf, createHistory, labelOf, frameFor,
} from './model.js';
import { randomLook, presetsFor, presetOf, presetOutfit, OUTFITS, OUTFIT_KINDS, OUTFIT_LABELS, HAIR, SHOES, PATTERNS, normalizeLook } from '../render/people/spec.js';
import { PEOPLE_CONFIG } from '../render/people/config.js';
import { createStage, STAGE } from './stage.js';

const PC = PEOPLE_CONFIG;
/** What randomise changes on each tab (randomLook parts). */
const TAB_PARTS = { body: ['body', 'skin'], face: ['face'], hair: ['hair'], clothes: ['outfits'] };
/** The pose the stage strikes on each tab. */
const TAB_POSE = { body: 'idle', face: 'idle', hair: 'idle', clothes: 'idle', personality: 'wave' };

// ---- tiny DOM helpers: text is always set as text
function el(tag, a = {}, kids = []) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(a)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value') e.value = v; else if (k === 'checked') e.checked = !!v; else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of [].concat(kids)) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
}
const swatchBg = (e, hex) => { e.style.setProperty('--sw', hex); return e; };

export function openCreator(host, opts = {}) {
  const content = loadContent();
  const rng = makeRng(opts.seed ?? 20261203);
  const hist = createHistory(draftOf(content, rng, opts.household || null));
  let sel = hist.now.members[0]?.uid ?? null, tab = 'body', occasion = 'everyday', wild = CREATOR.wildness.default, live = null, sheet = null;

  // ---- skeleton
  const root = el('div', { class: 'cn', role: 'dialog', 'aria-label': 'Create a Neighbor' });
  const name = el('input', { class: 'cn-hname', 'aria-label': 'Household name', maxlength: 40, oninput: (e) => { live = { ...D(), name: e.target.value }; }, onchange: (e) => commit({ ...D(), name: e.target.value }) });
  const funds = el('span', { class: 'cn-funds' }), kicker = el('span', { class: 'cn-kicker', text: 'Household' });
  const undoB = el('button', { class: 'cn-icon', title: 'Undo', 'aria-label': 'Undo', text: '↶', onclick: () => { hist.undo(); fix(); render(); } });
  const redoB = el('button', { class: 'cn-icon', title: 'Redo', 'aria-label': 'Redo', text: '↷', onclick: () => { hist.redo(); fix(); render(); } });
  const doneB = el('button', { class: 'cn-done', text: 'Move in', onclick: done });
  const cancelB = el('button', { class: 'cn-icon cn-close', title: 'Cancel', 'aria-label': 'Cancel', text: '✕', onclick: cancel });
  const top = el('header', { class: 'cn-top' }, [cancelB, el('div', { class: 'cn-title' }, [kicker, name]), funds, el('div', { class: 'cn-grow' }), undoB, redoB, doneB]);
  const strip = el('div', { class: 'cn-members', role: 'list' });
  const stageBox = el('section', { class: 'cn-stage' });
  const stageName = el('div', { class: 'cn-stage-name' });
  const loading = el('div', { class: 'cn-loading', text: 'Dressing…' });
  stageBox.append(stageName, loading);
  const tabs = el('nav', { class: 'cn-tabs', role: 'tablist' });
  const body = el('div', { class: 'cn-body' });
  const foot = el('div', { class: 'cn-foot' });
  const panel = el('section', { class: 'cn-panel' }, [el('div', { class: 'cn-grip' }), tabs, body, foot]);
  const toast = el('div', { class: 'cn-toast', role: 'status' });
  root.append(top, strip, el('main', { class: 'cn-main' }, [stageBox, panel]), toast);
  host.append(root);
  const stage = createStage(stageBox, { base: opts.base });
  const layout = () => root.setAttribute('data-layout', root.clientWidth < CREATOR.phoneBelow ? 'phone' : 'desk');
  const ro = new ResizeObserver(layout); ro.observe(root); layout();
  const busy = setInterval(() => loading.classList.toggle('on', stage.busy), 150);

  // ---- state
  function D() { return live || hist.now; }
  function M() { return D().members.find((m) => m.uid === sel) || D().members[0]; }
  function commit(d) { live = null; hist.push(d); fix(); render(); }
  function fix() { if (!hist.now.members.some((m) => m.uid === sel)) sel = hist.now.members[0]?.uid ?? null; }
  function patchMember(p, isLive = false) {
    const d = updateMember(D(), M().uid, p);
    if (isLive) { live = d; show(); } else commit(d);
  }
  function setLook(fn, isLive = false) { const l = JSON.parse(JSON.stringify(M().look)); fn(l); patchMember({ look: normalizeLook(l) }, isLive); }
  function show() { const m = M(); if (!m) return; stage.show(m.look, { age: m.age, outfit: tab === 'clothes' ? occasion : 'everyday' }); stageName.replaceChildren(el('strong', { text: `${m.first} ${m.last}`.trim() || 'Unnamed' }), el('span', { text: ` · ${cap(m.age)}` })); }
  function say(text, ms = 2600) { toast.textContent = text; toast.classList.add('on'); clearTimeout(say.t); say.t = setTimeout(() => toast.classList.remove('on'), ms); }

  // ---- members strip: chips, add, child of
  function renderStrip() {
    const d = D(), kids = [];
    for (const m of d.members) {
      const chip = el('button', { class: `cn-chip${m.uid === sel ? ' on' : ''}`, role: 'listitem', 'aria-pressed': m.uid === sel ? 'true' : 'false', onclick: () => { sel = m.uid; live = null; render(); } }, [
        avatar(m), el('span', { class: 'cn-chip-t' }, [el('b', { text: m.first || '…' }), el('small', { text: cap(m.age) })]),
      ]);
      kids.push(chip);
    }
    const full = d.members.length >= CREATOR.maxMembers;
    kids.push(el('button', { class: 'cn-add', disabled: full, title: full ? `At most ${CREATOR.maxMembers}` : 'Add a member', onclick: () => openSheet('add') }, [el('span', { text: '+' }), el('small', { text: 'Add' })]));
    const grown = d.members.filter((m) => CREATOR.grownUps.includes(m.age));
    kids.push(el('button', { class: 'cn-add cn-gene', disabled: full || grown.length < 1, title: 'A child from two members’ looks', onclick: () => openSheet('child') }, [el('span', { text: '🧬' }), el('small', { text: 'Child of…' })]));
    strip.replaceChildren(...kids);
  }
  function avatar(m) {
    const a = el('span', { class: 'cn-av', 'aria-hidden': 'true' });
    a.style.setProperty('--skin', m.look.skin); a.style.setProperty('--hair', m.look.hairColor); a.style.setProperty('--top', m.look.outfits.everyday.top);
    a.append(el('i', { class: `cn-av-hair${m.look.hair === 'bald' ? ' bald' : ''}` }), el('i', { class: 'cn-av-face' }), el('i', { class: 'cn-av-body' }));
    a.dataset.age = m.age; return a;
  }

  // ---- small sheets over the panel (add a member, child of)
  function openSheet(kind) {
    closeSheet();
    const d = D(), box = el('div', { class: 'cn-sheet', role: 'dialog' });
    if (kind === 'add') {
      box.append(el('h3', { text: 'Add to the household' }), el('div', { class: 'cn-grid2' }, CREATOR.kinds.map((k) => el('button', { class: 'cn-card', onclick: () => {
        const m = newMember(content, rng, k.age, { last: M()?.last, wildness: wild });
        closeSheet(); sel = m.uid; commit(addMember(D(), m)); say(`${m.first} joined the household`);
      } }, [el('span', { class: 'cn-big', text: k.icon }), el('b', { text: k.label })]))));
    } else {
      const grown = d.members.filter((m) => CREATOR.grownUps.includes(m.age));
      const pair = partnersOf(d) || [grown[0], grown[1] || grown[0]];
      const pa = el('select', { 'aria-label': 'First parent' }, d.members.map((m) => el('option', { value: m.uid, text: `${m.first} ${m.last}` }))); pa.value = pair[0].uid;
      const pb = el('select', { 'aria-label': 'Second parent' }, d.members.map((m) => el('option', { value: m.uid, text: `${m.first} ${m.last}` }))); pb.value = pair[1].uid;
      const age = el('select', { 'aria-label': 'Age' }, ['child', 'teen', 'adult'].map((a) => el('option', { value: a, text: cap(a) })));
      box.append(el('h3', { text: 'A child of two members' }), el('p', { class: 'cn-hint', text: 'Shapes, skin, eyes and hair are mixed from both, with a little of their own.' }),
        el('label', { class: 'cn-field' }, ['Parent', pa]), el('label', { class: 'cn-field' }, ['Parent', pb]), el('label', { class: 'cn-field' }, ['Age', age]),
        el('button', { class: 'cn-primary', text: 'Make the child', onclick: () => {
          const A = D().members.find((m) => m.uid === pa.value), B = D().members.find((m) => m.uid === pb.value);
          const kid = childOf(content, rng, A, B, age.value);
          let nd = addMember(D(), kid);
          for (const p of new Set([A.uid, B.uid])) nd = setRelation(nd, p, kid.uid, 'parent').draft;
          closeSheet(); sel = kid.uid; commit(nd); say(`${kid.first} takes after ${A.first}${A !== B ? ` and ${B.first}` : ''}`);
        } }));
    }
    box.append(el('button', { class: 'cn-ghost', text: 'Close', onclick: closeSheet }));
    sheet = el('div', { class: 'cn-scrim', onclick: (e) => { if (e.target === sheet) closeSheet(); } }, [box]); root.append(sheet);
  }
  function closeSheet() { sheet?.remove(); sheet = null; }
  const partnersOf = (d) => { for (const m of d.members) for (const r of m.relations) if (r.kind === 'spouse' || r.kind === 'partner') return [m, d.members.find((x) => x.uid === r.to)]; return null; };

  // ---- panel pieces
  const section = (title, kids, open = true) => el('details', { class: 'cn-sec', open }, [el('summary', { text: title }), el('div', { class: 'cn-sec-b' }, kids)]);
  const seg = (items, value, on, label) => el('div', { class: 'cn-seg', role: 'radiogroup', 'aria-label': label }, items.map((it) => el('button', { class: value === it.id ? 'on' : '', role: 'radio', 'aria-checked': value === it.id ? 'true' : 'false', text: it.label, onclick: () => on(it.id) })));
  const chips = (items, value, on, label) => el('div', { class: 'cn-chips', role: 'radiogroup', 'aria-label': label }, items.map((it) => el('button', { class: `cn-pill${value === it.id ? ' on' : ''}`, role: 'radio', 'aria-checked': value === it.id ? 'true' : 'false', text: it.label, onclick: () => on(it.id) })));
  function swatches(colors, value, on, label) {
    const row = el('div', { class: 'cn-sw', role: 'radiogroup', 'aria-label': label });
    for (const c of colors) row.append(swatchBg(el('button', { class: `cn-swatch${value?.toLowerCase() === c.toLowerCase() ? ' on' : ''}`, role: 'radio', 'aria-label': c, 'aria-checked': value === c ? 'true' : 'false', onclick: () => on(c) }), c));
    const pick = el('input', { type: 'color', class: 'cn-pick', value: value || '#888888', 'aria-label': `${label}: any colour`, oninput: (e) => on(e.target.value, true), onchange: (e) => on(e.target.value) });
    row.append(el('label', { class: 'cn-swatch cn-any', title: 'Any colour' }, [pick])); return row;
  }
  function slider(id) {
    const r = PC.valueRange[id] || PC.valueRange._, v = M().look.values[id] ?? 0, step = (r[1] - r[0]) / 100;
    const out = el('output', { text: fmt(v) });
    const inp = el('input', { type: 'range', min: r[0], max: r[1], step, value: v, 'aria-label': labelOf(id),
      oninput: (e) => { out.textContent = fmt(+e.target.value); setLook((l) => { l.values[id] = +e.target.value; }, true); },
      onchange: (e) => setLook((l) => { l.values[id] = +e.target.value; }), ondblclick: () => setLook((l) => { delete l.values[id]; }) });
    return el('label', { class: 'cn-slider' }, [el('span', { text: labelOf(id) }), inp, out]);
  }
  const sliders = (groups, openFirst = false) => groups.map((g, i) => section(g.label, g.ids.map(slider), openFirst && i === 0));

  function nameRow(m) {
    const first = el('input', { class: 'cn-in', value: m.first, maxlength: 24, 'aria-label': 'First name', oninput: (e) => patchMember({ first: e.target.value }, true), onchange: (e) => patchMember({ first: e.target.value }) });
    const last = el('input', { class: 'cn-in', value: m.last, maxlength: 24, 'aria-label': 'Last name', oninput: (e) => patchMember({ last: e.target.value }, true), onchange: (e) => patchMember({ last: e.target.value }) });
    const dice = el('button', { class: 'cn-icon', title: 'Random name', 'aria-label': 'Random name', text: '🎲', onclick: () => patchMember({ first: randomFirst(content, m.gender, rng) }) });
    return el('div', { class: 'cn-names' }, [el('label', { class: 'cn-field' }, ['First', first]), el('label', { class: 'cn-field' }, ['Last', last]), dice]);
  }

  const TABS = {
    body(m) {
      return [
        nameRow(m),
        el('div', { class: 'cn-row' }, [el('span', { class: 'cn-lab', text: 'Age' }), seg(CREATOR.ages.map((a) => ({ id: a, label: cap(a) })), m.age, (a) => {
          const p = { age: a };
          if (!CREATOR.grownUps.includes(a)) { let d = D(); for (const o of d.members) if (['spouse', 'partner'].includes(relationOf(d, m.uid, o.uid))) d = setRelation(d, m.uid, o.uid, null).draft; return commit(updateMember(d, m.uid, p)); }
          patchMember(p);
        }, 'Age')]),
        el('div', { class: 'cn-row' }, [el('span', { class: 'cn-lab', text: 'Gender' }), seg(CREATOR.genders, m.gender, (g) => patchMember({ gender: g }), 'Gender')]),
        el('div', { class: 'cn-row' }, [el('span', { class: 'cn-lab', text: 'Frame' }), seg(CREATOR.frames, m.look.frame, (f) => setLook((l) => { l.frame = f; }), 'Body frame')]),
        el('div', { class: 'cn-row cn-col' }, [el('span', { class: 'cn-lab', text: 'Skin' }), swatches(PC.palettes.skin, m.look.skin, (c, lv) => setLook((l) => { l.skin = c; }, lv), 'Skin tone')]),
        ...sliders(CREATOR.body, true),
      ];
    },
    face(m) {
      return [
        el('div', { class: 'cn-row cn-col' }, [el('span', { class: 'cn-lab', text: 'Presets' }), el('div', { class: 'cn-chips' }, CREATOR.facePresets.map((p) => el('button', { class: 'cn-pill', text: p.label, onclick: () => setLook((l) => {
          for (const g of CREATOR.face.slice(0, 3)) for (const id of g.ids) delete l.values[id];
          Object.assign(l.values, p.values);
        }) })))]),
        el('div', { class: 'cn-row cn-col' }, [el('span', { class: 'cn-lab', text: 'Eyes' }), swatches(PC.palettes.eyes, m.look.eyes, (c, lv) => setLook((l) => { l.eyes = c; }, lv), 'Eye colour')]),
        el('div', { class: 'cn-row cn-col' }, [el('span', { class: 'cn-lab', text: 'Lips' }), swatches(PC.palettes.lips, m.look.colors.lips || PC.palettes.lips[0], (c, lv) => setLook((l) => { l.colors.lips = c; l.values.lips_mix ??= 0.4; }, lv), 'Lip colour')]),
        ...sliders(CREATOR.face, true),
      ];
    },
    hair(m) {
      return [
        el('div', { class: 'cn-row cn-col' }, [el('span', { class: 'cn-lab', text: 'Style' }), chips(Object.entries(HAIR).map(([id, h]) => ({ id, label: h.label })), m.look.hair, (h) => setLook((l) => { l.hair = h; }), 'Hair style')]),
        el('div', { class: 'cn-row cn-col' }, [el('span', { class: 'cn-lab', text: 'Colour' }), swatches([...new Set([...PC.palettes.hair, ...PC.palettes.hairAll])], m.look.hairColor, (c, lv) => setLook((l) => { l.hairColor = c; }, lv), 'Hair colour')]),
        ...sliders(CREATOR.hair, true),
      ];
    },
    clothes(m) {
      const fit = m.look.outfits[occasion], st = OUTFITS[fit.style], whole = !st.parts.includes('top');
      const styles = Object.entries(OUTFITS).sort(([, a], [, b]) => (b.kinds.includes(occasion) - a.kinds.includes(occasion))).map(([id, o]) => ({ id, label: o.label }));
      const set = (k) => (c, lv) => setLook((l) => { l.outfits[occasion][k] = c; }, lv);
      return [
        el('div', { class: 'cn-row' }, [seg(OUTFIT_KINDS.map((k) => ({ id: k, label: OUTFIT_LABELS[k] })), occasion, (k) => { occasion = k; render(); }, 'Occasion')]),
        el('div', { class: 'cn-row cn-col' }, [el('span', { class: 'cn-lab', text: 'Looks' }), chips(presetsFor(occasion), presetOf(fit), (id) => setLook((l) => { l.outfits[occasion] = presetOutfit(id); }), 'Looks')]),
        el('div', { class: 'cn-row cn-col' }, [el('span', { class: 'cn-lab', text: 'Outfit' }), chips(styles, fit.style, (s) => setLook((l) => { l.outfits[occasion].style = s; }), 'Outfit')]),
        el('div', { class: 'cn-row cn-col' }, [el('span', { class: 'cn-lab', text: whole ? 'Colour' : 'Top' }), swatches(PC.palettes.cloth, fit.top, set('top'), whole ? 'Outfit colour' : 'Top colour')]),
        whole ? null : el('div', { class: 'cn-row cn-col' }, [el('span', { class: 'cn-lab', text: 'Bottom' }), swatches(PC.palettes.bottoms, fit.bottom, set('bottom'), 'Bottom colour')]),
        el('div', { class: 'cn-row cn-col' }, [el('span', { class: 'cn-lab', text: 'Pattern' }), chips(PATTERNS.map((p) => ({ id: p, label: cap(p) })), fit.pattern, (p) => setLook((l) => { l.outfits[occasion].pattern = p; }), 'Pattern')]),
        fit.pattern === 'plain' ? null : el('div', { class: 'cn-row cn-col' }, [el('span', { class: 'cn-lab', text: 'Pattern colour' }), swatches(PC.palettes.cloth, fit.accent, set('accent'), 'Pattern colour')]),
        el('div', { class: 'cn-row cn-col' }, [el('span', { class: 'cn-lab', text: 'Shoes' }), chips(Object.entries(SHOES).map(([id, s]) => ({ id, label: s.label })), fit.shoes, (s) => setLook((l) => { l.outfits[occasion].shoes = s; }), 'Shoes')]),
        el('div', { class: 'cn-row cn-col' }, [el('span', { class: 'cn-lab', text: 'Shoe colour' }), swatches(PC.palettes.shoes, fit.shoesColor, set('shoesColor'), 'Shoe colour')]),
      ];
    },
    personality(m) {
      const n = content.maxTraits, d = D();
      const traits = el('div', { class: 'cn-traits' }, Object.entries(content.traits).map(([id, t]) => {
        const on = m.traits.includes(id), blocked = !on && (m.traits.length >= n || !toggleTrait(content, m.traits, id).includes(id));
        return el('button', { class: `cn-trait${on ? ' on' : ''}`, 'aria-pressed': on ? 'true' : 'false', disabled: blocked, title: t.desc || '', onclick: () => patchMember({ traits: toggleTrait(content, m.traits, id) }) }, [el('b', { text: t.label }), el('small', { text: t.desc || '' })]);
      }));
      const asp = el('div', { class: 'cn-asp' }, Object.entries(content.aspirations).map(([id, a]) => el('button', { class: `cn-card${m.aspiration === id ? ' on' : ''}`, 'aria-pressed': m.aspiration === id ? 'true' : 'false', onclick: () => patchMember({ aspiration: id }) }, [el('b', { text: a.label }), el('small', { text: a.desc || '' })])));
      const others = d.members.filter((o) => o.uid !== m.uid);
      const rels = others.length ? others.map((o) => {
        const s = el('select', { 'aria-label': `${m.first} to ${o.first}`, onchange: (e) => { const r = setRelation(D(), m.uid, o.uid, e.target.value || null); if (r.error) { say(cap(r.error)); render(); } else commit(r.draft); } },
          [el('option', { value: '', text: '—' }), ...Object.entries(CREATOR.relations).map(([k, r]) => el('option', { value: k, text: r.label }))]);
        s.value = relationOf(d, m.uid, o.uid) || '';
        return el('label', { class: 'cn-rel' }, [avatar(o), el('span', { text: o.first || '…' }), s]);
      }) : [el('p', { class: 'cn-hint', text: 'Add someone to set how they are related.' })];
      return [
        el('div', { class: 'cn-row cn-col' }, [el('span', { class: 'cn-lab', text: `Traits · ${m.traits.length} of ${n}` }), traits]),
        el('div', { class: 'cn-row cn-col' }, [el('span', { class: 'cn-lab', text: 'Aspiration' }), asp]),
        section(`${m.first || 'They'} and the household`, rels),
        el('button', { class: 'cn-danger', disabled: d.members.length < 2, text: `Remove ${m.first || 'member'}`, onclick: () => { const nm = m.first; commit(removeMember(D(), m.uid)); say(`${nm} left the household`); } }),
      ];
    },
  };

  function renderPanel() {
    const m = M(); if (!m) return;
    tabs.replaceChildren(...CREATOR.tabs.map((t) => el('button', { class: tab === t.id ? 'on' : '', role: 'tab', 'aria-selected': tab === t.id ? 'true' : 'false', text: t.label, onclick: () => { tab = t.id; stage.set({ tab, pose: TAB_POSE[tab] }); body.scrollTop = 0; render(); } })));
    const keep = body.scrollTop;
    body.replaceChildren(...TABS[tab](m).filter(Boolean));
    body.scrollTop = keep;
    const wildIn = el('input', { type: 'range', min: CREATOR.wildness.min, max: CREATOR.wildness.max, step: CREATOR.wildness.step, value: wild, 'aria-label': 'Wildness', oninput: (e) => { wild = +e.target.value; } });
    foot.replaceChildren(
      el('button', { class: 'cn-primary', onclick: randomizeTab }, [el('span', { text: '🎲 ' }), `Randomize ${tab === 'personality' ? 'personality' : CREATOR.tabs.find((t) => t.id === tab).label.toLowerCase()}`]),
      el('button', { class: 'cn-ghost', text: 'Everything', onclick: randomizeAll }),
      el('label', { class: 'cn-wild' }, [el('span', { text: 'Wildness' }), wildIn]),
    );
  }
  function randomizeTab() {
    const m = M();
    if (tab === 'personality') return patchMember({ traits: randomTraits(content, rng), aspiration: pick(Object.keys(content.aspirations)) });
    patchMember({ look: randomLook(rng, { from: m.look, frame: m.look.frame, wildness: wild, parts: TAB_PARTS[tab] }) });
  }
  function randomizeAll() {
    const m = M(), frame = frameFor(m.gender, rng);
    patchMember({ look: randomLook(rng, { frame, wildness: wild }), traits: randomTraits(content, rng), aspiration: pick(Object.keys(content.aspirations)), first: randomFirst(content, m.gender, rng) });
  }
  const pick = (arr) => arr[Math.floor(rng() * arr.length) % arr.length];

  function render() {
    const d = D();
    if (document.activeElement !== name) name.value = d.name;
    funds.textContent = `$${Number(d.funds).toLocaleString('en-US')}`; kicker.textContent = root.getAttribute('data-layout') === 'phone' ? `Household · ${funds.textContent}` : 'Household';
    undoB.disabled = !hist.canUndo; redoB.disabled = !hist.canRedo;
    const ps = problems(d, content); doneB.classList.toggle('blocked', ps.length > 0); doneB.title = ps[0] || 'Move in';
    renderStrip(); renderPanel(); show();
  }

  function done() {
    const d = hist.now, ps = problems(d, content);
    if (ps.length) { say(ps.slice(0, 2).join(' '), 4000); return; }
    const h = toHousehold(d); close(); opts.onDone?.(h);
  }
  function cancel() { close(); opts.onCancel?.(); }
  function onKey(e) {
    if (e.target.matches?.('input, select, textarea')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); (e.shiftKey ? hist.redo() : hist.undo()); fix(); render(); }
    else if (e.key === 'Escape') { if (sheet) closeSheet(); }
  }
  window.addEventListener('keydown', onKey);
  let closed = false;
  function close() { if (closed) return; closed = true; window.removeEventListener('keydown', onKey); clearInterval(busy); ro.disconnect(); stage.dispose(); root.remove(); }

  stage.set({ tab, pose: TAB_POSE[tab] });
  render();
  /** Close without a result (the host navigated away). Also exposes the live state for tools. */
  const api = () => close();
  api.state = () => ({ draft: hist.now, selected: sel, tab, occasion, stage });
  api.select = (i) => { sel = hist.now.members[i]?.uid ?? sel; render(); };
  api.tab = (t) => { tab = t; stage.set({ tab, pose: TAB_POSE[tab] }); render(); };
  api.occasion = (k) => { occasion = k; render(); };
  api.close = api; // hosts may call handle() or handle.close()
  return api;
}

const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
const fmt = (v) => (Math.round(v * 100) / 100).toFixed(2);
export { STAGE };
