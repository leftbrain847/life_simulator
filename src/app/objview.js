// What a sim object looks like right now: maps the sim's object state (users, dirt, dishes, broken, fire, meal) and the
// time of day onto the furniture module's visual states { on, cooking, water, dirty, broken, fire, unmade }. Pure.
import { LIVE } from './config.js';

const has = (item, tags) => !!item?.tags?.some((t) => tags.includes(t));

/** Is anyone using the object (a spot taken)? */
export function inUse(obj) { return !!obj?.state?.users && Object.keys(obj.state.users).length > 0; }

/**
 * Visual state for a sim object. night: 0 (day) .. 1 (night). Lamps light up at night; screens, taps and stoves while
 * someone uses them; a bed is unmade while someone is in it.
 */
export function visualState(obj, item, { night = 0, cfg = LIVE.objects } = {}) {
  const st = obj?.state || {}, used = inUse(obj);
  return {
    on: (has(item, cfg.lampTags) && night >= cfg.lampsOnAt) || (has(item, cfg.screenTags) && used) || (has(item, cfg.cookTags) && used),
    cooking: has(item, cfg.cookTags) && used,
    water: has(item, cfg.waterTags) && used,
    dirty: (st.dirt || 0) > cfg.dirtyAt || (st.dishes || 0) > 0,
    broken: !!st.broken,
    fire: !!st.fire,
    unmade: has(item, cfg.bedTags) && used,
  };
}

/** A short stable key for a visual state, to apply it only when it changes. */
export const visualKey = (v) => Object.keys(v).filter((k) => v[k]).join(',');

/**
 * Whether a ceiling fixture's body is drawn: only with the walls up. With the walls cut away or down there is no
 * ceiling to hang from and, seen from above, a fixture at ceiling height reads as a disc lying on the floor (the way
 * world_builder's room_cut hides ceiling items). Its light still shines.
 */
export function fixtureShown(item, wallMode) { return !item?.ceiling || wallMode === 'up'; }
