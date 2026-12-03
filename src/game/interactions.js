// Neighborhood's interaction table, poured into world_builder's household engine (vendor/.../engine/household).
// Every activity, chore, phone call and baby-care action of the game lives here; the engine only adds moving,
// idling, the failure states and the socials (from src/content/socials.js).
//
// A definition: see engine/household/interactions.js for the full shape. Reasons are codes, put into words by
// REASONS in src/content/texts.js. Flags the engine reads: guests (a visitor may do it), anySpot (finds a seat
// elsewhere), sleeps, fixes (allowed on a broken or burning object), private, urgent, takeover, implicit + applies,
// offer, offerSelf, autoArgs + argIsSkill, cost, labelParams.
// ctx = { world, nb, order, base, arg, target, obj, item, other }
import {
  SIM, rand, chance, pick, clamp, dist, hourOf, itemOf, emit, spend, earn, removeObject, objectsOn, presentOn,
  traitFlag, hasTrait, isKind, isBed, working, quality, nearest, seatsNear, all, centerOf, spotIsOn, addNeed, addMoodlet,
  practice, noteDeed, chainOrder, joinCareer, quitCareer, nextShift, payBillsNow, relationshipsOf, adjustRel,
  scheduleVisit, canVisit, babySleep, CAREERS, CAREER_IDS, textList, skillText,
} from '../../vendor/world_builder/engine/household/kit.js';
import { WANTS } from '../content/aspirations.js';

const ALL = ['child', 'teen', 'adult', 'elder'];
const BIG = ['teen', 'adult', 'elder'];
const GROWN = ['adult', 'elder'];

// ---------------------------------------------------------------- shared helpers

const householdHere = (world, nb) => presentOn(world, nb.at).filter((n) => n.household === nb.household);
const broken = (obj) => !!obj?.state?.broken;

function addTrash(world, nb, n = 1) {
  const can = nearest(world, nb, (o, it) => isKind(it, 'trash_can'));
  if (can) can.obj.state.trash = Math.min(SIM.objects.trashCapacity + 4, (can.obj.state.trash || 0) + n);
}

function dirty(obj, amount) { obj.state.dirt = clamp((obj.state.dirt || 0) + amount, 0, 100); }

function maybeBreak(world, nb, obj, item) {
  let p = 0;
  for (const [cat, v] of Object.entries(SIM.objects.breakChance)) if (item.category === cat || isKind(item, cat)) p = Math.max(p, v);
  p *= traitFlag(nb, 'breakMul', 1);
  if (p && chance(world, p)) {
    obj.state.broken = true;
    emit(world, 'broken', nb.id, { obj: obj.id, item: item.name || item.id });
    return true;
  }
  return false;
}

function useWear(world, nb, obj, item) {
  const d = isKind(item, 'plumbing') ? SIM.objects.dirtPerUse.plumbing : isKind(item, 'stove') ? SIM.objects.dirtPerUse.appliances : 0;
  if (d) dirty(obj, d * (hasTrait(nb, 'slob') ? 1.4 : 1));
  maybeBreak(world, nb, obj, item);
}

const needsWorking = (ctx) => (ctx.obj && !working(ctx.obj) ? (ctx.obj.state.fire ? 'on_fire' : 'broken') : null);
const holdingMeal = (nb) => nb.holding?.kind === 'meal';
function seatAtTable(world, nb) {
  // a free chair next to a dining table, nearest first
  for (const t of all(world, nb, (o, it) => isKind(it, 'dining_table') || isKind(it, 'table') && (it.interactions || []).includes('eat'))
    .sort((a, b) => dist(nb.pos, centerOf(a.obj, a.item)) - dist(nb.pos, centerOf(b.obj, b.item)))) {
    const c = centerOf(t.obj, t.item);
    const r = Math.max(t.item.footprint?.[0] || 1, t.item.footprint?.[1] || 1) / 2 + 1.1;
    const seat = seatsNear(world, nb, c, r, (o, it) => isKind(it, 'chair'))[0];
    if (seat) return { table: t.obj, seat };
  }
  return null;
}

function bedQuality(item) { return quality(item, 'energy', 70); }

// stage spot filters
const onSeat = (s, item) => spotIsOn(item, s) || !item.spots;
const standSpot = (s, item) => !spotIsOn(item, s);


const mealCost = (ctx) => SIM.cooking.mealCostPerServing * Math.max(2, householdHere(ctx.world, ctx.nb).length);

// ---------------------------------------------------------------- the table

