// Neighborhood as a game for world_builder's household engine: the tables (src/content/*), the interaction table
// (./interactions.js), the game's own tuning knobs, deliveries (pizza, repair service), kinds of mess and the
// catalog conventions. src/sim/index.js hands this to setGame(); nothing here holds engine mechanics.
import {
  SIM, emit, itemOf, objectsOn, presentOn, lotEntry, isKind, textList,
} from '../../vendor/world_builder/engine/household/kit.js';
import { sendHome } from '../../vendor/world_builder/engine/household/visitors.js';
import { INTERACTIONS } from './interactions.js';
import { TRAITS, MAX_TRAITS } from '../content/traits.js';
import { SOCIALS } from '../content/socials.js';
import { MOODLETS } from '../content/moodlets.js';
import { CAREERS } from '../content/careers.js';
import { ASPIRATIONS, WANTS, TRAIT_WANTS, REWARDS } from '../content/aspirations.js';
import { randomFirst, randomLast } from '../content/names.js';
import * as TEXTS from '../content/texts.js';

export const SKILLS = ['cooking', 'mechanical', 'charisma', 'body', 'logic', 'creativity', 'cleaning'];

// knobs only this game's interactions read; deep-merged over the engine's SIM defaults
export const TUNING = {
  objects: {
    breakChance: { electronics: 0.012, plumbing: 0.01, appliances: 0.008, hobbies: 0.004 },
    dirtPerUse: { plumbing: 5, appliances: 6, surfaces: 0 },
    trashCapacity: 8,
    repairBaseMinutes: 60,
    repairCost: 60, // phone repair service
    repairServiceMinutes: 150,
    shockChanceLowSkill: 0.18, // electronics repair below mechanical 3
  },
  cooking: {
    gatherMinutes: 3,
    cookMinutes: 28,
    prepMinutes: 14,
    quickMealMinutes: 12,
    snackCost: 3,
    mealCostPerServing: 6,
    fireChancePerMinute: 0.0045, // at cooking 0; scales by (1 - skill/10)^2
    extinguishMinutes: 8,
    mealHungerBase: 62, // hunger restored by a whole plate at quality 1
    mealSpoilsAfter: 6 * 60,
    eatMinutes: 18,
    pizzaCost: 40,
    pizzaServings: 4,
    pizzaArrivesIn: 50,
    pizzaQuality: 0.78,
  },
  money: { paintingBase: 30, paintingPerSkill: 45 },
  rest: {
    bedtime: { child: 20, teen: 23, adult: 22, elder: 21 }, // hours; in bed until wakeHour unless something is urgent
    wakeHour: { child: 6, teen: 6, adult: 6, elder: 6 },
    morningWakeEnergy: 80, // out of bed after wakeHour once energy is this high
    wakeForNeedBelow: 10, // a bladder or hunger this low gets them up at any hour
    maxNightMinutes: 11 * 60, // a fully rested sleeper gets up after this long even before wakeHour
    napMaxMinutes: 90,
    napAgainAfterRecent: 45, // free will does not nap again while recent nap minutes (decaying) are above this
  },
  jobs: { brokeBelow: 3000, lookBonusBroke: 14, lookBonus: 3 }, // free will looking for work without a job
  social: { skill: 'charisma' }, // socials practise charisma
  // needs fall ~10% faster than the engine's defaults: free will keeps people going, the player is what makes them thrive
  needs: { decayPerHour: { hunger: 5.7, energy: 5.0, bladder: 7.5, hygiene: 3.8, fun: 5.1, social: 3.5, comfort: 5, room: 0 } },
  autonomy: { boredomMinutes: 35 }, // the same hobby again loses its shine sooner than the engine default (60)
  skills: { ageMul: { child: { all: 0.8, creativity: 1.2, logic: 1.2 }, elder: { all: 0.9 } } },
};

// how catalog ids map to kinds (src/content/catalog.js naming), and what people walk over
export const KINDS = {
  byId: [
    ['crib', /^crib/], ['fridge', /^fridge/], ['stove', /^stove/], ['microwave', /^microwave/], ['counter', /^counter/],
    ['sink', /^sink/], ['toilet', /^toilet/], ['shower', /^shower/], ['bathtub', /^bathtub/], ['bed', /^bed_/],
    ['sofa', /^(sofa|loveseat)/], ['chair', /^(chair|stool|bench)/], ['dining_table', /^table_dining/], ['table', /^table_/],
    ['desk', /^desk/], ['tv', /^tv_/], ['computer', /^computer/], ['bookshelf', /^bookshelf/], ['stereo', /^stereo/],
    ['treadmill', /^treadmill/], ['exercise_machine', /^exercise/], ['easel', /^easel/], ['guitar', /^guitar/],
    ['piano', /^piano/], ['mirror', /^mirror/], ['chess_table', /^chess/], ['toy_box', /^toy_box/], ['trash_can', /^trash/],
    ['dishwasher', /^dishwasher/], ['game_console', /^game_console/], ['phone', /^phone/],
  ],
  implies: {
    sofa: ['seat'], chair: ['seat'], bed: ['lie'],
    counter: ['surface'], table: ['surface'], dining_table: ['surface'], desk: ['surface'], stove: ['surface'],
  },
  byCategory: ['electronics', 'plumbing'],
  walkOver: /^(rug_|door_|window_|ceiling_|wall_light|painting|clock_wall|mirror_wall|plant_small|lamp_table)/,
};

