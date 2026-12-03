// Every mesh recipe by catalog mesh id. A recipe is (kit, item, colour) => void; see parts.js for the kit.
import { SEATING } from './recipes_seating.js';
import { SURFACES } from './recipes_surfaces.js';
import { KITCHEN } from './recipes_kitchen.js';
import { TECH } from './recipes_tech.js';
import { DECOR } from './recipes_decor.js';

export const RECIPES = {
  ...SEATING, ...SURFACES, ...KITCHEN, ...TECH, ...DECOR,
  // a plain rounded block for anything without a recipe yet
  _fallback(k, it, c) {
    const [w, d] = it.footprint;
    k.box(k.m('paint', c), w * 0.9, it.height, d * 0.9, 0, 0, 0, { r: 0.03 });
  },
};