const TABLE = {
  // ------------------------------------------------ food
  grab_snack: {
    cost: () => SIM.cooking.snackCost,
    guests: true,
    est: 5, anim: 'eat', ages: ALL, category: 'need', autonomous: true,
    ads: (ctx) => ({ hunger: 22 * quality(ctx.item, 'hunger', 40) }), check: needsWorking,
    plan: (ctx) => [{ obj: ctx.obj.id, dur: 5, anim: 'eat' }],
    fx: { hunger: 4.4 },
    start: (ctx) => (spend(ctx.world, ctx.nb.household, SIM.cooking.snackCost) ? null : 'cant_afford'),
    done: (ctx) => addTrash(ctx.world, ctx.nb),
  },
  have_quick_meal: {
    est: 16, anim: 'cook', ages: ALL, category: 'need', autonomous: true,
    ads: (ctx) => ({ hunger: 42 * quality(ctx.item, 'hunger', 40) }), check: (ctx) => needsWorking(ctx) || (holdingMeal(ctx.nb) ? 'has_plate' : null),
    plan: (ctx) => [{ obj: ctx.obj.id, dur: SIM.cooking.quickMealMinutes / 3, anim: 'cook' }],
    cost: () => SIM.cooking.mealCostPerServing,
    start: (ctx) => (spend(ctx.world, ctx.nb.household, SIM.cooking.mealCostPerServing) ? null : 'cant_afford'),
    done: (ctx, act) => {
      ctx.nb.holding = { kind: 'meal', quality: 0.5 * quality(ctx.item, 'hunger', 40), servings: 1, name: textList('MEALS').quick };
      addTrash(ctx.world, ctx.nb);
      chainOrder(ctx.world, ctx.nb, 'eat', { kind: 'self' }, act.by);
    },
  },
  cook_meal: {
    cost: (ctx) => mealCost(ctx),
    est: 40, anim: 'cook', ages: BIG, category: 'need', autonomous: true,
    ads: (ctx) => ({ hunger: foodWaiting(ctx) ? 0 : 58 }),
    bonus: (ctx) => (foodWaiting(ctx) ? -100 : ctx.nb.needs.hunger < 70 || familyHungry(ctx) ? 4 * (1 + ctx.nb.skills.cooking / 5) : 0),
    check: (ctx) => {
      if (needsWorking(ctx)) return needsWorking(ctx);
      if (holdingMeal(ctx.nb)) return 'has_plate';
      if (!nearest(ctx.world, ctx.nb, (o, it) => isKind(it, 'fridge') && working(o))) return 'need_fridge';
      if (!nearest(ctx.world, ctx.nb, (o, it) => (isKind(it, 'stove') || isKind(it, 'counter')) && working(o))) return 'need_stove';
      return null;
    },
    plan: (ctx) => {
      const { world, nb } = ctx;
      const fridge = isKind(ctx.item, 'fridge') ? ctx.obj : nearest(world, nb, (o, it) => isKind(it, 'fridge') && working(o))?.obj;
      const stove = isKind(ctx.item, 'stove') ? ctx.obj : nearest(world, nb, (o, it) => isKind(it, 'stove') && working(o), { free: true, from: fridge ? centerOf(fridge, itemOf(world, fridge)) : nb.pos })?.obj;
      const counter = !stove && nearest(world, nb, (o, it) => isKind(it, 'counter') && working(o), { free: true })?.obj;
      const cookAt = stove || counter;
      if (!cookAt) return 'no_free_stove';
      return [
        { obj: fridge.id, dur: SIM.cooking.gatherMinutes, anim: 'idle' },
        { obj: cookAt.id, dur: stove ? SIM.cooking.cookMinutes : SIM.cooking.prepMinutes, anim: 'cook', main: true, stove: !!stove },
      ];
    },
    skill: { name: 'cooking', rate: 1 },
    start: (ctx, act) => {
      const servings = Math.max(2, householdHere(ctx.world, ctx.nb).length);
      act.data.servings = servings;
      return spend(ctx.world, ctx.nb.household, SIM.cooking.mealCostPerServing * servings) ? null : 'cant_afford_groceries';
    },
    tick: (ctx, act, m) => cookTick(ctx, act, m),
    done: (ctx, act) => serveMeal(ctx, act),
  },
  prep_food: {
    cost: (ctx) => mealCost(ctx),
    est: 20, anim: 'cook', ages: BIG, category: 'need', autonomous: true,
    ads: (ctx) => ({ hunger: foodWaiting(ctx) ? 0 : 48 }),
    bonus: (ctx) => (foodWaiting(ctx) ? -100 : ctx.nb.needs.hunger < 70 || familyHungry(ctx) ? 2 * (1 + ctx.nb.skills.cooking / 5) : 0), check: (ctx) => needsWorking(ctx) || (holdingMeal(ctx.nb) ? 'has_plate' : null),
    plan: (ctx) => {
      const fridge = nearest(ctx.world, ctx.nb, (o, it) => isKind(it, 'fridge') && working(o));
      return [
        ...(fridge ? [{ obj: fridge.obj.id, dur: SIM.cooking.gatherMinutes, anim: 'idle' }] : []),
        { obj: ctx.obj.id, dur: SIM.cooking.prepMinutes, anim: 'cook', main: true },
      ];
    },
    skill: { name: 'cooking', rate: 0.7 },
    start: (ctx, act) => {
      act.data.servings = Math.max(2, householdHere(ctx.world, ctx.nb).length);
      act.data.cold = true;
      return spend(ctx.world, ctx.nb.household, SIM.cooking.mealCostPerServing * act.data.servings) ? null : 'cant_afford_groceries';
    },
    done: (ctx, act) => serveMeal(ctx, act),
  },
  grab_plate: {
    labelParams: (ctx) => ({ meal: ctx.obj?.state?.meal?.name }),
    guests: true,
    est: 20, anim: 'idle', ages: ALL, category: 'need', autonomous: true, implicit: true,
    applies: (obj) => obj.state?.meal?.servings > 0,
    ads: (ctx) => ({ hunger: SIM.cooking.mealHungerBase * (ctx.obj.state.meal?.quality || 0.6) }),
    check: (ctx) => (!(ctx.obj?.state?.meal?.servings > 0) ? 'no_food' : holdingMeal(ctx.nb) ? 'has_plate' : ctx.nb.needs.hunger > 90 ? 'not_hungry' : null),
    plan: (ctx) => [{ obj: ctx.obj.id, dur: 1, anim: 'idle', spots: standSpot }],
    done: (ctx, act) => {
      const meal = ctx.obj.state.meal;
      if (!meal || meal.servings <= 0) return;
      meal.servings--;
      const spoiled = ctx.world.t - meal.t > SIM.cooking.mealSpoilsAfter;
      ctx.nb.holding = { kind: 'meal', quality: spoiled ? 0.25 : meal.quality, servings: 1, name: meal.name, cook: meal.by };
      if (meal.servings <= 0) { delete ctx.obj.state.meal; dirty(ctx.obj, 15); }
      chainOrder(ctx.world, ctx.nb, 'eat', { kind: 'self' }, act.by);
    },
  },
  eat: {
    offerSelf: (nb) => holdingMeal(nb),
    anySpot: true,
    guests: true,
    est: 18, anim: 'eat', ages: ALL, category: 'need', autonomous: true, on: 'any',
    ads: (ctx) => ({ hunger: SIM.cooking.mealHungerBase * (ctx.nb.holding?.quality || 0.6) }),
    check: (ctx) => (holdingMeal(ctx.nb) ? null : 'need_plate'),
    plan: (ctx) => {
      const { world, nb } = ctx;
      const s = seatAtTable(world, nb);
      if (s) return [{ obj: s.seat.obj.id, spot: s.seat.spot.id, dur: SIM.cooking.eatMinutes, anim: 'eat', seat: true, table: s.table.id }];
      const table = nearest(world, nb, (o, it) => isKind(it, 'dining_table'), { free: true });
      if (table) return [{ obj: table.obj.id, dur: SIM.cooking.eatMinutes, anim: 'eat', table: table.obj.id }];
      const seat = seatsNear(world, nb, nb.pos, 8)[0];
      if (seat) return [{ obj: seat.obj.id, spot: seat.spot.id, dur: SIM.cooking.eatMinutes, anim: 'eat', seat: true }];
      return [{ here: true, dur: SIM.cooking.eatMinutes, anim: 'eat' }];
    },
    tick: (ctx, act, m) => {
      const q = ctx.nb.holding?.quality || 0.5;
      addNeed(ctx.nb, 'hunger', (SIM.cooking.mealHungerBase * (0.55 + 0.45 * q) / SIM.cooking.eatMinutes) * m * (ctx.nb.age === 'child' ? 1.1 : 1));
      // eating together
      const st = act.stages[act.stage];
      if (st.table && presentOn(ctx.world, ctx.nb.at).some((o) => o.id !== ctx.nb.id && o.action?.base === 'eat' && o.action.stages[o.action.stage]?.table === st.table)) {
        addNeed(ctx.nb, 'social', 0.5 * m);
      }
    },
    done: (ctx, act) => {
      const { world, nb } = ctx;
      const q = nb.holding?.quality ?? 0.5;
      nb.holding = null;
      const st = act.stages[act.stage];
      const table = st.table && world.objects[st.table];
      if (table) table.state.dishes = (table.state.dishes || 0) + 1;
      else addTrash(world, nb);
      const mul = traitFlag(nb, 'mealMoodletMul', 1);
      if (q >= 0.85) addMoodlet(world, nb, 'great_meal', { mul });
      else if (q >= 0.6) addMoodlet(world, nb, 'good_meal', { mul });
      else if (q < 0.4) addMoodlet(world, nb, 'bad_meal');
    },
    cancel: () => {}, // keeps the plate
  },

  // ------------------------------------------------ bathroom
  wash_hands: {
    guests: true,
    anim: 'clean', ages: ALL, category: 'need', autonomous: true,
    ads: () => ({ hygiene: 8 }), check: needsWorking,
    plan: (ctx) => [{ obj: ctx.obj.id, dur: 2, anim: 'clean' }], fx: { hygiene: 3.5 },
  },
  wash_dishes: {
    est: 10, anim: 'clean', ages: BIG, category: 'chore', autonomous: true,
    ads: (ctx) => ({ room: Math.min(40, 14 * dishesOnLot(ctx.world, ctx.nb)) }), bonus: () => 1,
    check: (ctx) => needsWorking(ctx) || (dishesOnLot(ctx.world, ctx.nb) ? null : 'no_dishes'),
    plan: (ctx) => {
      const src = nearest(ctx.world, ctx.nb, (o) => o.state?.dishes > 0);
      if (!src) return 'no_dishes';
      return [{ obj: src.obj.id, dur: 1, anim: 'clean', spots: standSpot, collect: true }, { obj: ctx.obj.id, dur: 8, anim: 'clean', main: true }];
    },
    skill: { name: 'cleaning', rate: 0.8 },
    tick: (ctx, act) => {
      if (act.stage === 0 && !act.data.took) {
        const src = ctx.world.objects[act.stages[0].obj];
        act.data.took = src?.state.dishes || 0;
        if (src) delete src.state.dishes;
      }
    },
  },
  use_toilet: {
    private: true,
    guests: true,
    est: 5, anim: 'toilet', ages: ALL, category: 'need', autonomous: true,
    ads: () => ({ bladder: 90 }), check: needsWorking,
    plan: (ctx) => [{ obj: ctx.obj.id, dur: 8, fill: 'bladder', anim: 'toilet', seat: true }],
    fx: { bladder: 24, hygiene: -0.4 },
    done: (ctx) => useWear(ctx.world, ctx.nb, ctx.obj, ctx.item),
  },
  take_shower: {
    private: true,
    est: 18, anim: 'shower', ages: ALL, category: 'need', autonomous: true,
    ads: (ctx) => ({ hygiene: 70 * quality(ctx.item, 'hygiene', 60), comfort: 6 }), check: needsWorking,
    plan: (ctx) => [{ obj: ctx.obj.id, dur: 24, fill: 'hygiene', anim: 'shower' }],
    fx: { hygiene: 5.2, comfort: 0.4 },
    done: (ctx) => { useWear(ctx.world, ctx.nb, ctx.obj, ctx.item); if (ctx.nb.needs.hygiene > 85) addMoodlet(ctx.world, ctx.nb, 'refreshed'); },
  },
  take_bath: {
    private: true,
    est: 40, anim: 'bath', ages: ALL, category: 'need', autonomous: true,
    ads: (ctx) => ({ hygiene: 60 * quality(ctx.item, 'hygiene', 60), comfort: 25, fun: 5 }), check: needsWorking,
    plan: (ctx) => [{ obj: ctx.obj.id, dur: 40, fill: 'hygiene', anim: 'bath', seat: true }],
    fx: { hygiene: 3.2, comfort: 1.3, fun: 0.25 },
    done: (ctx) => { useWear(ctx.world, ctx.nb, ctx.obj, ctx.item); if (ctx.nb.needs.hygiene > 85) addMoodlet(ctx.world, ctx.nb, 'relaxed'); },
  },

  // ------------------------------------------------ rest
  sleep: {
    sleeps: true,
    est: 420, anim: 'sleep', ages: ALL, category: 'need', autonomous: true,
    ads: (ctx) => ({ energy: 80 * bedQuality(ctx.item) * sleepTimeFactor(ctx), comfort: 12 }),
    bonus: (ctx) => (isNight(ctx.world, ctx.nb) ? SIM.autonomy.sleepNightBonus * (1 - ctx.nb.needs.energy / 100) + SIM.rest.bedtimePull : 0),
    // at night anyone up goes back to bed, rested or not
    check: (ctx) => needsWorking(ctx) || (ctx.nb.needs.energy > (isNight(ctx.world, ctx.nb) ? SIM.rest.nightSleepUpTo : 92) ? 'not_tired' : null),
    plan: (ctx) => [{ obj: ctx.obj.id, dur: 16 * 60, anim: 'sleep', seat: true, sleeping: true, spots: onSeat }],
    tick: (ctx, act, m) => {
      const q = bedQuality(ctx.item);
      addNeed(ctx.nb, 'energy', (100 / (7.5 * 60)) * q * m * (ctx.nb.age === 'child' ? 0.9 : 1));
      addNeed(ctx.nb, 'comfort', 0.25 * m);
    },
    until: (ctx, act) => wakeUp(ctx, act),
    done: (ctx, act) => {
      const slept = ctx.world.t - act.doSince;
      if (slept >= 6 * 60 && ctx.nb.needs.energy >= 85 && bedQuality(ctx.item) >= 0.9) addMoodlet(ctx.world, ctx.nb, 'well_rested');
      else if (bedQuality(ctx.item) < 0.8 && slept >= 3 * 60) addMoodlet(ctx.world, ctx.nb, 'slept_badly');
    },
  },
  nap: {
    sleeps: true,
    est: 80, anim: 'sleep', ages: ALL, category: 'need', autonomous: true,
    ads: (ctx) => ({ energy: 28 * (isBed(ctx.item) ? bedQuality(ctx.item) : 0.8) * (sleepTimeFactor(ctx) > 1 ? 0.5 : 1), comfort: 8 }),
    check: (ctx) => needsWorking(ctx) || napCheck(ctx),
    plan: (ctx) => [{ obj: ctx.obj.id, dur: SIM.rest.napMaxMinutes, fill: 'energy', anim: 'sleep', seat: true, sleeping: true, spots: onSeat }],
    fx: { energy: 0.24, comfort: 0.2 },
  },
  relax_in_bed: {
    est: 30, anim: 'sleep', ages: ALL, category: 'need', autonomous: true,
    ads: () => ({ comfort: 35, energy: 4 }), check: needsWorking,
    plan: (ctx) => [{ obj: ctx.obj.id, dur: 30, fill: 'comfort', anim: 'sit', seat: true, spots: onSeat }],
    fx: { comfort: 2.4, energy: 0.05 },
  },
  sit: {
    guests: true,
    est: 20, anim: 'sit', ages: ALL, category: 'need', autonomous: true,
    ads: (ctx) => ({ comfort: 12 + 3 * (ctx.item.comfort || 3) }), check: needsWorking,
    plan: (ctx) => [{ obj: ctx.obj.id, dur: 25, fill: 'comfort', anim: 'sit', seat: true, spots: onSeat }],
  },

  // ------------------------------------------------ fun
  watch_tv: {
    anySpot: true,
    guests: true,
    est: 60, anim: 'watch_tv', ages: ALL, category: 'fun', autonomous: true,
    ads: (ctx) => ({ fun: 32 * quality(ctx.item, 'fun', 30), comfort: 6 }), check: needsWorking,
    plan: (ctx) => {
      const c = centerOf(ctx.obj, ctx.item);
      const seat = seatsNear(ctx.world, ctx.nb, c, 7, (o, it) => facesToward(o, it, c))[0];
      if (seat) return [{ obj: seat.obj.id, spot: seat.spot.id, dur: 60, anim: 'watch_tv', seat: true, face: c, about: ctx.obj.id }];
      return [{ obj: ctx.obj.id, dur: 45, anim: 'watch_tv', spots: standSpot, standOff: 1.6 }];
    },
    fx: { fun: 0.75 },
    tick: (ctx, act, m) => {
      // watching together is a little social
      if (presentOn(ctx.world, ctx.nb.at).some((o) => o.id !== ctx.nb.id && o.action?.base === 'watch_tv' && o.action.target?.id === ctx.obj.id)) addNeed(ctx.nb, 'social', 0.25 * m);
    },
    done: (ctx) => maybeBreak(ctx.world, ctx.nb, ctx.obj, ctx.item),
  },
  play_games: {
    guests: true,
    est: 60, anim: 'computer', ages: ALL, category: 'fun', autonomous: true,
    ads: (ctx) => ({ fun: 38 * quality(ctx.item, 'fun', 35) }), check: needsWorking,
    plan: (ctx) => [computerStage(ctx, 60)], fx: { fun: 0.9 }, skill: { name: 'logic', rate: 0.25 },
    done: (ctx) => maybeBreak(ctx.world, ctx.nb, ctx.obj, ctx.item),
  },
  browse_web: {
    guests: true,
    est: 30, anim: 'computer', ages: ALL, category: 'fun', autonomous: true,
    ads: () => ({ fun: 16, social: 12 }), check: needsWorking,
    plan: (ctx) => [computerStage(ctx, 30)], fx: { fun: 0.5, social: 0.45 },
  },
  work_from_home: {
    est: 120, anim: 'computer', ages: GROWN, category: 'work', autonomous: true,
    bonus: (ctx) => 4, check: (ctx) => needsWorking(ctx) || (!ctx.nb.career ? 'need_job' : null),
    plan: (ctx) => [computerStage(ctx, 120)], fx: { fun: -0.15 },
    tick: (ctx, act, m) => {
      const c = ctx.nb.career;
      const lvl = CAREERS[c.id].levels[c.level - 1];
      act.data.pay = (act.data.pay || 0) + (lvl.pay * SIM.careers.workFromHomeShare * m) / 60;
      c.performance = Math.min(SIM.careers.promoteAt, c.performance + (4 * m) / 60);
      const main = CAREERS[c.id].main;
      practice(ctx.world, ctx.nb, main, m, 0.4);
    },
    done: (ctx, act) => payOut(ctx, act), cancel: (ctx, act) => payOut(ctx, act),
  },
  find_job: {
    offer: (obj, item) => !!item.interactions?.includes('work_from_home') || isKind(item, 'computer'),
    labelParams: (ctx) => ({ track: ctx.arg ? CAREERS[ctx.arg]?.label : null }),
    anim: 'computer', ages: GROWN, category: 'work', on: 'object|self',
    variants: (ctx) => CAREER_IDS.filter((id) => id !== ctx.nb.career?.id),
    autonomous: true,
    bonus: (ctx) => {
      const J = SIM.jobs;
      if (ctx.nb.career || ctx.nb.retired) return -100;
      return (ctx.world.households[ctx.nb.household]?.funds || 0) < J.brokeBelow ? J.lookBonusBroke : J.lookBonus;
    },
    check: (ctx) => (ctx.obj && !working(ctx.obj) ? 'broken' : ctx.nb.age === 'elder' && ctx.nb.retired ? 'retired' : null),
    plan: (ctx) => [ctx.obj ? computerStage(ctx, 20) : { here: true, dur: 20, anim: 'phone' }],
    done: (ctx) => joinCareer(ctx.world, ctx.nb.id, ctx.arg || pickCareerFor(ctx)),
  },

  read_book: {
    argIsSkill: true,
    // free will studies the skill a want asks for
    autoArgs: (world, nb) => nb.wants.map((w) => WANTS[w.id]?.skill).filter(Boolean),
    labelParams: (ctx) => ({ skill: ctx.arg, skillLabel: ctx.arg ? skillText(ctx.arg) : null }),
    anySpot: true,
    guests: true,
    est: 60, anim: 'read', ages: ALL, category: 'fun', autonomous: true,
    variants: () => [null, 'cooking', 'mechanical', 'charisma', 'logic', 'creativity', 'cleaning'],
    ads: (ctx) => (ctx.arg ? { fun: 6 } : { fun: 26 }), bonus: (ctx) => (ctx.arg ? 3 : 0), check: needsWorking,
    plan: (ctx) => {
      const c = centerOf(ctx.obj, ctx.item);
      const seat = seatsNear(ctx.world, ctx.nb, c, 9)[0];
      return [
        { obj: ctx.obj.id, dur: 1, anim: 'idle' },
        seat ? { obj: seat.obj.id, spot: seat.spot.id, dur: 60, anim: 'read', seat: true, main: true }
          : { here: true, dur: 50, anim: 'read', main: true },
      ];
    },
    fx: { fun: 0.45 },
    tick: (ctx, act, m) => { if (act.stage === act.stages.length - 1) practice(ctx.world, ctx.nb, ctx.arg || 'logic', m, ctx.arg ? 0.8 : 0.35); },
    done: (ctx) => { ctx.nb.stats.books = (ctx.nb.stats.books || 0) + 1; },
  },
  listen_music: {
    anySpot: true,
    guests: true,
    est: 45, anim: 'idle', ages: ALL, category: 'fun', autonomous: true,
    ads: (ctx) => ({ fun: 24 * quality(ctx.item, 'fun', 25), comfort: 2 }), check: needsWorking,
    plan: (ctx) => {
      const seat = seatsNear(ctx.world, ctx.nb, centerOf(ctx.obj, ctx.item), 6)[0];
      return [seat ? { obj: seat.obj.id, spot: seat.spot.id, dur: 45, anim: 'sit', seat: true }
        : { obj: ctx.obj.id, dur: 40, anim: 'idle', standOff: 1.2 }];
    },
    fx: { fun: 0.55 },
  },
  dance: {
    guests: true,
    est: 30, anim: 'dance', ages: ALL, category: 'fun', autonomous: true,
    ads: (ctx) => ({ fun: 34 * quality(ctx.item, 'fun', 25) }), check: needsWorking,
    plan: (ctx) => [{ obj: ctx.obj.id, dur: 30, anim: 'dance', standOff: 1.5 }],
    fx: { fun: 0.9, energy: -0.12, hygiene: -0.08 }, skill: { name: 'body', rate: 0.4 },
  },
  work_out: {
    est: 45, anim: 'exercise', ages: BIG, category: 'skill', autonomous: true,
    ads: (ctx) => ({ fun: hasTrait(ctx.nb, 'active') ? 18 : 4 }), bonus: () => 4, check: needsWorking,
    plan: (ctx) => [{ obj: ctx.obj.id, dur: 45, anim: 'exercise', spots: (s, it) => true }],
    fx: { fun: 0.15, energy: -0.22, hygiene: -0.3 }, skill: { name: 'body', rate: 1.1 },
    done: (ctx) => { ctx.nb.stats.workouts = (ctx.nb.stats.workouts || 0) + 1; maybeBreak(ctx.world, ctx.nb, ctx.obj, ctx.item); },
  },
  paint: {
    est: 90, anim: 'paint', ages: ALL, category: 'skill', autonomous: true,
    ads: () => ({ fun: 18 }), bonus: () => 4, check: needsWorking,
    plan: (ctx) => [{ obj: ctx.obj.id, dur: 120 - (ctx.obj.state.canvas || 0), anim: 'paint' }],
    fx: { fun: 0.4 }, skill: { name: 'creativity', rate: 1 },
    tick: (ctx, act, m) => { ctx.obj.state.canvas = Math.min(120, (ctx.obj.state.canvas || 0) + m); },
    done: (ctx) => finishPainting(ctx),
  },
  play_instrument: {
    guests: true,
    est: 45, anim: 'instrument', ages: ALL, category: 'skill', autonomous: true,
    ads: () => ({ fun: 26 }), bonus: () => 3, check: needsWorking,
    plan: (ctx) => [{ obj: ctx.obj.id, dur: 45, anim: 'instrument', seat: isKind(ctx.item, 'piano') }],
    fx: { fun: 0.6 }, skill: { name: 'creativity', rate: 0.8 },
    tick: (ctx, act, m) => {
      // listeners nearby enjoy it when the player is good
      const lvl = ctx.nb.skills.creativity;
      if (lvl >= 3) for (const o of presentOn(ctx.world, ctx.nb.at)) if (o.id !== ctx.nb.id && dist(o.pos, ctx.nb.pos) < 6) addNeed(o, 'fun', 0.05 * lvl * m);
    },
  },
  practice_speech: {
    est: 30, anim: 'talk', ages: BIG, category: 'skill', autonomous: true,
    ads: () => ({ fun: 2 }), bonus: () => 4, check: needsWorking,
    plan: (ctx) => [{ obj: ctx.obj.id, dur: 30, anim: 'talk' }], fx: { fun: -0.05 }, skill: { name: 'charisma', rate: 1 },
  },
  play_chess: {
    guests: true,
    est: 60, anim: 'think', ages: ALL, category: 'skill', autonomous: true,
    ads: (ctx) => ({ fun: 26, social: chessPartner(ctx) ? 18 : 0 }), bonus: () => 3, check: needsWorking,
    plan: (ctx) => [{ obj: ctx.obj.id, dur: 60, anim: 'think', seat: true }],
    fx: { fun: 0.5 }, skill: { name: 'logic', rate: 0.9 },
    tick: (ctx, act, m) => {
      const p = chessPartner(ctx);
      if (p) { addNeed(ctx.nb, 'social', 0.7 * m); if (ctx.nb.id < p.id) adjustRel(ctx.world, ctx.nb.id, p.id, { friendship: 0.06 * m }); }
    },
    done: (ctx) => { ctx.nb.stats.chess = (ctx.nb.stats.chess || 0) + 1; },
  },
  play_with_toys: {
    guests: true,
    est: 40, anim: 'play', ages: ['child'], category: 'fun', autonomous: true,
    ads: () => ({ fun: 40 }), check: needsWorking,
    plan: (ctx) => [{ obj: ctx.obj.id, dur: 40, anim: 'play' }], fx: { fun: 1.0 }, skill: { name: 'creativity', rate: 0.4 },
  },

  // ------------------------------------------------ chores
  empty_trash: {
    est: 4, anim: 'clean', ages: ALL, category: 'chore', autonomous: true,
    ads: (ctx) => ({ room: (ctx.obj.state.trash || 0) >= SIM.objects.trashCapacity ? 35 : 4 * (ctx.obj.state.trash || 0) }),
    check: (ctx) => ((ctx.obj.state.trash || 0) > 0 ? null : 'already_empty'),
    plan: (ctx) => [{ obj: ctx.obj.id, dur: 4, anim: 'clean' }], skill: { name: 'cleaning', rate: 0.5 },
    done: (ctx) => { ctx.obj.state.trash = 0; },
  },
  clean: {
    labelParams: (ctx) => ({ puddle: ctx.obj?.item === 'puddle' }),
    fixes: true,
    est: 10, anim: 'clean', ages: ALL, category: 'chore', autonomous: true, implicit: true,
    applies: (obj, world) => obj.item === 'puddle' || (obj.state?.dirt || 0) > SIM.objects.dirtyAt || obj.state?.dishes > 0 || (world && spoiled(world, obj)),
    ads: (ctx) => ({ room: ctx.obj.item === 'puddle' ? 40 : ctx.obj.state.dishes ? 14 * ctx.obj.state.dishes : 24 }),
    check: (ctx) => (TABLE.clean.applies(ctx.obj, ctx.world) ? null : 'already_clean'),
    plan: (ctx) => [{ obj: ctx.obj.id, dur: ctx.obj.item === 'puddle' ? 6 : ctx.obj.state.dishes ? 4 : 12, anim: 'clean', spots: standSpot }],
    skill: { name: 'cleaning', rate: 1 },
    done: (ctx) => {
      if (ctx.obj.item === 'puddle') { removeObject(ctx.world, ctx.obj.id); return; }
      if (spoiled(ctx.world, ctx.obj)) { delete ctx.obj.state.meal; addTrash(ctx.world, ctx.nb); }
      ctx.obj.state.dirt = 0;
      delete ctx.obj.state.dishes;
    },
  },
  repair: {
    fixes: true,
    est: 45, anim: 'fix', ages: BIG, category: 'chore', autonomous: true, implicit: true,
    applies: (obj) => !!obj.state?.broken && !obj.state?.fire,
    // fixing the toilet (fridge, shower) is how a bursting (hungry, grubby) person gets what they need
    ads: (ctx) => ({ room: 12, ...(servesNeed(ctx.item) ? { [servesNeed(ctx.item)]: 25 } : {}) }), bonus: (ctx) => (essential(ctx.item) ? 14 : 3) * (ctx.nb.skills.mechanical >= 2 ? 1.3 : 0.8),
    check: (ctx) => (!ctx.obj.state?.broken ? 'not_broken' : repairingIt(ctx) ? 'someone_on_it'
      : ctx.order.by === 'auto' && repairCalled(ctx) ? 'repair_coming' : null),
    plan: (ctx) => [{ obj: ctx.obj.id, dur: Math.round(SIM.objects.repairBaseMinutes / (1 + ctx.nb.skills.mechanical * 0.25)), anim: 'fix', spots: standSpot }],
    skill: { name: 'mechanical', rate: 1.2 },
    tick: (ctx, act, m) => {
      if (isKind(ctx.item, 'electronics') && ctx.nb.skills.mechanical < 3 && !act.data.zapped && chance(ctx.world, (SIM.objects.shockChanceLowSkill / 30) * m)) {
        act.data.zapped = true;
        addMoodlet(ctx.world, ctx.nb, 'shocked');
        addNeed(ctx.nb, 'energy', -10);
        emit(ctx.world, 'shock', ctx.nb.id, { item: ctx.item.name || ctx.item.id });
        act.abort = 'shocked';
      }
    },
    done: (ctx) => { ctx.obj.state.broken = false; emit(ctx.world, 'repaired', ctx.nb.id, { obj: ctx.obj.id, item: ctx.item.name || ctx.item.id }); },
  },
  extinguish: {
    fixes: true, takeover: (obj) => !!obj.state?.fire,
    anim: 'clean', ages: BIG, category: 'chore', autonomous: true, implicit: true, urgent: true,
    applies: (obj) => !!obj.state?.fire,
    bonus: () => 400,
    check: (ctx) => (ctx.obj.state?.fire ? null : 'no_fire'),
    plan: (ctx) => [{ obj: ctx.obj.id, dur: SIM.cooking.extinguishMinutes, anim: 'clean', run: true, spots: standSpot }],
    done: (ctx) => {
      if (!ctx.obj.state.fire) return;
      delete ctx.obj.state.fire;
      ctx.obj.state.broken = true;
      ctx.obj.state.dirt = 100;
      ctx.nb.stats.fires = (ctx.nb.stats.fires || 0) + 1;
      emit(ctx.world, 'fire_out', ctx.nb.id, { obj: ctx.obj.id });
    },
  },

  // ------------------------------------------------ babies and kids
  put_baby_to_sleep: {
    anim: 'idle', ages: BIG, category: 'care', autonomous: true,
    ads: (ctx) => { const b = babyIn(ctx); return b ? { energy: 0, care: (100 - b.needs.energy) * 0.7 } : {}; },
    check: (ctx) => { const b = babyIn(ctx); return !b ? 'no_baby' : b.action?.sleeping ? 'already_asleep' : b.needs.energy > 80 ? 'not_sleepy' : null; },
    plan: (ctx) => [{ obj: ctx.obj.id, dur: 5, anim: 'idle', spots: standSpot }],
    done: (ctx) => { const b = babyIn(ctx); if (b) babySleep(ctx.world, b); },
  },
  feed_baby: careDef('Feed', 'hunger', 10, 7, 'eat'),
  change_diaper: careDef('Change', 'hygiene', 5, 16, 'clean'),
  play_with_baby: careDef('Play with', 'fun', 15, 4.5, 'play', { social: 3 }),
  do_homework: {
    est: 45, anim: 'read', ages: ['child', 'teen'], category: 'skill', autonomous: true, on: 'self',
    bonus: (ctx) => (hourOf(ctx.world.t) >= 15 ? 16 : 6), ads: () => ({ fun: -4 }),
    check: (ctx) => (!ctx.nb.school ? 'no_school' : !ctx.nb.school.homework ? 'no_homework' : ctx.nb.school.homeworkDone ? 'already_done' : null),
    plan: (ctx) => {
      const seat = seatsNear(ctx.world, ctx.nb, ctx.nb.pos, 12, (o, it) => isKind(it, 'chair') || isKind(it, 'sofa'))[0];
      return [seat ? { obj: seat.obj.id, spot: seat.spot.id, dur: SIM.school.homeworkMinutes, anim: 'read', seat: true }
        : { here: true, dur: SIM.school.homeworkMinutes, anim: 'read' }];
    },
    fx: { fun: -0.1 }, skill: { name: 'logic', rate: 0.5 },
    done: (ctx) => { ctx.nb.school.homeworkDone = true; },
  },

  // ------------------------------------------------ phone (target self)
  call_friend: {
    est: 20, anim: 'phone', ages: ALL, category: 'phone', on: 'self', autonomous: true,
    variants: (ctx) => callable(ctx).slice(0, 8).map((r) => r.other),
    ads: () => ({ social: 26 }),
    check: (ctx) => (!ctx.arg && !callable(ctx).length ? 'nobody_to_call' : ctx.arg && ctx.world.neighbors[ctx.arg]?.deceased ? 'gone' : null),
    resolveArg: (ctx) => ctx.arg || callable(ctx)[0]?.other,
    plan: () => [{ here: true, dur: 20, anim: 'phone' }],
    fx: { social: 1.1, fun: 0.2 },
    done: (ctx) => {
      const other = ctx.world.neighbors[ctx.arg];
      if (other) { adjustRel(ctx.world, ctx.nb.id, other.id, { friendship: 5 }); addNeed(other, 'social', 15); }
    },
  },
  order_pizza: {
    cost: () => SIM.cooking.pizzaCost,
    est: 55, anim: 'phone', ages: BIG, category: 'phone', on: 'self', autonomous: true,
    ads: () => ({ hunger: 30 }),
    bonus: (ctx) => (foodWaiting(ctx) ? -100 : -4),
    check: (ctx) => (ctx.world.pending.some((p) => p.kind === 'pizza' && p.lot === ctx.nb.at) ? 'pizza_coming' : (ctx.world.households[ctx.nb.household]?.funds ?? 0) < SIM.cooking.pizzaCost ? 'cant_afford' : null),
    plan: () => [{ here: true, dur: 3, anim: 'phone' }],
    done: (ctx) => {
      if (!spend(ctx.world, ctx.nb.household, SIM.cooking.pizzaCost)) return;
      ctx.world.pending.push({ at: ctx.world.t + SIM.cooking.pizzaArrivesIn, kind: 'pizza', lot: ctx.nb.at, by: ctx.nb.id });
      emit(ctx.world, 'pizza', ctx.nb.id, { minutes: SIM.cooking.pizzaArrivesIn }, 'pizza_ordered');
    },
  },
  invite_over: {
    est: 5, anim: 'phone', ages: BIG, category: 'phone', on: 'self', autonomous: true,
    variants: (ctx) => callable(ctx).filter((r) => canVisit(ctx.world, r.other)).slice(0, 8).map((r) => r.other),
    ads: () => ({ social: 30 }), bonus: () => -2,
    check: (ctx) => (ctx.nb.at !== ctx.nb.lot ? 'only_home' : !ctx.arg && !callable(ctx).some((r) => canVisit(ctx.world, r.other)) ? 'nobody_free' : ctx.arg && !canVisit(ctx.world, ctx.arg) ? 'busy_now' : null),
    resolveArg: (ctx) => ctx.arg || callable(ctx).find((r) => canVisit(ctx.world, r.other))?.other,
    plan: () => [{ here: true, dur: 5, anim: 'phone' }],
    fx: { social: 0.6 },
    done: (ctx) => scheduleVisit(ctx.world, ctx.arg, ctx.nb.at, { inviter: ctx.nb.id }),
  },
  pay_bills: {
    cost: (ctx) => ctx.world.households[ctx.nb.household]?.bills || 0,
    noRefuse: true, anim: 'phone', ages: GROWN, category: 'chore', on: 'self', autonomous: true,
    bonus: (ctx) => { const hh = ctx.world.households[ctx.nb.household]; return hh?.bills > 0 ? (ctx.world.t > (hh.billsDue ?? Infinity) - 720 ? 30 : 6) : -100; },
    check: (ctx) => {
      const hh = ctx.world.households[ctx.nb.household];
      return !hh?.bills ? 'no_bills' : hh.funds < hh.bills ? 'cant_afford' : null;
    },
    plan: () => [{ here: true, dur: 5, anim: 'phone' }],
    done: (ctx) => payBillsNow(ctx.world, ctx.nb),
  },
  call_repair: {
    cost: () => SIM.objects.repairCost,
    anim: 'phone', ages: GROWN, category: 'phone', on: 'self', autonomous: true,
    bonus: (ctx) => (ctx.nb.skills.mechanical < 2 && brokenOn(ctx).some((b) => essential(b.item)) ? 10 : -100),
    check: (ctx) => (!brokenOn(ctx).length ? 'nothing_broken' : repairCalled(ctx) ? 'repair_coming'
      : brokenOn(ctx).every((b) => repairingIt({ ...ctx, obj: b.obj })) ? 'someone_on_it'
        : (ctx.world.households[ctx.nb.household]?.funds ?? 0) < SIM.objects.repairCost ? 'cant_afford' : null),
    plan: () => [{ here: true, dur: 4, anim: 'phone' }],
    done: (ctx) => {
      if (!spend(ctx.world, ctx.nb.household, SIM.objects.repairCost)) return;
      ctx.world.pending.push({ at: ctx.world.t + SIM.objects.repairServiceMinutes, kind: 'repair', lot: ctx.nb.at, by: ctx.nb.id });
      emit(ctx.world, 'repair', ctx.nb.id, { cost: SIM.objects.repairCost }, 'repair_called');
    },
  },
  quit_job: {
    anim: 'phone', ages: GROWN, category: 'phone', on: 'self', player: true,
    check: (ctx) => (!ctx.nb.career ? 'no_job' : null), plan: () => [{ here: true, dur: 3, anim: 'phone' }],
    done: (ctx) => quitCareer(ctx.world, ctx.nb.id),
  },

};

