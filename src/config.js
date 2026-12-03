// Every tunable in Neighborhood lives here, grouped by module. Logic reads these; it never hard-codes them.
export const CONFIG = {
  game: { title: 'Neighborhood', people: 'Neighbors', currency: '$' },
  time: {
    // game minutes per real second at each speed (0 = paused)
    speeds: [0, 1, 3, 12],
    dayStartsAt: 6 * 60, // a new game starts at 6:00
    stepMinutes: 0.5, // fixed sim step; the loop runs as many steps as the speed asks
  },
  sim: {},
  lot: { tile: 1, wallHeight: 2.8, maxLevels: 2 },
  render: { maxPixelRatio: 2 },
  ui: {},
};
