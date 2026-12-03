// Aspirations, wants and rewards. Pure data; world_builder's engine/household/wants.js evaluates the goal and deed shapes:
// Goals (checked against the current state):
//   { type: 'skill', skill, level } · { type: 'skills', level, count } (count skills at level+)
//   { type: 'funds', amount } · { type: 'friends', count } · { type: 'rel', label } (has any relationship with label)
//   { type: 'children', count } · { type: 'career', level } · { type: 'stat', stat, count }
// Want deeds (matched against what just happened):
//   { type: 'do', id } finish interaction id · { type: 'social', id } accepted social · { type: 'skill_up', skill? }
//   { type: 'new_friend' } · { type: 'meet' } · { type: 'earn', amount } · { type: 'promotion' } · { type: 'rel', label }

export const ASPIRATIONS = {
  family: {
    label: 'Family', desc: 'Build a big, loving household.', skill: 'cooking',
    milestones: [
      { text: 'Fall in love', goal: { type: 'rel', label: 'partner' }, points: 400 },
      { text: 'Get married', goal: { type: 'rel', label: 'married' }, points: 700 },
      { text: 'Have a child', goal: { type: 'children', count: 1 }, points: 900 },
      { text: 'Reach Cooking 4', goal: { type: 'skill', skill: 'cooking', level: 4 }, points: 500 },
      { text: 'Raise three children', goal: { type: 'children', count: 3 }, points: 1500 },
    ],
    wishes: [
      { id: 'big_family', text: 'Raise four children', goal: { type: 'children', count: 4 } },
      { id: 'family_chef', text: 'Reach Cooking 8', goal: { type: 'skill', skill: 'cooking', level: 8 } },
    ],
    wants: ['hug_family', 'cook_meal', 'play_with_baby', 'deep_talk', 'tickle', 'kiss', 'get_partner', 'skill_cooking'],
  },
  fortune: {
    label: 'Fortune', desc: 'Make money and climb the ladder.', skill: 'logic',
    milestones: [
      { text: 'Have $25,000', goal: { type: 'funds', amount: 25000 }, points: 400 },
      { text: 'Reach career level 4', goal: { type: 'career', level: 4 }, points: 700 },
      { text: 'Have $50,000', goal: { type: 'funds', amount: 50000 }, points: 900 },
      { text: 'Reach career level 7', goal: { type: 'career', level: 7 }, points: 1200 },
    ],
    wishes: [
      { id: 'top_job', text: 'Reach the top of a career', goal: { type: 'career', level: 10 } },
      { id: 'hundred_k', text: 'Have $100,000', goal: { type: 'funds', amount: 100000 } },
    ],
    wants: ['work_from_home', 'earn_500', 'get_promoted', 'skill_logic', 'skill_charisma', 'practice_speech', 'pay_bills'],
  },
  knowledge: {
    label: 'Knowledge', desc: 'Learn everything there is to know.', skill: 'logic',
    milestones: [
      { text: 'Reach Logic 3', goal: { type: 'skill', skill: 'logic', level: 3 }, points: 400 },
      { text: 'Read 10 books', goal: { type: 'stat', stat: 'books', count: 10 }, points: 600 },
      { text: 'Reach 3 skills at level 4', goal: { type: 'skills', level: 4, count: 3 }, points: 900 },
      { text: 'Reach Logic 7', goal: { type: 'skill', skill: 'logic', level: 7 }, points: 1200 },
    ],
    wishes: [
      { id: 'polymath', text: 'Reach 5 skills at level 7', goal: { type: 'skills', level: 7, count: 5 } },
      { id: 'grandmaster', text: 'Reach Logic 10', goal: { type: 'skill', skill: 'logic', level: 10 } },
    ],
    wants: ['read_book', 'play_chess', 'skill_logic', 'skill_any', 'browse_web', 'deep_talk'],
  },
  romance: {
    label: 'Romance', desc: 'Live for love.', skill: 'charisma',
    milestones: [
      { text: 'First kiss', goal: { type: 'stat', stat: 'kisses', count: 1 }, points: 400 },
      { text: 'Find a partner', goal: { type: 'rel', label: 'partner' }, points: 600 },
      { text: 'Reach Charisma 4', goal: { type: 'skill', skill: 'charisma', level: 4 }, points: 600 },
      { text: 'Kiss 20 times', goal: { type: 'stat', stat: 'kisses', count: 20 }, points: 900 },
    ],
    wishes: [
      { id: 'soulmate', text: 'Get married', goal: { type: 'rel', label: 'married' } },
      { id: 'charmer', text: 'Reach Charisma 8', goal: { type: 'skill', skill: 'charisma', level: 8 } },
    ],
    wants: ['flirt', 'kiss', 'dance_together', 'compliment', 'meet_new', 'get_partner', 'skill_charisma'],
  },
  popularity: {
    label: 'Popularity', desc: 'Be everyone\'s friend.', skill: 'charisma',
    milestones: [
      { text: 'Make 2 friends', goal: { type: 'friends', count: 2 }, points: 400 },
      { text: 'Make 4 friends', goal: { type: 'friends', count: 4 }, points: 700 },
      { text: 'Have a best friend', goal: { type: 'rel', label: 'best friend' }, points: 800 },
      { text: 'Make 7 friends', goal: { type: 'friends', count: 7 }, points: 1200 },
    ],
    wishes: [
      { id: 'social_star', text: 'Make 10 friends', goal: { type: 'friends', count: 10 } },
      { id: 'silver_tongue', text: 'Reach Charisma 8', goal: { type: 'skill', skill: 'charisma', level: 8 } },
    ],
    wants: ['meet_new', 'new_friend', 'joke', 'chat', 'invite_over', 'call_friend', 'dance_together', 'skill_charisma'],
  },
  creativity: {
    label: 'Creativity', desc: 'Make art that moves people.', skill: 'creativity',
    milestones: [
      { text: 'Reach Creativity 3', goal: { type: 'skill', skill: 'creativity', level: 3 }, points: 400 },
      { text: 'Finish 3 paintings', goal: { type: 'stat', stat: 'paintings', count: 3 }, points: 600 },
      { text: 'Reach Creativity 6', goal: { type: 'skill', skill: 'creativity', level: 6 }, points: 900 },
      { text: 'Finish 12 paintings', goal: { type: 'stat', stat: 'paintings', count: 12 }, points: 1200 },
    ],
    wishes: [
      { id: 'master_artist', text: 'Reach Creativity 10', goal: { type: 'skill', skill: 'creativity', level: 10 } },
      { id: 'prolific', text: 'Finish 30 paintings', goal: { type: 'stat', stat: 'paintings', count: 30 } },
    ],
    wants: ['paint', 'play_instrument', 'listen_music', 'skill_creativity', 'cook_meal'],
  },
  athletics: {
    label: 'Athletics', desc: 'Peak body, peak life.', skill: 'body',
    milestones: [
      { text: 'Reach Body 3', goal: { type: 'skill', skill: 'body', level: 3 }, points: 400 },
      { text: 'Work out 10 times', goal: { type: 'stat', stat: 'workouts', count: 10 }, points: 600 },
      { text: 'Reach Body 6', goal: { type: 'skill', skill: 'body', level: 6 }, points: 900 },
      { text: 'Work out 40 times', goal: { type: 'stat', stat: 'workouts', count: 40 }, points: 1200 },
    ],
    wishes: [
      { id: 'peak_form', text: 'Reach Body 10', goal: { type: 'skill', skill: 'body', level: 10 } },
      { id: 'sports_icon', text: 'Reach the top of Athletics', goal: { type: 'career', level: 10 } },
    ],
    wants: ['work_out', 'dance', 'skill_body', 'take_shower', 'chat'],
  },
};