// Night: between someone's bedtime and wake hour, free will only does what can not wait (the toilet, a bite,
// a baby, a fire) and goes back to bed; everything else scores SIM.rest.nightPenalty lower.
function nightly(id, def) {
  if (!def.autonomous || SIM_NIGHT_OK.has(id)) return def;
  const bonus = def.bonus;
  return { ...def, bonus: (ctx) => (bonus ? bonus(ctx) : 0) - (isNight(ctx.world, ctx.nb) ? SIM.rest.nightPenalty : 0) };
}
const SIM_NIGHT_OK = new Set(['sleep', 'use_toilet', 'grab_snack', 'have_quick_meal', 'grab_plate', 'eat', 'wash_hands', 'extinguish',
  'clean', 'repair', 'call_repair', 'feed_baby', 'change_diaper', 'put_baby_to_sleep', 'play_with_baby', 'pay_bills']);
export const INTERACTIONS = Object.fromEntries(Object.entries(TABLE).map(([id, def]) => [id, nightly(id, def)]));


// ---------------------------------------------------------------- helpers used above

function careDef(verb, need, dur, perMin, anim, extra = {}) {
  return {
    anim, ages: BIG, category: 'care', on: 'neighbor', autonomous: true,
    applies: (other) => other.age === 'baby',
    ads: (ctx) => ({ care: ctx.other ? (100 - ctx.other.needs[need]) * 0.75 : 0 }),
    check: (ctx) => (!ctx.other || ctx.other.age !== 'baby' ? 'only_babies' : ctx.other.action?.sleeping ? 'sleeping' : ctx.other.needs[need] > 92 ? 'no_need_care' : null),
    plan: (ctx) => [{ neighbor: ctx.other.id, dur: dur, anim, fill: null }],
    tick: (ctx, act, m) => {
      if (!ctx.other) return;
      addNeed(ctx.other, need, perMin * m);
      for (const [n, v] of Object.entries(extra)) addNeed(ctx.other, n, v * m);
      addNeed(ctx.nb, 'social', 0.4 * m);
      if (need === 'fun') addNeed(ctx.nb, 'fun', 0.5 * m);
    },
    done: (ctx) => { if (ctx.other) adjustRel(ctx.world, ctx.nb.id, ctx.other.id, { friendship: 2 }); },
  };
}

