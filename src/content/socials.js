// Social interactions (neighbor -> neighbor). The sim reads:
//   label, anim (actor), reply (target anim), category (friendly|funny|romantic|mean|family|special)
//   friendship / romance: deltas when accepted;  rejectFriendship / rejectRomance: when declined
//   minFriendship / maxFriendship / minRomance: availability gates;  needs: flag requirements (see sim/socials.js)
//   romantic: true -> both must be romance-eligible;  autonomous: free will may pick it
//   accept: base acceptance override;  always: never declined
//   moodlets: { actor, target, actorReject, targetReject }
//   social: multiplier on social need gain;  fun: fun gained per minute
//   minutes: duration override
//   engine hooks: introduces (the stranger greeting), smallTalk, closeness, romanceStep (can make partners),
//   forgives + autoWeight, effect: kiss|engage|marry|move_in|conceive|send_home

export const SOCIALS = {
  greet: {
    introduces: true, label: 'Say Hello', anim: 'wave', reply: 'wave', category: 'friendly', friendship: 3, rejectFriendship: -1,
    maxKnown: true, autonomous: true, accept: 0.9, minutes: 2, social: 0.8,
  },
  chat: {
    smallTalk: true, label: 'Chat', anim: 'talk', reply: 'talk', category: 'friendly', friendship: 4, rejectFriendship: -2,
    autonomous: true, accept: 0.8, moodlets: { actor: 'good_chat', target: 'good_chat' },
  },
  joke: {
    label: 'Tell a Joke', anim: 'laugh', reply: 'laugh', category: 'funny', friendship: 5, rejectFriendship: -3,
    minFriendship: 0, autonomous: true, fun: 1.2, moodlets: { actor: 'laughing', target: 'laughing' },
  },
  compliment: {
    label: 'Compliment', anim: 'talk', reply: 'laugh', category: 'friendly', friendship: 6, rejectFriendship: -3,
    minFriendship: 5, autonomous: true, accept: 0.75,
  },
  deep_talk: {
    closeness: true, label: 'Deep Conversation', anim: 'talk', reply: 'talk', category: 'friendly', friendship: 9, rejectFriendship: -4,
    minFriendship: 22, autonomous: true, minutes: 12, social: 1.3, moodlets: { actor: 'good_chat', target: 'good_chat' },
  },
  hug: {
    closeness: true, label: 'Hug', anim: 'hug', reply: 'hug', category: 'friendly', friendship: 7, rejectFriendship: -6,
    minFriendship: 28, autonomous: true, minutes: 3, moodlets: { actor: 'hugged', target: 'hugged', actorReject: 'embarrassed' },
  },
  tickle: {
    label: 'Tickle', anim: 'play', reply: 'laugh', category: 'funny', friendship: 5, rejectFriendship: -5,
    minFriendship: 30, autonomous: true, fun: 1.5, minutes: 3, moodlets: { target: 'tickled', actor: 'laughing' },
  },
  dance_together: {
    label: 'Dance Together', anim: 'dance', reply: 'dance', category: 'funny', friendship: 7, romance: 2, rejectFriendship: -3,
    minFriendship: 15, autonomous: true, fun: 1.4, minutes: 10, moodlets: { actor: 'danced', target: 'danced' },
  },
  flirt: {
    romanceStep: true, label: 'Flirt', anim: 'laugh', reply: 'laugh', category: 'romantic', friendship: 2, romance: 8,
    rejectFriendship: -4, rejectRomance: -4, minFriendship: 12, romantic: true, autonomous: true, accept: 0.5,
    moodlets: { actor: 'flirty', target: 'flirty', actorReject: 'rejected' },
  },
  kiss: {
    romanceStep: true, effect: 'kiss', label: 'Kiss', anim: 'kiss', reply: 'kiss', category: 'romantic', friendship: 4, romance: 12,
    rejectFriendship: -8, rejectRomance: -10, minFriendship: 25, minRomance: 28, romantic: true, autonomous: true,
    accept: 0.5, minutes: 3, moodlets: { actor: 'in_love', target: 'in_love', actorReject: 'rejected' },
  },
  propose: {
    effect: 'engage', label: 'Propose', anim: 'kiss', reply: 'laugh', category: 'special', friendship: 10, romance: 10,
    rejectFriendship: -15, rejectRomance: -20, minFriendship: 55, minRomance: 65, romantic: true, needs: 'partner',
    accept: 0.45, minutes: 4, moodlets: { actor: 'engaged', target: 'engaged', actorReject: 'heartbroken' },
  },
  get_married: {
    effect: 'marry', label: 'Get Married', anim: 'kiss', reply: 'kiss', category: 'special', friendship: 12, romance: 12,
    rejectFriendship: -10, rejectRomance: -10, romantic: true, needs: 'engaged', accept: 0.85, minutes: 20,
    moodlets: { actor: 'just_married', target: 'just_married', actorReject: 'heartbroken' },
  },
  ask_to_move_in: {
    effect: 'move_in', label: 'Ask to Move In', anim: 'talk', reply: 'talk', category: 'special', friendship: 5, romance: 3,
    rejectFriendship: -5, minFriendship: 50, needs: 'close', accept: 0.55, minutes: 4,
    moodlets: { actor: 'moved_in', target: 'moved_in', actorReject: 'rejected' },
  },
  try_for_baby: {
    effect: 'conceive', label: 'Try for Baby', anim: 'kiss', reply: 'kiss', category: 'special', friendship: 4, romance: 6,
    rejectFriendship: -4, rejectRomance: -4, romantic: true, needs: 'couple_home', accept: 0.8, minutes: 30,
    moodlets: { actor: 'in_love', target: 'in_love' },
  },
  insult: {
    label: 'Insult', anim: 'argue', reply: 'cry', category: 'mean', friendship: -12, rejectFriendship: -8,
    autonomous: true, always: true, social: 0.3, moodlets: { target: 'hurt', actor: 'guilty' },
  },
  argue: {
    label: 'Argue', anim: 'argue', reply: 'argue', category: 'mean', friendship: -10, romance: -4,
    autonomous: true, always: true, social: 0.4, minutes: 8, moodlets: { target: 'angry', actor: 'angry' },
  },
  apologize: {
    forgives: true, autoWeight: 0.8, label: 'Apologize', anim: 'talk', reply: 'talk', category: 'friendly', friendship: 9, rejectFriendship: -2,
    needsGrudge: true, autonomous: true, accept: 0.7, moodlets: { actor: 'forgiven', target: 'forgiven' },
  },
  say_goodbye: {
    effect: 'send_home', label: 'Say Goodbye', anim: 'wave', reply: 'wave', category: 'friendly', friendship: 1, always: true,
    needs: 'visitor', minutes: 2, social: 0.4,
  },
};

export const SOCIAL_IDS = Object.keys(SOCIALS);
