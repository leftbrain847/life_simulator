// What a thought bubble shows and what colour a name tag's mood dot is. Pure: tested in node.

/** Icons for what a Neighbor is doing (interaction ids first, then anim words). */
export const DOING = {
  cook_meal: '🍳', prep_food: '🔪', grab_snack: '🍎', have_quick_meal: '🥪', order_pizza: '🍕', eat: '🍽️', wash_dishes: '🧽', wash_hands: '🧼',
  use_toilet: '🚻', take_shower: '🚿', take_bath: '🛁', sleep: '💤', nap: '💤', relax_in_bed: '🛏️', sit: '🛋️',
  watch_tv: '📺', play_games: '🎮', browse_web: '💻', work_from_home: '💼', read_book: '📖', listen_music: '🎵', dance: '💃',
  work_out: '💪', paint: '🎨', play_instrument: '🎸', practice_speech: '🗣️', play_chess: '♟️', put_baby_to_sleep: '🍼', play_with_toys: '🧸',
  empty_trash: '🗑️', clean: '🧹', repair: '🔧', call_friend: '📱', invite_over: '📨',
  greet: '👋', chat: '💬', joke: '😄', compliment: '🌟', deep_talk: '💭', hug: '🤗', flirt: '😊', kiss: '💋', propose: '💍', insult: '💢',
  argue: '💢', apologize: '🙏', tickle: '😆', dance_together: '💃', say_goodbye: '👋', ask_to_move_in: '🏡', try_for_baby: '👶',
  // anim words
  idle: null, walk: null, run: null, talk: '💬', laugh: '😄', wave: '👋', cry: '😢', phone: '📱', think: '💭', read: '📖', computer: '💻',
  exercise: '💪', fix: '🔧', play: '🧸', instrument: '🎸', shower: '🚿', bath: '🛁', toilet: '🚻',
};
/** Icons for what a Neighbor wants (their lowest need, when it is low). */
export const WANT = { hunger: '🍔', energy: '😴', bladder: '🚻', hygiene: '🧼', fun: '🎲', social: '💬', comfort: '🛋️', room: '🪴' };
export const ICONS = { wantBelow: 35 };

/** The icon over a Neighbor: what they are doing, else what they badly want, else nothing. */
export function iconFor(n) {
  const a = n?.action;
  if (a) {
    if (a.interaction && DOING[a.interaction] !== undefined && DOING[a.interaction]) return DOING[a.interaction];
    if (a.anim && DOING[a.anim]) return DOING[a.anim];
  }
  let low = null, v = ICONS.wantBelow;
  for (const [k, x] of Object.entries(n?.needs || {})) if (WANT[k] && x < v) { v = x; low = k; }
  return low ? WANT[low] : null;
}

/** A mood (-100..100) as a colour: red, amber, green. */
export function moodColor(mood = 0) {
  const m = Math.max(-100, Math.min(100, mood || 0)) / 100;
  const stops = [[-1, [226, 85, 85]], [0, [240, 190, 70]], [1, [86, 200, 120]]];
  const i = m < 0 ? 0 : 1, [a, ca] = stops[i], [b, cb] = stops[i + 1], t = (m - a) / (b - a);
  return `#${ca.map((c, k) => Math.round(c + (cb[k] - c) * t).toString(16).padStart(2, '0')).join('')}`;
}