// room mess from this game's object state: dirty dishes, a full bin, food left out too long
export function messOf(world, obj) {
  const s = obj.state || {};
  const P = SIM.objects.messRoomPenalty;
  let m = 0;
  if (s.dishes) m += P * Math.min(3, s.dishes);
  if ((s.trash || 0) >= SIM.objects.trashCapacity) m += P * 1.5;
  if (s.meal && world.t - s.meal.t > SIM.cooking.mealSpoilsAfter) m += P;
  return m;
}

// world.pending deliveries this game schedules
export const PENDING = {
  pizza(world, p) {
    const entry = lotEntry(world, p.lot);
    const surfaces = objectsOn(world, p.lot).map((o) => ({ o, item: itemOf(world, o) }))
      .filter(({ o, item }) => item && (isKind(item, 'dining_table') || isKind(item, 'counter') || isKind(item, 'table')) && !o.state.fire);
    surfaces.sort((a, b) => (isKind(b.item, 'dining_table') - isKind(a.item, 'dining_table')) || (Math.hypot(a.o.x - entry.x, a.o.z - entry.z) - Math.hypot(b.o.x - entry.x, b.o.z - entry.z)));
    const s = surfaces[0];
    if (!s) { emit(world, 'pizza', p.by, {}, 'pizza_nowhere'); return; }
    const prev = s.o.state.meal;
    s.o.state.meal = { servings: (prev?.servings || 0) + SIM.cooking.pizzaServings, quality: SIM.cooking.pizzaQuality, t: world.t, by: null, name: textList('MEALS').delivery };
    emit(world, 'pizza', p.by, { obj: s.o.id }, 'pizza_here');
  },
  repair(world, p) {
    let n = 0;
    for (const o of objectsOn(world, p.lot)) if (o.state?.broken) { o.state.broken = false; n++; }
    if (n) emit(world, 'repaired', p.by, { count: n, service: true }, 'repair_done');
  },
};

// Workaround for an engine bug (to fix upstream): a guest on the way out whose walk is cut short (a fire makes them
// panic) keeps visit.leaving set and is never sent home again, so they stay for days. Once an hour, send them again.
export function hourly(world, hid) {
  const lot = world.households[hid]?.lot;
  for (const nb of presentOn(world, lot)) {
    if (!nb.visit?.leaving || nb.action?.base === 'leave_lot' || nb.queue.some((q) => q.base === 'leave_lot')) continue;
    nb.visit.leaving = false;
    sendHome(world, nb);
  }
}

// routine happenings the sim layer drops instead of reporting (fewer, more meaningful events)
export const EVENTS = { skillNewsFrom: 3 };
export function routineEvent(e) {
  switch (e.kind) {
    case 'visitor_leaves': case 'meal': return true;
    case 'visitor': return !e.invited; // people walking by
    case 'skill': return e.level < EVENTS.skillNewsFrom;
    case 'repaired': return !e.service; // the family's own fixes (the paid service still reports)
    default: return false;
  }
}

// reasons menus leave out rather than grey out
export const HIDE_REASONS = ['not_appropriate', 'not_guest', 'already_met', 'no_grudge', 'no_need', 'live_together', 'only_babies', 'too_young'];

export const GAME = {
  traits: TRAITS, maxTraits: MAX_TRAITS, skills: SKILLS, moodlets: MOODLETS, socials: SOCIALS, careers: CAREERS,
  aspirations: ASPIRATIONS, wants: WANTS, traitWants: TRAIT_WANTS, rewards: REWARDS,
  commonWants: ['chat', 'watch_tv', 'take_shower', 'skill_any'],
  names: { first: randomFirst, last: randomLast },
  interactions: INTERACTIONS, texts: TEXTS, tuning: TUNING, hideReasons: HIDE_REASONS,
  pending: PENDING, messOf, kinds: KINDS, routineEvent, hourly,
};
