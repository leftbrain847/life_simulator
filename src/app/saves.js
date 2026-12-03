// Save slots in a key-value store (localStorage in the browser, a Map in tests). Pure apart from the store passed in.
import { LIVE } from './config.js';

export function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), get size() { return m.size; } };
}

/** store: { getItem, setItem, removeItem }. Records: { v, meta: { name, household, day, time, savedAt }, world, app }. */
export function createSaves(store, cfg = LIVE.saves) {
  const key = (slot) => cfg.prefix + slot;
  const parse = (s) => { try { const r = JSON.parse(s); return r && r.v === cfg.version ? r : null; } catch { return null; } };
  return {
    slots: cfg.slots,
    write(slot, { world, app, meta }) {
      if (!cfg.slots.includes(slot)) throw new Error(`no save slot ${slot}`);
      const rec = { v: cfg.version, meta, world, app };
      try { store.setItem(key(slot), JSON.stringify(rec)); return true; } catch { return false; } // full storage: say so, don't throw
    },
    read(slot) { const s = store.getItem(key(slot)); return s ? parse(s) : null; },
    remove(slot) { store.removeItem(key(slot)); },
    /** Every slot with its meta (null when empty or unreadable), newest first among the filled ones. */
    list() {
      return cfg.slots.map((slot) => ({ slot, meta: this.read(slot)?.meta || null }))
        .sort((a, b) => (b.meta?.savedAt || 0) - (a.meta?.savedAt || 0));
    },
    latest() { return this.list().find((s) => s.meta) || null; },
  };
}

export function loadSettings(store, defaults, cfg = LIVE.saves) {
  try { return { ...defaults, ...(JSON.parse(store.getItem(cfg.settingsKey) || '{}') || {}) }; } catch { return { ...defaults }; }
}
export function saveSettings(store, settings, cfg = LIVE.saves) { try { store.setItem(cfg.settingsKey, JSON.stringify(settings)); } catch { /* storage full or blocked */ } }