function babyIn(ctx) {
  // babies live at their crib: the one sleeping-ready baby whose crib this is (or any baby on the lot)
  const babies = presentOn(ctx.world, ctx.nb.at).filter((n) => n.age === 'baby');
  return babies.find((b) => b.crib === ctx.obj?.id) || babies.find((b) => !b.action?.sleeping) || null;
}


// the hours someone should be in bed: from their bedtime to their wake hour (shifted by night owl / early bird)
function isNight(world, nb) {
  const R = SIM.rest;
  const h = (hourOf(world.t) - traitFlag(nb, 'sleepShift', 0) + 24) % 24;
  const bed = R.bedtime[nb.age] ?? R.bedtime.adult, wake = R.wakeHour[nb.age] ?? R.wakeHour.adult;
  return h >= bed || h < wake;
}

function napCheck(ctx) {
  const { nb, world } = ctx;
  if (nb.needs.energy > 90) return 'not_tired';
  if (ctx.order.by !== 'auto') return null;
  if (nb.needs.energy > SIM.autonomy.napBelow) return 'not_tired';
  if (isNight(world, nb)) return 'sleep_instead';
  if ((nb.recent?.nap || 0) > SIM.rest.napAgainAfterRecent) return 'not_tired';
  return null;
}

const repairingIt = (ctx) => presentOn(ctx.world, ctx.nb.at).some((o) => o.id !== ctx.nb.id && o.action?.base === 'repair' && o.action.target?.id === ctx.obj?.id);
const repairCalled = (ctx) => ctx.world.pending.some((p) => p.kind === 'repair' && p.lot === ctx.nb.at);

