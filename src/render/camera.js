// The dollhouse camera is the engine's (vendor/3d_engine/dollhouse_camera.js): orbit, pan, pinch, two-finger rotate,
// keys, wall-cutaway aware. This file keeps the game's import names; the game's settings are LIVE.camera.
import { createDollhouseGestures, dollhouseKeys } from '../../vendor/3d_engine/dollhouse_camera.js';

export { DOLLHOUSE, createDollhouseRig, createDollhouseGestures, bindPointer, dollhouseKeys } from '../../vendor/3d_engine/dollhouse_camera.js';

export const createGestures = createDollhouseGestures;

/** Keyboard camera with the game's config names (keyPan, keyRotate, keyZoom). */
export function keyStep(rig, held, dt, cfg = {}) {
  return dollhouseKeys(rig, held, dt, { pan: cfg.keyPan ?? 0.9, rotate: cfg.keyRotate ?? 1.8, zoom: cfg.keyZoom ?? 1.6 });
}
