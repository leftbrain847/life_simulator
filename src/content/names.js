// Name lists for generated neighbors (townies, babies, random households). Ordinary, diverse first and last names.

export const FIRST = {
  f: ['Maya', 'Ava', 'Nora', 'Lena', 'Iris', 'Zoe', 'Priya', 'Amara', 'Sofia', 'Hana', 'Clara', 'Ruth', 'Ines', 'Leila',
    'Grace', 'Mei', 'Freya', 'Talia', 'Rosa', 'Nadia', 'June', 'Esme', 'Ada', 'Yara', 'Olive', 'Keiko', 'Bea', 'Ana',
    'Fatima', 'Elena', 'Willa', 'Thea'],
  m: ['Leo', 'Sam', 'Omar', 'Theo', 'Kai', 'Jonah', 'Ravi', 'Marco', 'Felix', 'Hugo', 'Eli', 'Tomas', 'Kenji', 'Ezra',
    'Isaac', 'Malik', 'Owen', 'Arlo', 'Diego', 'Finn', 'Luca', 'Noah', 'Amir', 'Ben', 'Caleb', 'Hiro', 'Jude', 'Mateo',
    'Nico', 'Silas', 'Victor', 'Wes'],
  x: ['Alex', 'River', 'Sky', 'Rowan', 'Quinn', 'Sage', 'Robin', 'Jesse', 'Remy', 'Ash', 'Kit', 'Morgan', 'Avery', 'Jules'],
};

export const LAST = ['Okafor', 'Lindqvist', 'Moreau', 'Tanaka', 'Haddad', 'Novak', 'Reyes', 'Brennan', 'Castillo',
  'Achebe', 'Larsen', 'Petrov', 'Nakamura', 'Ferreira', 'Osei', 'Kowalski', 'Duarte', 'Whitfield', 'Ishikawa',
  'Mbeki', 'Sorensen', 'Alvarez', 'Bianchi', 'Chen', 'Dubois', 'Fischer', 'Gallagher', 'Holm', 'Iyer', 'Jansen',
  'Kim', 'Lopez', 'Mendez', 'Nair', 'Oduya', 'Park', 'Quinlan', 'Rossi', 'Singh', 'Vance', 'Weller', 'Yilmaz'];

// rng: () -> [0, 1)
export function randomFirst(rng, gender = 'x') {
  const list = FIRST[gender] || FIRST.x;
  return list[Math.floor(rng() * list.length)];
}
export const randomLast = (rng) => LAST[Math.floor(rng() * LAST.length)];