function computerStage(ctx, dur) {
  // sit at the desk chair in front of the computer if there is one
  const c = centerOf(ctx.obj, ctx.item);
  const seat = seatsNear(ctx.world, ctx.nb, c, 1.6, (o, it) => isKind(it, 'chair'))[0];
  if (seat) return { obj: seat.obj.id, spot: seat.spot.id, dur, anim: 'computer', seat: true, face: c, about: ctx.obj.id };
  return { obj: ctx.obj.id, dur, anim: 'computer' };
}

function facesToward(o, item, c) {
  // a seat faces the point if its front direction is within ~70 degrees of the direction to the point
  const sc = centerOf(o, item);
  const th = ((o.rot || 0) % 4) * Math.PI / 2;
  const fx = Math.sin(th), fz = Math.cos(th);
  const dx = c.x - sc.x, dz = c.z - sc.z;
  const len = Math.hypot(dx, dz) || 1;
  return (fx * dx + fz * dz) / len > 0.35;
}

function chessPartner(ctx) {
  return presentOn(ctx.world, ctx.nb.at).find((o) => o.id !== ctx.nb.id && o.action?.base === 'play_chess' && o.action.target?.id === ctx.obj?.id && o.action.phase === 'do') || null;
}

function sleepTimeFactor(ctx) {
  const A = SIM.autonomy;
  if (isNight(ctx.world, ctx.nb)) return A.sleepNightBoost;
  return ctx.nb.needs.energy < 25 ? 1 : A.sleepDayDamp;
}

