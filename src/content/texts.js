// Every player-facing sentence and label the simulation produces. The engine (world_builder household) only emits event kinds
// with plain parameters; these templates turn them into words. h = helpers: h.name(id) full name, h.first(id).
// A different game poured into the same mechanism replaces this file.

const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const SHORT_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const days = (d) => (d.length === 5 && d[0] === 0 ? 'Mon-Fri' : d.map((x) => SHORT_DAYS[x]).join(' '));


export const EVENT_TEXT = {
  cant: (p, h) => `${h.name(p.who)} can not ${String(p.action).toLowerCase()}: ${p.reason}.`,
  job: (p, h) => `${h.name(p.who)} got a job as ${p.title} (${p.track}): ${money(p.pay)}/hour, ${days(p.days)} ${p.start}:00 for ${p.hours} hours.`,
  quit_job: (p, h) => `${h.name(p.who)} quit the job as ${p.title}.`,
  carpool: (p, h) => `${p.kind === 'work' ? 'The carpool' : 'The school bus'} comes for ${h.first(p.who)} at ${p.start}:00.`,
  missed: (p, h) => `${h.name(p.who)} missed ${p.kind} today.`,
  pay: (p, h) => `${h.name(p.who)} came home from work and earned ${money(p.amount)}.`,
  pay_home: (p, h) => `${h.name(p.who)} earned ${money(p.amount)} working from home.`,
  promotion: (p, h) => `${h.name(p.who)} was promoted to ${p.title}! Now ${money(p.pay)}/hour, plus a ${money(p.bonus)} bonus.`,
  career_needs: (p, h) => `${h.name(p.who)} is ready for a promotion but needs: ${p.missing.join(', ')}.`,
  demotion: (p, h) => `${h.name(p.who)} was demoted to ${p.title}.`,
  fired: (p, h) => `${h.name(p.who)} lost the job. Time to look for a new one.`,
  grades: (p, h) => `${h.name(p.who)} brought home a report card: ${p.grade}.`,
  retired: (p, h) => `${h.name(p.who)} retired from ${p.track} with a pension of ${money(p.pension)} a day.`,
  bills: (p) => `Bills arrived for the ${p.household} household: ${money(p.amount)}${p.owed > p.amount ? ` (${money(p.owed)} owed in all)` : ''}.`,
  bills_paid: (p, h) => `${h.name(p.who)} paid the bills (${money(p.amount)}).`,
  repo: (p) => `The repo crew took the ${p.item} to cover ${money(p.amount)} in unpaid bills.`,
  passed_out: (p, h) => `${h.name(p.who)} passed out from exhaustion!`,
  accident: (p, h) => `${h.name(p.who)} could not hold it and had an accident.`,
  starving: (p, h) => `${h.name(p.who)} is starving! Get them something to eat.`,
  broken: (p) => `The ${p.item} broke. It needs a repair.`,
  shock: (p, h) => `${h.name(p.who)} got a nasty shock fixing the ${p.item}.`,
  repaired: (p, h) => `${h.name(p.who)} repaired the ${p.item}.`,
  repair_called: (p) => `A repair service is on the way (${money(p.cost)}).`,
  repair_done: (p) => `The repair service fixed ${plural(p.count, 'thing')}.`,
  fire: (p) => `Fire! The ${p.item} is burning!`,
  fire_out: (p, h) => `${h.name(p.who)} put out the fire!`,
  burnt: (p, h) => `${h.name(p.who)} burnt the food. Oops.`,
  meal: (p, h) => `${h.name(p.who)} made ${p.meal} (${p.servings} servings).`,
  pizza_ordered: (p, h) => `${h.name(p.who)} ordered a pizza. It will arrive in about ${p.minutes} minutes.`,
  pizza_here: () => 'The pizza is here!',
  pizza_nowhere: () => 'The pizza arrived but there was nowhere to put it.',
  painting: (p, h) => `${h.name(p.who)} finished a painting and sold it for ${money(p.amount)}.`,
  birthday: (p, h) => `Happy birthday! ${h.name(p.who)} grew up into ${p.age === 'adult' || p.age === 'elder' ? 'an' : 'a'} ${STAGE_LABELS[p.age]}.`,
  passed: (p, h) => `${h.name(p.who)} passed away peacefully, after a long and full life.`,
  household_merged: (p) => `The ${p.from} household moved in with the ${p.to}s, bringing ${money(p.funds)}.`,
  moved_in: (p, h) => `${h.name(p.who)} moved in with the ${p.household} household.`,
  pregnant: (p, h) => `${h.name(p.who)} is expecting a baby!`,
  adopting: (p, h) => `${h.first(p.who)} and ${h.first(p.with)} are adopting a baby! The baby arrives in ${plural(p.days, 'day')}.`,
  baby: (p, h) => `Welcome, baby ${h.name(p.who)}! ${p.parents.map(h.first).join(' and ')} have a new ${p.gender === 'f' ? 'daughter' : p.gender === 'm' ? 'son' : 'child'}.`,
  crib: (p, h) => `Baby ${h.first(p.who)} needs a crib.`,
  baby_needs: (p, h) => `Baby ${h.first(p.who)} is crying: ${p.needs.join(', ')}.`,
  friend: (p, h) => `${h.name(p.who)} and ${h.name(p.with)} are now ${p.label === 'friend' ? 'friends' : p.label + 's'}.`,
  enemy: (p, h) => `${h.name(p.who)} and ${h.name(p.with)} can not stand each other.`,
  romance: (p, h) => `${h.name(p.who)} and ${h.name(p.with)} have a crush on each other.`,
  skill: (p, h) => `${h.name(p.who)} reached ${p.skillLabel} ${p.level}.`,
  rejected: (p, h) => `${h.first(p.with)} turned down ${h.first(p.who)}'s ${String(p.social).toLowerCase()}.`,
  kiss: (p, h) => `${h.first(p.who)} and ${h.first(p.with)} shared their first kiss.`,
  partner: (p, h) => `${h.name(p.who)} and ${h.name(p.with)} are now a couple!`,
  engaged: (p, h) => `${h.name(p.who)} proposed to ${h.name(p.with)}, who said yes! They are engaged.`,
  married: (p, h) => `${h.name(p.who)} and ${h.name(p.with)} got married!`,
  try_baby: (p, h) => `${h.first(p.who)} and ${h.first(p.with)} tried for a baby. Maybe next time.`,
  jealous: (p, h) => `${h.first(p.who)} saw ${h.first(p.with)} getting romantic with ${h.first(p.third)} and is furious!`,
  invite: (p, h) => `${h.name(p.with)} is coming over.`,
  visitor: (p, h) => (p.invited ? `${h.name(p.who)} came over.` : `${h.name(p.who)} is walking by.`),
  visitor_leaves: (p, h) => `${h.name(p.who)} is heading home.`,
  want: (p, h) => `${h.name(p.who)}: "${p.goal}" done! +${p.points} points`,
  milestone: (p, h) => `${h.name(p.who)} reached a life milestone: ${p.goal}. +${p.points} points`,
  wish: (p, h) => `${h.name(p.who)} achieved a lifetime wish: ${p.goal}!`,
  reward: (p, h) => `${h.name(p.who)} got ${p.label}.`,
};

