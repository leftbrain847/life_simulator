// Tunables for furniture meshes, materials, states and the buy-mode catalog. Owned by the furniture agent.
import { CONFIG } from '../../config.js';

export const FURNITURE = {
  // per device class: rounded-box segments, curve segments, lathe segments, texture size (px), triangle budget per item
  quality: {
    phone: { seg: 2, curve: 10, lathe: 14, tube: 6, tex: 256, bump: false, maxTris: 6000, physical: false },
    desktop: { seg: 3, curve: 20, lathe: 28, tube: 10, tex: 512, bump: true, maxTris: 16000, physical: true },
  },
  ceilingHeight: CONFIG.lot.wallHeight, // ceiling items are built hanging from this height
  wallGap: 0.08, // m from the tile edge to the back of a wall item (half a wall's thickness)
  openingWall: 0.15, // wall thickness that door and window frames wrap
  textureMetres: 1, // procedural textures cover this many metres (box-projected UVs keep texel density even)
  bumpScale: { wood: 0.6, fabric: 1.2, leather: 0.5, brushed: 0.2, tile: 0.8, rug: 1.5 },
  lights: {
    scale: 4, // catalog light.intensity -> candela
    max: { phone: 3, desktop: 8 }, // real point lights at once; other lit lamps only glow
    castShadow: false,
    flicker: 0.12, // fire light flicker amount
  },
  screenFps: 10, // animated TV / computer screen redraws per second
  anim: { sparkEvery: 0.7, flameSpeed: 9, waterSpeed: 2.2 },
  ghost: { ok: '#57d38c', bad: '#ff5d55', opacity: 0.5 },
  thumb: { size: 160, perFrame: 3, background: null, fov: 30 },
};

export const QUALITY = (device) => FURNITURE.quality[device === 'phone' ? 'phone' : 'desktop'];