function wakeUp(ctx, act) {
  const { nb, world } = ctx;
  const N = SIM.needs, R = SIM.rest;
  if ((nb.needs.bladder < R.wakeForNeedBelow || nb.needs.hunger < R.wakeForNeedBelow) && nb.needs.energy > 25) return true;
  // alarm: work or school soon
  const shift = nextShift(world, nb);
  if (shift && shift.start - world.t <= SIM.careers.wakeBeforeMinutes && shift.start > world.t && nb.needs.energy >= 40) return true;
  // at night they stay in bed even when rested: no cooking at 2 am, no chatting at 5
  if (isNight(world, nb)) return false;
  if (nb.needs.energy >= N.fullAt) return true;
  // in the morning they get up once rested enough
  return nb.needs.energy >= R.morningWakeEnergy;
}

function cookTick(ctx, act, m) {
  const { world, nb } = ctx;
  const st = act.stages[act.stage];
  if (!st.stove || act.stage !== act.stages.length - 1) return;
  const stove = world.objects[st.obj];
  if (!stove || stove.state.fire) return;
  const skill = nb.skills.cooking;
  const p = SIM.cooking.fireChancePerMinute * Math.pow(1 - skill / 10, 2) * traitFlag(nb, 'fireMul', 1) * m;
  if (chance(world, p)) startFire(world, nb, stove);
}

