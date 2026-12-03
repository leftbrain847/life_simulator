// Modern cloth on borrowed garments. The packed people's garments carry their own woven detail (wool twill, pinstripe
// shirting, tiered lace) in their textures, and the tint keeps a texture's light and dark: recoloured, they still read
// as old cloth. A style can ask for a calmer weave: the garment's texture is redrawn with its light and dark pulled
// toward the mean (detail 1 = as packed, 0 = flat colour; the folds and seams baked into it fade with it), once per
// texture and strength, and shared by every figure that wears it.
import * as THREE from 'three';

export const CLOTH = {
  /** the garment slots a style's detail applies to */
  slots: ['suit', 'shirt'],
  /** strengths are rounded to this step (fewer textures to keep) */
  step: 0.05,
  /** largest side drawn (px): bigger textures are scaled down for the flattened copy */
  maxSize: 1024,
};

const made = new WeakMap(); // source image -> Map(strength -> Texture)

/** Pull an RGBA pixel buffer's lightness toward its mean (in place). Pure; exported for tests. */
export function flattenPixels(px, k) {
  let sum = 0, n = 0;
  for (let i = 0; i < px.length; i += 4) { if (px[i + 3] < 8) continue; sum += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]; n++; }
  const mean = n ? sum / n : 128;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 8) continue;
    const L = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2], want = mean + (L - mean) * k, s = L > 1 ? want / L : 1;
    px[i] = Math.min(255, px[i] * s); px[i + 1] = Math.min(255, px[i + 1] * s); px[i + 2] = Math.min(255, px[i + 2] * s);
  }
  return mean;
}

function flatTexture(src, k) {
  const img = src.image; if (!img || !img.width) return null;
  let byK = made.get(img); if (!byK) { byK = new Map(); made.set(img, byK); }
  if (byK.has(k)) return byK.get(k);
  const sc = Math.min(1, CLOTH.maxSize / Math.max(img.width, img.height)), w = Math.max(1, Math.round(img.width * sc)), h = Math.max(1, Math.round(img.height * sc));
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0, w, h);
  const data = cx.getImageData(0, 0, w, h); flattenPixels(data.data, k); cx.putImageData(data, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  for (const key of ['flipY', 'wrapS', 'wrapT', 'colorSpace', 'anisotropy', 'magFilter', 'minFilter']) t[key] = src[key];
  t.offset.copy(src.offset); t.repeat.copy(src.repeat); t.rotation = src.rotation; t.center.copy(src.center); t.channel = src.channel;
  byK.set(k, t); return t;
}

/**
 * Give a figure's worn garments the weave a style asks for. detail: { suit?: 0..1, shirt?: 0..1 } (missing = as
 * packed). Each garment material remembers its packed map, so a later style can go back to it.
 */
export function setClothDetail(root, detail = {}) {
  if (typeof document === 'undefined') return;
  root.traverse((m) => {
    if (!m.isMesh || !m.material || Array.isArray(m.material)) return;
    const slot = m.userData.slot ?? m.name; if (!CLOTH.slots.includes(slot)) return;
    const mat = m.material, packed = (mat.userData.packedMap ??= mat.map || null); if (!packed) return;
    const k = Number.isFinite(detail[slot]) ? Math.round(Math.max(0, Math.min(1, detail[slot])) / CLOTH.step) * CLOTH.step : 1;
    const want = k >= 1 ? packed : flatTexture(packed, k) || packed;
    if (mat.map !== want) { mat.map = want; mat.needsUpdate = true; }
  });
}
