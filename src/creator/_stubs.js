// Stand-ins for src/content (traits, aspirations, names) until that module lands: the same shapes, a short list each.
// content.js prefers the real files when they exist; nothing else should import this.

export const TRAITS = {
  neat: { label: 'Neat', desc: 'Keeps things tidy.', conflicts: ['slob'] },
  slob: { label: 'Slob', desc: 'Mess? What mess?', conflicts: ['neat'] },
  cheerful: { label: 'Cheerful', desc: 'Sees the bright side.', conflicts: ['gloomy'] },
  gloomy: { label: 'Gloomy', desc: 'Feels things deeply.', conflicts: ['cheerful'] },
  outgoing: { label: 'Outgoing', desc: 'Loves a crowd.', conflicts: ['loner'] },
  loner: { label: 'Loner', desc: 'Happy with their own company.', conflicts: ['outgoing'] },
  active: { label: 'Active', desc: 'Always on the move.', conflicts: ['lazy'] },
  lazy: { label: 'Lazy', desc: 'Why stand when you can sit?', conflicts: ['active'] },
  bookworm: { label: 'Bookworm', desc: 'Never without a book.' },
  creative: { label: 'Creative', desc: 'Makes things.' },
  foodie: { label: 'Foodie', desc: 'Lives to cook and eat.' },
  romantic: { label: 'Romantic', desc: 'In love with love.' },
  goofball: { label: 'Goofball', desc: 'Never serious for long.' },
  musical: { label: 'Musical', desc: 'Hums all day.' },
};
export const MAX_TRAITS = 3;

export const ASPIRATIONS = {
  family: { label: 'Family', desc: 'Build a big, loving household.' },
  fortune: { label: 'Fortune', desc: 'Make a lot of money.' },
  knowledge: { label: 'Knowledge', desc: 'Learn everything.' },
  romance: { label: 'Romance', desc: 'Find true love, or many.' },
  popularity: { label: 'Popularity', desc: 'Be friends with everyone.' },
  creativity: { label: 'Creativity', desc: 'Make great things.' },
  athletics: { label: 'Athletics', desc: 'Be fit and strong.' },
};

export const FIRST = {
  f: ['Maya', 'Ava', 'Nora', 'Lena', 'Iris', 'Zoe', 'Priya', 'Amara', 'Sofia', 'Hana', 'Grace', 'Mei', 'Rosa', 'June'],
  m: ['Leo', 'Sam', 'Omar', 'Theo', 'Kai', 'Jonah', 'Ravi', 'Marco', 'Felix', 'Hugo', 'Eli', 'Kenji', 'Ezra', 'Malik'],
  x: ['Alex', 'River', 'Sky', 'Rowan', 'Quinn', 'Sage', 'Robin', 'Jesse'],
};
export const LAST = ['Okafor', 'Lindqvist', 'Moreau', 'Tanaka', 'Haddad', 'Novak', 'Reyes', 'Brennan', 'Castillo', 'Osei', 'Chen', 'Park', 'Singh', 'Rossi'];

/** All of it in the shape content.js hands the creator. */
export const STUB_CONTENT = { traits: TRAITS, maxTraits: MAX_TRAITS, aspirations: ASPIRATIONS, first: FIRST, last: LAST, stubbed: { traits: true, aspirations: true, names: true } };
