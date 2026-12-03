// Small DOM helpers for the screens. Text from players always goes in as text (esc() for template strings).
export function el(tag, cls = '', html = '') { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; }
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** A modal card; returns { root, card, close }. onClose runs once. Tapping the backdrop closes it. */
export function modal(host, html, { onClose, cls = '' } = {}) {
  const root = el('div', 'nb-modal'), card = el('div', `nb-card ${cls}`, html);
  root.appendChild(card); host.appendChild(root);
  let done = false;
  const close = () => { if (done) return; done = true; root.remove(); onClose?.(); };
  root.addEventListener('pointerdown', (e) => { if (e.target === root) close(); });
  const key = (e) => { if (e.key === 'Escape') { close(); removeEventListener('keydown', key); } };
  addEventListener('keydown', key);
  return { root, card, close };
}

/** Set innerHTML only when it changed (keeps focus and running animations otherwise). */
export function setHtml(node, html) { if (node._html !== html) { node._html = html; node.innerHTML = html; } }