// labels for interactions (static or from parameters)
export const ACTION_LABELS = {
  grab_snack: 'Grab a Snack', have_quick_meal: 'Have a Quick Meal', cook_meal: 'Cook a Meal', prep_food: 'Make a Salad',
  grab_plate: (p) => `Grab a Plate of ${p.meal || 'Food'}`, eat: 'Eat', wash_hands: 'Wash Hands', wash_dishes: 'Wash the Dishes',
  use_toilet: 'Use the Toilet', take_shower: 'Take a Shower', take_bath: 'Take a Bath', sleep: 'Sleep', nap: 'Nap',
  relax_in_bed: 'Relax', sit: 'Sit', watch_tv: 'Watch TV', play_games: 'Play Games', browse_web: 'Browse the Web',
  work_from_home: 'Work from Home', find_job: (p) => (p.track ? `Find a Job: ${p.track}` : 'Find a Job'),
  read_book: (p) => (p.skill ? `Study ${p.skillLabel}` : 'Read a Book'), listen_music: 'Listen to Music', dance: 'Dance',
  work_out: 'Work Out', paint: 'Paint', play_instrument: 'Play Music', practice_speech: 'Practice a Speech',
  play_chess: 'Play Chess', play_with_toys: 'Play with Toys', empty_trash: 'Take Out the Trash',
  clean: (p) => (p.puddle ? 'Mop Up' : 'Clean'), repair: 'Repair', extinguish: 'Put Out the Fire',
  put_baby_to_sleep: 'Put Baby to Sleep', feed_baby: (p) => `Feed ${p.first || 'Baby'}`, change_diaper: (p) => `Change ${p.first || 'Baby'}`,
  play_with_baby: (p) => `Play with ${p.first || 'Baby'}`, do_homework: 'Do Homework',
  call_friend: (p) => `Call ${p.name || 'a Friend'}`, order_pizza: 'Order Pizza', invite_over: (p) => `Invite ${p.name || 'a Friend'} Over`,
  pay_bills: 'Pay the Bills', call_repair: 'Call a Repair Service', quit_job: 'Quit Job', go_here: 'Go Here',
  idle: 'Idle', wander: 'Wander', panic: 'Panic', pass_out: 'Passed Out', respond: (p) => `Talking with ${p.first || 'someone'}`,
  leave_lot: (p) => (p.then === 'work' ? 'Go to Work' : p.then === 'school' ? 'Go to School' : p.then === 'home' ? 'Go Home' : 'Leave'),
  baby_sleep: 'Sleeping', baby_cry: 'Crying',
};

