// STUB (live agent): stand-in for the creator agent's src/creator (openCreator(host, {household, onDone, onCancel})).
// A plain form: a household name and up to four members. onDone({ name, members: [NeighborInit] }).
const TRAITS = ['cheerful', 'neat', 'bookworm', 'creative', 'active', 'foodie', 'romantic', 'goofball', 'loner', 'ambitious'];
const ASP = ['family', 'fortune', 'knowledge', 'creativity', 'romance', 'popularity'];
const FIRST = ['Ada', 'Ben', 'Cleo', 'Dev', 'Esme', 'Felix', 'Gia', 'Hugo', 'Iris', 'Jonah', 'Kira', 'Leo', 'Mina', 'Noel', 'Opal', 'Remy'];

export function openCreator(host, { household, onDone, onCancel } = {}) {
  const el = document.createElement('div'); el.className = 'nb-stub-creator';
  let k = 0; const members = household?.members?.length ? household.members.map((m) => ({ ...m })) : [{ first: FIRST[3], age: 'adult', gender: 'f', traits: ['cheerful', 'creative'], aspiration: 'family' }];
  const render = () => {
    el.innerHTML = `<div class="nb-card nb-stub-creator-card"><h2>New household</h2><p class="nb-muted">Stand-in creator: the full Neighbor creator replaces this form.</p>
      <label class="nb-field"><span>Family name</span><input name="last" value="${household?.name || 'Rivera'}" maxlength="20"></label>
      <div class="nb-stub-members">${members.map((m, i) => `<div class="nb-stub-member" data-i="${i}">
        <input data-f="first" value="${m.first}" maxlength="14" aria-label="First name">
        <select data-f="age">${['adult', 'teen', 'child', 'elder'].map((a) => `<option ${a === m.age ? 'selected' : ''}>${a}</option>`).join('')}</select>
        <select data-f="gender">${['f', 'm', 'x'].map((a) => `<option ${a === m.gender ? 'selected' : ''}>${a}</option>`).join('')}</select>
        <select data-f="aspiration">${ASP.map((a) => `<option ${a === m.aspiration ? 'selected' : ''}>${a}</option>`).join('')}</select>
        <div class="nb-chips">${TRAITS.map((t) => `<button type="button" class="nb-chip ${m.traits.includes(t) ? 'on' : ''}" data-t="${t}">${t}</button>`).join('')}</div></div>`).join('')}</div>
      <div class="nb-row"><button class="nb-btn" data-a="add" ${members.length >= 4 ? 'disabled' : ''}>Add member</button><span class="nb-grow"></span>
      <button class="nb-btn ghost" data-a="cancel">Cancel</button><button class="nb-btn primary" data-a="done">Done</button></div></div>`;
  };
  el.addEventListener('input', (e) => { const row = e.target.closest('[data-i]'); if (row) members[+row.dataset.i][e.target.dataset.f] = e.target.value; });
  el.addEventListener('click', (e) => {
    const t = e.target.closest('[data-t]'), a = e.target.closest('[data-a]')?.dataset.a;
    if (t) { const m = members[+t.closest('[data-i]').dataset.i]; m.traits = m.traits.includes(t.dataset.t) ? m.traits.filter((x) => x !== t.dataset.t) : [...m.traits, t.dataset.t].slice(-3); render(); }
    if (a === 'add') { members.push({ first: FIRST[(members.length * 5 + k++) % FIRST.length], age: 'adult', gender: 'm', traits: ['goofball'], aspiration: 'fortune' }); render(); }
    if (a === 'cancel') { close(); onCancel?.(); }
    if (a === 'done') { const last = el.querySelector('[name=last]').value.trim() || 'Rivera'; close(); onDone?.({ name: last, members: members.map((m) => ({ ...m, last })) }); }
  });
  const close = () => el.remove();
  render(); host.appendChild(el);
  return { close };
}
