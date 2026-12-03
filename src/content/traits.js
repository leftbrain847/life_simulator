// Personality traits. Each trait changes need decay, what free will likes, skill learning and social outcomes.
// Pure data; the sim reads these fields:
//   decay:    need -> multiplier on that need's decay
//   likes:    interaction or social id -> multiplier on how attractive free will finds it (and on fun gained)
//   skillMul: skill -> learning speed multiplier
//   social:   { accept: +- acceptance chance others have... when THIS neighbor is the target,
//               friendshipMul, romanceMul, meanMul (how much mean socials hurt/flow) }
//   mood:     constant mood offset
//   moodlets: interaction id -> moodlet id given when the interaction finishes
//   mess:     multiplier on how much mess hurts this neighbor's room need
//   flags:    special behaviour keys the sim checks (clumsy, nightOwl, earlyBird, ...)

export const TRAITS = {
  neat: {
    label: 'Neat', desc: 'Keeps things tidy and feels it when they are not.',
    decay: { hygiene: 1.1 }, likes: { clean: 2.4, wash_dishes: 2.2, empty_trash: 2.2, take_shower: 1.2, wash_hands: 1.5 },
    skillMul: { cleaning: 1.5 }, mess: 2, moodlets: { clean: 'satisfied_tidy', wash_dishes: 'satisfied_tidy' },
    conflicts: ['slob'],
  },
  slob: {
    label: 'Slob', desc: 'Mess? What mess?',
    decay: { hygiene: 0.85 }, likes: { clean: 0.25, wash_dishes: 0.3, empty_trash: 0.3, take_shower: 0.8 },
    skillMul: { cleaning: 0.7 }, mess: 0.3, conflicts: ['neat'],
  },
  cheerful: {
    label: 'Cheerful', desc: 'Sees the bright side and lifts the room.',
    mood: 7, social: { accept: 0.06 }, likes: { joke: 1.3, compliment: 1.3 }, conflicts: ['gloomy'],
  },
  gloomy: {
    label: 'Gloomy', desc: 'Prone to grey days, but feels things deeply.',
    mood: -6, likes: { listen_music: 1.3, read_book: 1.2, paint: 1.2, deep_talk: 1.5 }, conflicts: ['cheerful'],
  },
  bookworm: {
    label: 'Bookworm', desc: 'Never far from a good book.',
    likes: { read_book: 2.4 }, skillMul: { logic: 1.2 }, moodlets: { read_book: 'absorbed' },
  },
  active: {
    label: 'Active', desc: 'Restless without a workout.',
    decay: { energy: 0.92, fun: 1.1 }, likes: { work_out: 2.4, dance: 1.6, nap: 0.6, watch_tv: 0.75, relax_in_bed: 0.6 },
    skillMul: { body: 1.5 }, moodlets: { work_out: 'energized' }, conflicts: ['lazy'],
  },
  lazy: {
    label: 'Lazy', desc: 'The couch is a lifestyle.',
    decay: { energy: 1.18 }, likes: { watch_tv: 1.5, nap: 1.9, relax_in_bed: 1.9, sit: 1.4, work_out: 0.4, clean: 0.6, wash_dishes: 0.6 },
    skillMul: { body: 0.7 }, conflicts: ['active'],
  },
  foodie: {
    label: 'Foodie', desc: 'Lives for a great meal.',
    decay: { hunger: 1.12 }, likes: { cook_meal: 1.9, prep_food: 1.5, grab_snack: 1.4, order_pizza: 1.4 },
    skillMul: { cooking: 1.5 }, flags: { mealMoodletMul: 1.5 },
  },
  creative: {
    label: 'Creative', desc: 'Has to make things.',
    likes: { paint: 2.2, play_instrument: 1.7, play_with_toys: 1.4 }, skillMul: { creativity: 1.5 },
    moodlets: { paint: 'inspired' },
  },
  genius: {
    label: 'Genius', desc: 'Puzzles, chess and big ideas.',
    likes: { play_chess: 2.2, browse_web: 1.3, read_book: 1.3, play_games: 1.2 }, skillMul: { logic: 1.5 },
  },
  romantic: {
    label: 'Romantic', desc: 'Always looking for a spark.',
    decay: { social: 1.1 }, likes: { flirt: 2, kiss: 1.8, hug: 1.3, listen_music: 1.2, dance_together: 1.6 },
    social: { romanceMul: 1.3 }, flags: { romanceLean: true },
  },
  loner: {
    label: 'Loner', desc: 'Company is nice, in small doses.',
    decay: { social: 0.6 }, likes: { social: 0.55, read_book: 1.3, play_games: 1.3, paint: 1.2, invite_over: 0.4, call_friend: 0.6 },
    social: { accept: -0.06 }, conflicts: ['outgoing'],
  },
  outgoing: {
    label: 'Outgoing', desc: 'Never met a stranger.',
    decay: { social: 1.35 }, likes: { social: 1.5, invite_over: 1.8, call_friend: 1.6, dance_together: 1.5, greet: 1.5 },
    social: { accept: 0.08 }, skillMul: { charisma: 1.3 }, conflicts: ['loner'],
  },
  family_oriented: {
    label: 'Family-Oriented', desc: 'Home is where the heart is.',
    likes: { feed_baby: 2, play_with_baby: 2.2, change_diaper: 1.6, put_baby_to_sleep: 1.8, tickle: 1.5, hug: 1.3 },
    social: { familyMul: 1.4 },
  },
  ambitious: {
    label: 'Ambitious', desc: 'Climbing, always climbing.',
    likes: { work_from_home: 1.8, practice_speech: 1.5, read_book: 1.2, skill: 1.3, pay_bills: 1.5 },
    flags: { perfBonus: 6 },
  },
  hot_headed: {
    label: 'Hot-Headed', desc: 'Quick to anger, quick to forget.',
    likes: { argue: 2, insult: 1.4, work_out: 1.2 }, social: { meanMul: 1.3, accept: -0.03 }, flags: { meanLean: true },
    conflicts: ['kind'],
  },
  goofball: {
    label: 'Goofball', desc: 'Can not resist a joke.',
    decay: { fun: 1.1 }, likes: { joke: 2.2, tickle: 1.6, play_games: 1.3, watch_tv: 1.2, play_with_toys: 1.4 },
    social: { accept: 0.03 }, moodlets: { joke: 'laughing' }, flags: { idleLaugh: 0.3 }, conflicts: ['snob'],
  },
  snob: {
    label: 'Snob', desc: 'Only the finer things, please.',
    likes: { play_chess: 1.4, paint: 1.2, grab_snack: 0.6, have_quick_meal: 0.5, play_games: 0.7, joke: 0.6 },
    social: { accept: -0.05 }, flags: { qualitySense: 1.6 }, conflicts: ['goofball'],
  },
  kind: {
    label: 'Kind', desc: 'Goes out of the way for others.',
    likes: { compliment: 2, hug: 1.6, apologize: 2, insult: 0.05, argue: 0.2 }, social: { friendshipMul: 1.15, accept: 0.04 },
    flags: { forgiveMul: 1.75 }, conflicts: ['mean', 'hot_headed'],
  },
  mean: {
    label: 'Mean', desc: 'Enjoys a little cruelty.',
    likes: { insult: 2, argue: 1.4, compliment: 0.4, hug: 0.5 }, social: { accept: -0.06, meanMul: 1.2 },
    moodlets: { insult: 'smug' }, flags: { meanLean: true }, conflicts: ['kind'],
  },
  clumsy: {
    label: 'Clumsy', desc: 'Things just... happen.',
    flags: { breakMul: 1.8, fireMul: 1.6, accidentMul: 1.4 }, likes: { joke: 1.2 },
  },
  perfectionist: {
    label: 'Perfectionist', desc: 'Good is not good enough.',
    skillMul: { cooking: 1.1, creativity: 1.1, mechanical: 1.1, cleaning: 1.2 }, likes: { clean: 1.3, paint: 1.2, skill: 1.15 },
    flags: { qualityBonus: 0.1 },
  },
  night_owl: {
    label: 'Night Owl', desc: 'Comes alive after dark.',
    flags: { sleepShift: 2 }, conflicts: ['early_bird'],
  },
  early_bird: {
    label: 'Early Bird', desc: 'Up with the sun.',
    flags: { sleepShift: -2 }, conflicts: ['night_owl'],
  },
  music_lover: {
    label: 'Music Lover', desc: 'Life has a soundtrack.',
    likes: { listen_music: 2.3, dance: 1.7, play_instrument: 1.7, dance_together: 1.4 }, skillMul: { creativity: 1.2 },
    moodlets: { listen_music: 'grooving', play_instrument: 'grooving' },
  },
};

export const TRAIT_IDS = Object.keys(TRAITS);
export const MAX_TRAITS = 3;

// true if the set has no conflicting pair
export function traitsCompatible(ids) {
  for (const a of ids) for (const b of TRAITS[a]?.conflicts || []) if (ids.includes(b)) return false;
  return true;
}

// pick n compatible traits with a passed rng () -> [0,1)
export function randomTraits(rng, n = MAX_TRAITS) {
  const out = [];
  let guard = 0;
  while (out.length < n && guard++ < 200) {
    const t = TRAIT_IDS[Math.floor(rng() * TRAIT_IDS.length)];
    if (!out.includes(t) && traitsCompatible([...out, t])) out.push(t);
  }
  return out;
}