export function startFire(world, nb, obj) {
  obj.state.fire = { since: world.t, by: nb?.id || null };
  const item = itemOf(world, obj);
  emit(world, 'fire', nb?.id, { obj: obj.id, lot: obj.lot, item: item?.name || item?.id });
  if (nb?.action) nb.action.abort = 'fire';
  for (const o of presentOn(world, obj.lot)) {
    if (dist(o.pos, centerOf(obj, item)) < 9) addMoodlet(world, o, 'scared');
    if (o.action && !o.action.sleeping && o.action.base !== 'extinguish' && o.age !== 'baby') o.action.abort = 'fire';
  }
}

function serveMeal(ctx, act) {
  const { world, nb } = ctx;
  const st = act.stages[act.stages.length - 1];
  const at = world.objects[st.obj];
  if (!at || at.state.fire) return;
  const skill = nb.skills.cooking;
  let q = (act.data.cold ? 0.42 : 0.45) + skill * 0.05 + traitFlag(nb, 'qualityBonus', 0) + (rand(world) - 0.5) * 0.2;
  if (!act.data.cold && skill < 2 && chance(world, 0.18 * (2 - skill) / 2)) { q = 0.25; emit(world, 'burnt', nb.id); }
  q = clamp(q, 0.2, 1);
  // put it on a free nearby counter (or where it was made)
  const surface = nearest(world, nb, (o, it) => (isKind(it, 'counter') || isKind(it, 'dining_table')) && !o.state.meal, { from: centerOf(at, itemOf(world, at)), maxDist: 4 })?.obj || at;
  const name = pick(world, act.data.cold ? textList('MEALS').cold : textList('MEALS').hot);
  surface.state.meal = { servings: act.data.servings || 2, quality: q, t: world.t, by: nb.id, name };
  if (st.stove) dirty(at, SIM.objects.dirtPerUse.appliances);
  addTrash(world, nb);
  nb.stats.meals = (nb.stats.meals || 0) + 1;
  noteDeed(world, nb, { type: 'do', id: 'cook_meal' });
  emit(world, 'meal', nb.id, { obj: surface.id, quality: q, meal: name, servings: act.data.servings || 2 });
  if (nb.needs.hunger < 85) chainOrder(world, nb, 'grab_plate', { kind: 'object', id: surface.id }, act.by);
}

