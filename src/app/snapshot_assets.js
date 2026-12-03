// The one-file snapshot's assets (npm run snapshot:build): the page carries its people, morphs and photo textures as
// base64 in <script type="application/json" id="nb-assets">, and every three.js load (FileLoader, GLTFLoader and its
// images, TextureLoader) is pointed at a blob: URL made from them, so the game runs from file:// with no network.
// The normal build never imports this (src/snapshot_boot.js is behind import.meta.env.VITE_SNAPSHOT).
//
// manifest = { files: { 'people/walter/walter.s.gltf': { b64, gz?: true, type } }, alias: { 'full/path': 'kept/path' } }
// Keys are paths under assets/ (the folder public/assets is served as). alias maps a path the game asks for to the
// file that stands in for it (desktop asks for walter.gltf and full-size maps; the snapshot ships only the phone copies).

/** The key for a URL the game loads: its path after the last 'assets/', without a query; null if it has none. */
export function assetKey(url) {
  const m = /(?:^|\/)assets\/([^?#]+)/.exec(String(url));
  return m ? decodeURIComponent(m[1]) : null;
}

/** The embedded file a key stands for (following one alias), or null. */
export function resolveKey(manifest, key) {
  if (key == null) return null;
  if (manifest.files[key]) return key;
  const to = manifest.alias?.[key];
  return to && manifest.files[to] ? to : null;
}

/** The packed people a manifest carries (the persons with a model). */
export function embeddedPersons(manifest) {
  return [...new Set(Object.keys(manifest.files).map((k) => /^people\/([a-z]+)\/\1\.s\.gltf$/.exec(k)?.[1]).filter(Boolean))].sort();
}

function bytesOf(b64) {
  const s = atob(b64), out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
async function blobOf(f) {
  const raw = new Blob([bytesOf(f.b64)]);
  const data = f.gz ? await new Response(raw.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : raw;
  return new Blob([data], { type: f.type || 'application/octet-stream' });
}

/**
 * Unpack the page's manifest into blob: URLs and route three.js loads to them. three: the module (for its
 * DefaultLoadingManager). Returns the manifest (null when the page carries none: nothing changes).
 */
export async function installEmbedded(doc, three) {
  const el = doc.getElementById('nb-assets');
  if (!el) return null;
  const manifest = JSON.parse(el.textContent);
  el.remove(); // ~10 MB of text the page no longer needs
  const urls = {};
  await Promise.all(Object.entries(manifest.files).map(async ([k, f]) => { urls[k] = URL.createObjectURL(await blobOf(f)); }));
  for (const f of Object.values(manifest.files)) delete f.b64;
  three.DefaultLoadingManager.setURLModifier((url) => {
    const k = resolveKey(manifest, assetKey(url));
    return k ? urls[k] : url;
  });
  return manifest;
}