export const ASPIRATION_IDS = Object.keys(ASPIRATIONS);

// Want templates. `deed` is matched against what the neighbor just did. Skill wants pick the next level when rolled.
export const WANTS = {
  cook_meal: { text: 'Cook a meal', deed: { type: 'do', id: 'cook_meal' }, points: 150, ages: ['teen', 'adult', 'elder'] },
  read_book: { text: 'Read a book', deed: { type: 'do', id: 'read_book' }, points: 100 },
  play_chess: { text: 'Play chess', deed: { type: 'do', id: 'play_chess' }, points: 150 },
  browse_web: { text: 'Browse the web', deed: { type: 'do', id: 'browse_web' }, points: 75 },
  paint: { text: 'Paint a picture', deed: { type: 'do', id: 'paint' }, points: 200, ages: ['teen', 'adult', 'elder'] },
  play_instrument: { text: 'Play an instrument', deed: { type: 'do', id: 'play_instrument' }, points: 150 },
  listen_music: { text: 'Listen to music', deed: { type: 'do', id: 'listen_music' }, points: 75 },
  work_out: { text: 'Work out', deed: { type: 'do', id: 'work_out' }, points: 150, ages: ['teen', 'adult', 'elder'] },
  dance: { text: 'Dance', deed: { type: 'do', id: 'dance' }, points: 100 },
  take_shower: { text: 'Take a shower', deed: { type: 'do', id: 'take_shower' }, points: 50 },
  watch_tv: { text: 'Watch TV', deed: { type: 'do', id: 'watch_tv' }, points: 50 },
  work_from_home: { text: 'Work from home', deed: { type: 'do', id: 'work_from_home' }, points: 200, needsCareer: true },
  practice_speech: { text: 'Practice a speech', deed: { type: 'do', id: 'practice_speech' }, points: 150, ages: ['teen', 'adult', 'elder'] },
  pay_bills: { text: 'Pay the bills', deed: { type: 'do', id: 'pay_bills' }, points: 100, needsBills: true, ages: ['adult', 'elder'] },
  clean: { text: 'Clean something', deed: { type: 'do', id: 'clean' }, points: 75 },
  invite_over: { text: 'Invite a friend over', deed: { type: 'do', id: 'invite_over' }, points: 200, ages: ['teen', 'adult', 'elder'] },
  call_friend: { text: 'Call a friend', deed: { type: 'do', id: 'call_friend' }, points: 100 },
  play_with_baby: { text: 'Play with the baby', deed: { type: 'do', id: 'play_with_baby' }, points: 250, needsBaby: true },
  chat: { text: 'Have a chat', deed: { type: 'social', id: 'chat' }, points: 75 },
  joke: { text: 'Tell a joke', deed: { type: 'social', id: 'joke' }, points: 100 },
  compliment: { text: 'Pay someone a compliment', deed: { type: 'social', id: 'compliment' }, points: 100 },
  deep_talk: { text: 'Have a deep conversation', deed: { type: 'social', id: 'deep_talk' }, points: 150 },
  tickle: { text: 'Tickle someone', deed: { type: 'social', id: 'tickle' }, points: 100 },
  hug_family: { text: 'Hug someone', deed: { type: 'social', id: 'hug' }, points: 150 },
  dance_together: { text: 'Dance with someone', deed: { type: 'social', id: 'dance_together' }, points: 150 },
  flirt: { text: 'Flirt with someone', deed: { type: 'social', id: 'flirt' }, points: 150, romantic: true },
  kiss: { text: 'Share a kiss', deed: { type: 'social', id: 'kiss' }, points: 250, romantic: true },
  meet_new: { text: 'Meet someone new', deed: { type: 'meet' }, points: 150 },
  new_friend: { text: 'Make a new friend', deed: { type: 'new_friend' }, points: 300 },
  get_partner: { text: 'Fall in love', deed: { type: 'rel', label: 'partner' }, points: 500, romantic: true },
  earn_500: { text: 'Earn $500', deed: { type: 'earn', amount: 500 }, points: 200, ages: ['teen', 'adult', 'elder'] },
  get_promoted: { text: 'Get a promotion', deed: { type: 'promotion' }, points: 400, needsCareer: true },
  skill_cooking: { skill: 'cooking', text: 'Reach Cooking {level}', deed: { type: 'skill_up', skill: 'cooking' }, points: 250 },
  skill_logic: { skill: 'logic', text: 'Reach Logic {level}', deed: { type: 'skill_up', skill: 'logic' }, points: 250 },
  skill_charisma: { skill: 'charisma', text: 'Reach Charisma {level}', deed: { type: 'skill_up', skill: 'charisma' }, points: 250 },
  skill_creativity: { skill: 'creativity', text: 'Reach Creativity {level}', deed: { type: 'skill_up', skill: 'creativity' }, points: 250 },
  skill_body: { skill: 'body', text: 'Reach Body {level}', deed: { type: 'skill_up', skill: 'body' }, points: 250 },
  skill_any: { text: 'Learn a new skill level', deed: { type: 'skill_up' }, points: 200 },
};