export function spoiled(world, obj) { return !!obj.state?.meal && world.t - obj.state.meal.t > SIM.cooking.mealSpoilsAfter; }

// a served meal is waiting somewhere on the lot
function foodWaiting(ctx) {
  if (objectsOn(ctx.world, ctx.nb.at).some((o) => o.state?.meal?.servings > 0 && ctx.world.t - o.state.meal.t < SIM.cooking.mealSpoilsAfter)) return true;
  if (ctx.world.pending.some((p) => p.kind === 'pizza' && p.lot === ctx.nb.at)) return true;
  // someone else is already cooking
  return presentOn(ctx.world, ctx.nb.at).some((n) => n.id !== ctx.nb.id && n.household === ctx.nb.household && ['cook_meal', 'prep_food'].includes(n.action?.base));
}
function familyHungry(ctx) {
  return householdHere(ctx.world, ctx.nb).some((n) => n.id !== ctx.nb.id && n.needs.hunger < 55 && n.age !== 'baby');
}

function finishPainting(ctx) {
  const { world, nb } = ctx;
  if ((ctx.obj.state.canvas || 0) < 119) return;
  ctx.obj.state.canvas = 0;
  const M = SIM.money;
  const value = Math.round((M.paintingBase + M.paintingPerSkill * nb.skills.creativity) * (0.75 + rand(world) * 0.5) * (nb.age === 'child' ? 0.4 : 1));
  earn(world, nb.household, value, nb.id);
  nb.stats.paintings = (nb.stats.paintings || 0) + 1;
  addMoodlet(world, nb, 'sold_painting');
  noteDeed(world, nb, { type: 'earn', amount: value });
  emit(world, 'painting', nb.id, { amount: value });
}

function payOut(ctx, act) {
  const pay = Math.round(act.data.pay || 0);
  if (pay > 0) {
    earn(ctx.world, ctx.nb.household, pay, ctx.nb.id);
    noteDeed(ctx.world, ctx.nb, { type: 'earn', amount: pay });
    emit(ctx.world, 'pay', ctx.nb.id, { amount: pay, home: true }, 'pay_home');
  }
  act.data.pay = 0;
}


function dishesOnLot(world, nb) {
  let n = 0;
  for (const o of objectsOn(world, nb.at)) n += o.state?.dishes || 0;
  return n;
}

const ESSENTIAL = ['toilet', 'shower', 'bathtub', 'fridge', 'stove', 'sink'];
function essential(item) { return ESSENTIAL.some((k) => isKind(item, k)); }
const SERVES = [['toilet', 'bladder'], ['fridge', 'hunger'], ['stove', 'hunger'], ['shower', 'hygiene'], ['bathtub', 'hygiene']];
function servesNeed(item) { return SERVES.find(([k]) => isKind(item, k))?.[1] || null; }
function brokenOn(ctx) { return all(ctx.world, ctx.nb, (o) => !!o.state?.broken); }

function callable(ctx) {
  return relationshipsOf(ctx.world, ctx.nb.id)
    .filter((r) => {
      const o = ctx.world.neighbors[r.other];
      return o && !o.deceased && o.household !== ctx.nb.household && o.age !== 'baby' && r.friendship >= 5;
    });
}


function pickCareerFor(ctx) {
  const nb = ctx.nb;
  let best = CAREER_IDS[0], bestV = -1;
  for (const id of CAREER_IDS) {
    const c = CAREERS[id];
    const v = (nb.skills[c.main] || 0) * 2 + (nb.skills[c.side] || 0) + rand(ctx.world) * 2;
    if (v > bestV) { bestV = v; best = id; }
  }
  return best;
}
