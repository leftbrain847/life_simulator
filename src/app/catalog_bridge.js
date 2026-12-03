// The catalog as the lot model reads it. src/content/catalog.js marks layers with flags (ceiling, isSurface) while
// src/lot reads them from tags ('ceiling', 'surface'), so without this a ceiling light sits on the floor layer: it
// collides with the table under it (starter homes fail to build) and blocks walking. Adds the tags; changes nothing
// else. Pure. Drop it once the lot model reads the flags itself.
export function lotCatalog(byId) {
  const out = {};
  for (const [id, it] of Object.entries(byId || {})) {
    const extra = [];
    if (it.ceiling && !it.tags?.includes('ceiling')) extra.push('ceiling');
    if (it.isSurface && !it.tags?.includes('surface')) extra.push('surface');
    out[id] = extra.length ? { ...it, tags: [...(it.tags || []), ...extra] } : it;
  }
  return out;
}