export const MEALS = {
  hot: ['Pasta', 'Stir Fry', 'Stew', 'Tacos', 'Curry', 'Roast Vegetables', 'Pancakes'],
  cold: ['Garden Salad', 'Fruit Bowl', 'Cold Noodles'],
  quick: 'Sandwich',
  delivery: 'Pizza',
};

export const STATUS = { work: 'At work', school: 'At school', away: 'Away', deceased: 'Resting in peace' };

export const SKILL_LABELS = {
  cooking: 'Cooking', mechanical: 'Mechanical', charisma: 'Charisma', body: 'Body', logic: 'Logic', creativity: 'Creativity', cleaning: 'Cleaning',
};

export const NEED_LABELS = {
  hunger: 'Hunger', energy: 'Energy', bladder: 'Bladder', hygiene: 'Hygiene', fun: 'Fun', social: 'Social', comfort: 'Comfort', room: 'Room',
};

export const MOOD_LABELS = { elated: 'Elated', happy: 'Happy', fine: 'Fine', uneasy: 'Uneasy', sad: 'Unhappy', miserable: 'Miserable' };

export const STAGE_LABELS = { baby: 'baby', child: 'child', teen: 'teenager', adult: 'adult', elder: 'elder' };

// reason codes (the engine's and this game's interactions) in words: greyed-out menu entries and "can not" notes
export const REASONS = {
  // engine
  unknown_action: 'Unknown action', too_young: 'Too young', wrong_age: 'Not for this age', gone: 'Gone', not_here: 'Not here',
  not_available: 'Not available', unknown_neighbor: 'Unknown neighbor', baby: 'Babies can not do that', queue_full: 'Queue is full',
  too_unhappy: 'Too unhappy right now', cannot_now: 'Can not do that now', no_route: 'Can not get there', sleeping: 'Sleeping',
  busy: 'Busy', busy_talking: 'Busy talking', not_possible: 'Not possible', already_met: 'Already know each other',
  not_close: 'Not close enough', no_need: 'No need', not_enough_romance: 'Not enough romance', no_grudge: 'Nothing to apologize for',
  not_appropriate: 'Not appropriate', need_partner: 'Must be partners first', need_engaged: 'Must be engaged',
  live_together: 'Already live together', need_close: 'Must be partners or best friends', household_full: 'Household is full',
  only_home: 'Only at home', need_live_together: 'Must live together', need_adults: 'Both must be adults',
  expecting: 'Already expecting', not_guest: 'Not a guest', unknown_reward: 'Unknown reward', have_it: 'Already has it',
  need_points: 'Not enough points',
  // this game's interactions
  cant_afford: 'Can not afford it', cant_afford_groceries: 'Can not afford groceries', has_plate: 'Already has a plate',
  not_tired: 'Not tired', no_dishes: 'No dirty dishes', broken: 'Broken', on_fire: 'On fire!', retired: 'Retired',
  pizza_coming: 'Pizza is on its way', only_babies: 'Only for babies', nothing_broken: 'Nothing is broken', not_sleepy: 'Not sleepy',
  not_hungry: 'Not hungry', not_broken: 'Not broken', nobody_free: 'Nobody free to invite', no_school: 'No school', no_job: 'No job',
  no_homework: 'No homework', no_free_stove: 'No free stove or counter', no_food: 'No food here', no_fire: 'No fire',
  no_bills: 'No bills due', no_baby: 'No baby here', need_fridge: 'Needs a working fridge', need_stove: 'Needs a stove or counter',
  need_plate: 'Needs a plate of food', need_job: 'Needs a job', nobody_to_call: 'Knows nobody to call', no_need_care: 'Does not need it',
  busy_now: 'Busy right now', repair_coming: 'Already on the way', already_empty: 'Already empty', already_done: 'Already done',
  already_clean: 'Already clean', already_asleep: 'Already asleep', someone_on_it: 'Someone is already on it',
  sleep_instead: 'Time for bed',
};
