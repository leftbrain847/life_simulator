// Moodlets: timed buffs and debuffs. amount is added to mood while active; minutes is the default length
// (0 = held while a condition lasts: the sim re-adds those each check). good/bad decides the UI colour.

const H = 60;
export const MOODLETS = {
  // need-driven (held while the need is low or high)
  hungry: { label: 'Hungry', text: 'Stomach is rumbling.', amount: -10, minutes: 0 },
  starving: { label: 'Starving', text: 'Needs food right now!', amount: -30, minutes: 0 },
  sleepy: { label: 'Sleepy', text: 'Eyelids are heavy.', amount: -8, minutes: 0 },
  exhausted: { label: 'Exhausted', text: 'About to drop.', amount: -22, minutes: 0 },
  bursting: { label: 'Bursting', text: 'Really needs the bathroom.', amount: -16, minutes: 0 },
  smelly: { label: 'Smelly', text: 'Others can tell. A shower would help.', amount: -12, minutes: 0 },
  bored: { label: 'Bored', text: 'Nothing fun has happened in ages.', amount: -12, minutes: 0 },
  lonely: { label: 'Lonely', text: 'Could really use some company.', amount: -14, minutes: 0 },
  uncomfortable: { label: 'Uncomfortable', text: 'Aching for a comfy seat.', amount: -8, minutes: 0 },
  dreary_room: { label: 'Dreary Surroundings', text: 'This place is a mess or just bare.', amount: -9, minutes: 0 },
  lovely_room: { label: 'Lovely Surroundings', text: 'What a nice place to be.', amount: 8, minutes: 0 },
  baby_crying: { label: 'Baby Crying', text: 'The baby needs someone.', amount: -10, minutes: 0 },
  expecting: { label: 'Expecting', text: 'A baby is on the way!', amount: 12, minutes: 0 },
  bills_overdue: { label: 'Overdue Bills', text: 'The bills will not pay themselves.', amount: -8, minutes: 0 },

  // sleep and body
  well_rested: { label: 'Well Rested', text: 'A good night of sleep.', amount: 12, minutes: 8 * H },
  slept_badly: { label: 'Slept Badly', text: 'That was not a real bed.', amount: -8, minutes: 4 * H },
  passed_out: { label: 'Passed Out', text: 'Woke up on the floor. Ouch.', amount: -16, minutes: 6 * H },
  embarrassed: { label: 'Embarrassed', text: 'Had an accident. Mortifying.', amount: -20, minutes: 5 * H },
  refreshed: { label: 'Refreshed', text: 'Squeaky clean.', amount: 8, minutes: 3 * H },
  relaxed: { label: 'Relaxed', text: 'A long soak works wonders.', amount: 10, minutes: 4 * H },
  energized: { label: 'Energized', text: 'That workout felt great.', amount: 10, minutes: 4 * H },

  // food
  great_meal: { label: 'Great Meal', text: 'That was delicious.', amount: 14, minutes: 5 * H },
  good_meal: { label: 'Good Meal', text: 'A nice home-cooked meal.', amount: 6, minutes: 4 * H },
  bad_meal: { label: 'Bad Meal', text: 'That was... edible. Barely.', amount: -8, minutes: 3 * H },
  pizza_night: { label: 'Pizza Night', text: 'Nothing beats a hot pizza.', amount: 8, minutes: 3 * H },

  // fun and skills
  absorbed: { label: 'Absorbed', text: 'Lost in a good book.', amount: 8, minutes: 3 * H },
  grooving: { label: 'Grooving', text: 'Music makes everything better.', amount: 8, minutes: 3 * H },
  inspired: { label: 'Inspired', text: 'The ideas are flowing.', amount: 12, minutes: 6 * H },
  satisfied_tidy: { label: 'Neat and Tidy', text: 'Everything in its place.', amount: 8, minutes: 4 * H },
  skill_up: { label: 'Getting Better', text: 'Practice is paying off.', amount: 8, minutes: 4 * H },
  sold_painting: { label: 'Sold a Painting', text: 'Someone paid for my art!', amount: 12, minutes: 8 * H },
  disgusted: { label: 'Disgusted', text: 'This place is gross.', amount: -10, minutes: 2 * H },

  // social
  good_chat: { label: 'Good Conversation', text: 'Nice to talk to someone.', amount: 6, minutes: 3 * H },
  laughing: { label: 'Laughing', text: 'That was hilarious.', amount: 9, minutes: 2 * H },
  hugged: { label: 'Warm Hug', text: 'Felt cared for.', amount: 8, minutes: 3 * H },
  tickled: { label: 'Tickled', text: 'Could not stop giggling.', amount: 8, minutes: 2 * H },
  flirty: { label: 'Flirty', text: 'There was a spark.', amount: 10, minutes: 4 * H },
  in_love: { label: 'In Love', text: 'Head over heels.', amount: 20, minutes: 12 * H },
  first_kiss: { label: 'First Kiss', text: 'A kiss to remember.', amount: 18, minutes: 24 * H },
  new_friend: { label: 'New Friend', text: 'Made a new friend.', amount: 10, minutes: 8 * H },
  rejected: { label: 'Rejected', text: 'That did not go as planned.', amount: -15, minutes: 6 * H },
  heartbroken: { label: 'Heartbroken', text: 'The answer was no.', amount: -28, minutes: 2 * 24 * H },
  angry: { label: 'Angry', text: 'Still fuming after that fight.', amount: -15, minutes: 4 * H },
  hurt: { label: 'Hurt', text: 'Those words stung.', amount: -12, minutes: 4 * H },
  smug: { label: 'Smug', text: 'Got them good.', amount: 6, minutes: 2 * H },
  guilty: { label: 'Guilty', text: 'Should not have said that.', amount: -6, minutes: 3 * H },
  forgiven: { label: 'Forgiven', text: 'Glad that is behind us.', amount: 8, minutes: 4 * H },
  danced: { label: 'Danced Together', text: 'Moves in sync.', amount: 9, minutes: 3 * H },
  engaged: { label: 'Engaged', text: 'Said yes!', amount: 28, minutes: 2 * 24 * H },
  just_married: { label: 'Just Married', text: 'Happily ever after starts now.', amount: 35, minutes: 3 * 24 * H },
  moved_in: { label: 'Moved In', text: 'A new home, together.', amount: 14, minutes: 24 * H },

  // life
  birthday: { label: 'Birthday', text: 'Another year older!', amount: 18, minutes: 24 * H },
  new_baby: { label: 'New Baby', text: 'Welcome to the family.', amount: 30, minutes: 2 * 24 * H },
  grieving: { label: 'Grieving', text: 'Missing someone dearly.', amount: -24, minutes: 3 * 24 * H },
  scared: { label: 'Scared', text: 'That fire was terrifying.', amount: -20, minutes: 3 * H },
  shocked: { label: 'Shocked', text: 'Bzzt. Should call a professional next time.', amount: -12, minutes: 3 * H },

  // work, school, aspirations
  promoted: { label: 'Promoted', text: 'Hard work pays off.', amount: 25, minutes: 24 * H },
  demoted: { label: 'Demoted', text: 'A rough patch at work.', amount: -20, minutes: 24 * H },
  hired: { label: 'New Job', text: 'Starting a new career!', amount: 12, minutes: 12 * H },
  proud_grades: { label: 'Great Grades', text: 'Top of the class.', amount: 12, minutes: 24 * H },
  bad_grades: { label: 'Bad Grades', text: 'That report card was rough.', amount: -10, minutes: 24 * H },
  want_fulfilled: { label: 'Wish Come True', text: 'Did something I really wanted.', amount: 12, minutes: 4 * H },
  milestone: { label: 'Milestone', text: 'One step closer to a life goal.', amount: 20, minutes: 24 * H },
  lifetime_wish: { label: 'Dream Come True', text: 'Achieved a lifetime wish!', amount: 50, minutes: 5 * 24 * H },
  retired: { label: 'Retired', text: 'Time to enjoy life.', amount: 15, minutes: 2 * 24 * H },
};

export const moodletText = (id) => MOODLETS[id]?.text || '';