// Trait -> extra want ids mixed into the pool
export const TRAIT_WANTS = {
  neat: ['clean'], bookworm: ['read_book'], active: ['work_out'], lazy: ['watch_tv'], foodie: ['cook_meal'],
  creative: ['paint'], genius: ['play_chess'], romantic: ['flirt', 'kiss'], outgoing: ['invite_over', 'meet_new'],
  family_oriented: ['hug_family', 'play_with_baby'], ambitious: ['get_promoted', 'work_from_home'],
  goofball: ['joke', 'tickle'], music_lover: ['listen_music', 'play_instrument'], kind: ['compliment'],
  loner: ['read_book', 'browse_web'], cheerful: ['joke'], gloomy: ['listen_music'],
};

// Reward points buy perks (kept on neighbor.perks) or one-shot gifts.
export const REWARDS = {
  steel_bladder: { label: 'Steel Bladder', desc: 'Bladder fills half as fast.', cost: 2400, perk: { decay: { bladder: 0.5 } } },
  iron_stomach: { label: 'Iron Stomach', desc: 'Hunger drops a quarter slower.', cost: 2400, perk: { decay: { hunger: 0.75 } } },
  night_light: { label: 'Second Wind', desc: 'Energy lasts a fifth longer.', cost: 3000, perk: { decay: { energy: 0.8 } } },
  quick_learner: { label: 'Quick Learner', desc: 'Every skill grows 25% faster.', cost: 3600, perk: { skillMul: 1.25 } },
  social_butterfly: { label: 'Social Butterfly', desc: 'Others are more open to you.', cost: 3000, perk: { accept: 0.1 } },
  fresh_scent: { label: 'Fresh Scent', desc: 'Hygiene drops a third slower.', cost: 1800, perk: { decay: { hygiene: 0.66 } } },
  money_gift: { label: 'Windfall', desc: 'A gift of $2,500 for the household.', cost: 2000, gift: { funds: 2500 } },
  mood_lift: { label: 'Inspiration', desc: 'Feel inspired for six hours.', cost: 800, gift: { moodlet: 'inspired' } },
};
