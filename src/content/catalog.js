// The buy catalog: every object a household can buy, plus the build openings (doors, windows, stairs).
// Pure data and pure helpers: no three, no DOM, no randomness.
//
// Shape (ARCHITECTURE.md, CatalogItem), with these extra fields:
//   description   one line for the buy card
//   tier          1 budget, 2 mid, 3 deluxe (inside a family such as 'fridge')
//   family        the kind of thing; tiers of one family advertise the same needs, higher tiers more
//   ceiling       hangs from the ceiling (the mesh is built at ceiling height; place it like a floor item)
//   isSurface     other onSurface items can stand on it; surfaceHeight is its top (m)
//   isSeat        a neighbor sits on it; seatHeight (m)
//   blocksWalk    the footprint is not walkable (rugs, wall and ceiling items do not block)
//   breaks        can break and need a repair (appliances, plumbing, electronics)
//   mountHeight   wall items: height of the item's centre above the floor (m)
//   opening       build items: { kind: 'door'|'window', width, height, sill } (see note below)
//
// Units and frames: footprint [w, d] in tiles at rot 0; the object's local frame has its origin at the footprint's
// north-west corner on the floor, x east, z south, and its front faces +z. Spots are in that frame (metres):
//   { id, x, z, face, kind: 'stand'|'sit'|'lie', y? , uses? }
// face is a quarter-turn direction like rot: 0 faces +z, 1 faces +x, 2 faces -z, 3 faces -x. A spot in front of a
// fridge faces 2 (towards the fridge). For 'lie' spots face points from head to feet. `uses: 'chair'` marks a table
// spot that needs a chair there. Rotation: rot r turns the object by r * 90 degrees, so its front faces
// [+z, +x, -z, -x][r] (three.js rotation.y = r * PI / 2). placeTransform() and spotsAt() apply this.
//
// Openings (doors, windows) are placed on walls by the lot, not on tiles: their mesh is centred on the opening, on the
// wall's centre line, with the wall running along x and the front (outside) facing +z; footprint [width, 1] is the
// clearance the door needs.

export const CATEGORIES = [
  { id: 'seating', label: 'Seating', icon: 'chair' },
  { id: 'surfaces', label: 'Surfaces', icon: 'table' },
  { id: 'beds', label: 'Beds', icon: 'bed' },
  { id: 'appliances', label: 'Appliances', icon: 'fridge' },
  { id: 'plumbing', label: 'Plumbing', icon: 'bath' },
  { id: 'electronics', label: 'Electronics', icon: 'tv' },
  { id: 'lighting', label: 'Lighting', icon: 'lamp' },
  { id: 'decor', label: 'Decor', icon: 'plant' },
  { id: 'hobbies', label: 'Hobbies', icon: 'guitar' },
  { id: 'kids', label: 'Kids', icon: 'blocks' },
  { id: 'build', label: 'Doors & windows', icon: 'door', buildOnly: true },
];

export const ROOMS = ['kitchen', 'dining', 'living', 'bedroom', 'bathroom', 'kids', 'study', 'outdoor'];

// Shared palettes (swatches). The first colour is the default.
const FABRIC = ['#8a97a6', '#c9b79c', '#5f7a61', '#b5654a', '#3b4250', '#d9d4cc'];
const FABRIC_RICH = ['#2f5d62', '#a14d3a', '#c9a86a', '#4a3f5c', '#e6e1d8', '#1f2a36'];
const WOOD = ['#c49a6c', '#8a5a3b', '#e0c9a6', '#3d2c22'];
const APPLIANCE = ['#eeeeec', '#2a2c30', '#c8ccd0'];
const APPLIANCE_LUX = ['#c8ccd0', '#2a2c30', '#e9e4da', '#3f5b4f'];
const CERAMIC = ['#f4f4f2', '#2c2f33', '#dfe6e3'];
const METAL = ['#2b2b2b', '#c8b48a', '#e9e9e9'];
const BEDDING = ['#9fb3c8', '#e8e4dc', '#c98f7a', '#7e9278', '#3c4656'];
const PLANT = ['#d9d2c5', '#2f3437', '#b8643c'];
const RUG = ['#c9b79c', '#7d8fa3', '#a65d4e', '#5e7158', '#e8e2d6'];
const ART = ['#e07a5f', '#3d5a80', '#81b29a', '#f2cc8f'];
const KIDS = ['#7fb7d9', '#f2a65a', '#9ccf8a', '#e98fa8'];
const DOOR = ['#f4f1ea', '#5c4033', '#2f3a40', '#8fa9a0'];
const FRAME = ['#f4f1ea', '#2b2b2b', '#8a5a3b'];

// ----- spot helpers (rot 0, tile-local metres) -----
const STAND = 0.35; // m in front of an object's front face where a neighbor stands to use it
const front = (w, d, id = 'front', x = w / 2) => ({ id, x, z: d + STAND, face: 2, kind: 'stand' });
const side = (w, d, which, z = d / 2) =>
  which === 'left' ? { id: 'left', x: -STAND, z, face: 1, kind: 'stand' } : { id: 'right', x: w + STAND, z, face: 3, kind: 'stand' };
const seatRow = (n, z, y, x0 = 0.5) => Array.from({ length: n }, (_, i) => ({ id: `seat${i + 1}`, x: x0 + i, z, face: 0, kind: 'sit', y }));
const sit1 = (y, z = 0.5, x = 0.5) => [{ id: 'seat', x, z, face: 0, kind: 'sit', y }];
// dining spots: one chair per side seat, north row faces south (0), south row faces north (2)
const tableSpots = (w, d, y = 0.46) => {
  const s = [];
  for (let i = 0; i < w; i++) s.push({ id: `n${i + 1}`, x: i + 0.5, z: -0.35, face: 0, kind: 'sit', y, uses: 'chair' });
  for (let i = 0; i < w; i++) s.push({ id: `s${i + 1}`, x: i + 0.5, z: d + 0.35, face: 2, kind: 'sit', y, uses: 'chair' });
  return s;
};
const roundSpots = (w, y = 0.46) => {
  const c = w / 2, r = w / 2 + 0.35;
  return [
    { id: 'n', x: c, z: c - r, face: 0, kind: 'sit', y, uses: 'chair' },
    { id: 'e', x: c + r, z: c, face: 3, kind: 'sit', y, uses: 'chair' },
    { id: 's', x: c, z: c + r, face: 2, kind: 'sit', y, uses: 'chair' },
    { id: 'w', x: c - r, z: c, face: 1, kind: 'sit', y, uses: 'chair' },
  ];
};
// beds: head at the back (z = 0), feet towards +z; one lie spot per sleeper, a stand spot on each open side
const bedSpots = (w, d, y) => {
  const s = [];
  if (w === 1) s.push({ id: 'lie', x: 0.5, z: d / 2 + 0.1, face: 0, kind: 'lie', y });
  else for (let i = 0; i < w; i++) s.push({ id: i === 0 ? 'lie_left' : 'lie_right', x: (i + 0.5) * (w / Math.max(2, w)), z: d / 2 + 0.1, face: 0, kind: 'lie', y });
  s.push(side(w, d, 'left', d * 0.55), side(w, d, 'right', d * 0.55));
  return s;
};

// ----- item factory: fills every field of the contract with a default -----
const DEFAULTS = {
  room: [], price: 0, footprint: [1, 1], height: 1, ads: {}, comfort: 0, environment: 0, interactions: [], spots: [],
  colors: ['#cccccc'], wallMounted: false, onSurface: false, ceiling: false, isSurface: false, isSeat: false,
  blocksWalk: true, breaks: false, tags: [], tier: 1, description: '',
};
function item(o) {
  const it = { ...DEFAULTS, ...o };
  it.mesh = o.mesh || o.id;
  it.family = o.family || o.id;
  if (!o.tags) it.tags = [it.family];
  if (it.wallMounted || it.ceiling || o.blocksWalk === false) it.blocksWalk = o.blocksWalk ?? false;
  return Object.freeze(it);
}

const ITEMS = [
  // ===================== seating =====================
  item({ id: 'chair_dining_basic', family: 'chair_dining', tier: 1, name: 'Plainfield Kitchen Chair', category: 'seating', room: ['dining', 'kitchen'], price: 60, height: 0.82,
    ads: { comfort: 10 }, comfort: 2, interactions: ['sit'], spots: sit1(0.46), colors: WOOD, isSeat: true, seatHeight: 0.46, tags: ['chair', 'chair_dining'],
    description: 'A sturdy beech chair. Nobody has ever complained, out loud.' }),
  item({ id: 'chair_dining', family: 'chair_dining', tier: 2, name: 'Nordwood Dining Chair', category: 'seating', room: ['dining', 'kitchen'], price: 180, height: 0.8,
    ads: { comfort: 18 }, comfort: 4, environment: 1, interactions: ['sit'], spots: sit1(0.46), colors: WOOD, isSeat: true, seatHeight: 0.46, tags: ['chair', 'chair_dining'],
    description: 'Oiled oak with a gently curved back. Made for long dinners.' }),
  item({ id: 'chair_dining_designer', family: 'chair_dining', tier: 3, name: 'Arcadia Shell Chair', category: 'seating', room: ['dining', 'kitchen', 'study'], price: 420, height: 0.8,
    ads: { comfort: 26 }, comfort: 6, environment: 2, interactions: ['sit'], spots: sit1(0.46), colors: FABRIC_RICH, isSeat: true, seatHeight: 0.46, tags: ['chair', 'chair_dining'],
    description: 'A moulded shell on slim walnut legs. Upholstered, of course.' }),
  item({ id: 'chair_desk', family: 'chair_desk', tier: 1, name: 'Taskmate Desk Chair', category: 'seating', room: ['study', 'bedroom'], price: 120, height: 0.95,
    ads: { comfort: 15 }, comfort: 4, interactions: ['sit'], spots: sit1(0.48), colors: ['#2b2f36', '#6d7a8a', '#b5654a'], isSeat: true, seatHeight: 0.48, tags: ['chair', 'chair_desk'],
    description: 'Swivels, rolls, and keeps you upright through spreadsheets.' }),
  item({ id: 'chair_desk_ergo', family: 'chair_desk', tier: 3, name: 'Posturion Pro Chair', category: 'seating', room: ['study', 'bedroom'], price: 650, height: 1.15,
    ads: { comfort: 28 }, comfort: 7, environment: 1, interactions: ['sit'], spots: sit1(0.48), colors: ['#24272c', '#d9d4cc', '#3f5b4f'], isSeat: true, seatHeight: 0.48, tags: ['chair', 'chair_desk'],
    description: 'Mesh back, headrest, eleven levers. You will use two.' }),
  item({ id: 'chair_lounge', family: 'chair_lounge', tier: 2, name: 'Cozwell Armchair', category: 'seating', room: ['living', 'bedroom', 'study'], price: 380, height: 0.86,
    ads: { comfort: 32 }, comfort: 7, environment: 2, interactions: ['sit'], spots: sit1(0.42, 0.55), colors: FABRIC, isSeat: true, seatHeight: 0.42, tags: ['chair', 'chair_lounge'],
    description: 'Deep cushions and wide arms. Reading glasses not included.' }),
  item({ id: 'chair_lounge_deluxe', family: 'chair_lounge', tier: 3, name: 'Hollis Wingback Lounger', category: 'seating', room: ['living', 'study'], price: 1100, height: 1.05,
    ads: { comfort: 45 }, comfort: 9, environment: 4, interactions: ['sit'], spots: sit1(0.42, 0.55), colors: FABRIC_RICH, isSeat: true, seatHeight: 0.42, tags: ['chair', 'chair_lounge'],
    description: 'Velvet wings that hug you back, on turned walnut feet.' }),
  item({ id: 'loveseat', family: 'sofa', tier: 2, name: 'Duet Loveseat', category: 'seating', room: ['living', 'bedroom'], price: 620, footprint: [2, 1], height: 0.82,
    ads: { comfort: 35, energy: 6 }, comfort: 7, environment: 2, interactions: ['sit', 'nap'], spots: seatRow(2, 0.55, 0.43), colors: FABRIC_RICH, isSeat: true, seatHeight: 0.43, tags: ['sofa', 'seat'],
    description: 'Two seats, rounded arms, a little bit of romance.' }),
  item({ id: 'sofa_2', family: 'sofa', tier: 1, name: 'Basics Two-Seat Sofa', category: 'seating', room: ['living'], price: 380, footprint: [2, 1], height: 0.8,
    ads: { comfort: 28, energy: 5 }, comfort: 5, environment: 1, interactions: ['sit', 'nap'], spots: seatRow(2, 0.55, 0.42), colors: FABRIC, isSeat: true, seatHeight: 0.42, tags: ['sofa', 'seat'],
    description: 'Square, sensible and surprisingly good for naps.' }),
  item({ id: 'sofa_3', family: 'sofa', tier: 2, name: 'Linden Three-Seat Sofa', category: 'seating', room: ['living'], price: 950, footprint: [3, 1], height: 0.82,
    ads: { comfort: 38, energy: 8 }, comfort: 7, environment: 3, interactions: ['sit', 'nap'], spots: seatRow(3, 0.55, 0.43), colors: FABRIC, isSeat: true, seatHeight: 0.43, tags: ['sofa', 'seat'],
    description: 'Room for the whole household, plus the cat.' }),
  item({ id: 'sofa_3_deluxe', family: 'sofa', tier: 3, name: 'Montclair Cloud Sofa', category: 'seating', room: ['living'], price: 2400, footprint: [3, 1], height: 0.78,
    ads: { comfort: 50, energy: 12 }, comfort: 10, environment: 5, interactions: ['sit', 'nap'], spots: seatRow(3, 0.55, 0.42), colors: FABRIC_RICH, isSeat: true, seatHeight: 0.42, tags: ['sofa', 'seat'],
    description: 'Feather-soft modules on a brass plinth. Sinking in is mandatory.' }),
  item({ id: 'stool_bar', family: 'stool', tier: 1, name: 'Perch Bar Stool', category: 'seating', room: ['kitchen', 'dining'], price: 90, height: 0.98,
    ads: { comfort: 8 }, comfort: 2, interactions: ['sit'], spots: sit1(0.72), colors: WOOD, isSeat: true, seatHeight: 0.72, tags: ['chair', 'stool'],
    description: 'Counter height, footrest ring, swivel optional (it does not swivel).' }),
  item({ id: 'bench_outdoor', family: 'bench', tier: 1, name: 'Parkside Garden Bench', category: 'seating', room: ['outdoor'], price: 240, footprint: [2, 1], height: 0.85,
    ads: { comfort: 15 }, comfort: 3, environment: 2, interactions: ['sit'], spots: seatRow(2, 0.5, 0.44), colors: WOOD, isSeat: true, seatHeight: 0.44, tags: ['bench', 'seat'],
    description: 'Teak slats on cast iron. Ages gracefully in the rain.' }),
  item({ id: 'beanbag', family: 'beanbag', tier: 1, name: 'Slouchy Beanbag', category: 'seating', room: ['kids', 'living', 'bedroom'], price: 110, height: 0.6,
    ads: { comfort: 20, fun: 4 }, comfort: 5, environment: 1, interactions: ['sit'], spots: sit1(0.3), colors: KIDS.concat(['#3b4250']), isSeat: true, seatHeight: 0.3, tags: ['chair', 'beanbag'],
    description: 'Shapes itself to you. Getting up is a separate project.' }),

  // ===================== surfaces =====================
  item({ id: 'table_dining_4', family: 'table_dining', tier: 1, name: 'Supper Four-Seat Table', category: 'surfaces', room: ['dining', 'kitchen'], price: 250, footprint: [2, 1], height: 0.75,
    ads: { hunger: 8 }, environment: 1, interactions: ['eat'], spots: tableSpots(2, 1), colors: WOOD, isSurface: true, surfaceHeight: 0.75, tags: ['table', 'dining_table'],
    description: 'Seats four, or two and a stack of mail.' }),
  item({ id: 'table_dining_round', family: 'table_dining', tier: 2, name: 'Roundabout Pedestal Table', category: 'surfaces', room: ['dining', 'kitchen'], price: 560, footprint: [2, 2], height: 0.75,
    ads: { hunger: 10, social: 4 }, environment: 3, interactions: ['eat'], spots: roundSpots(2), colors: ['#f2efe9', '#2b2b2b', '#c49a6c'], isSurface: true, surfaceHeight: 0.75, tags: ['table', 'dining_table'],
    description: 'A tulip pedestal and no corners to bump into.' }),
  item({ id: 'table_dining_6', family: 'table_dining', tier: 3, name: 'Harvest Long Table', category: 'surfaces', room: ['dining'], price: 1150, footprint: [3, 1], height: 0.76,
    ads: { hunger: 12, social: 6 }, environment: 4, interactions: ['eat'], spots: tableSpots(3, 1), colors: WOOD, isSurface: true, surfaceHeight: 0.76, tags: ['table', 'dining_table'],
    description: 'Solid walnut planks for big families and bigger stories.' }),
  item({ id: 'table_coffee', family: 'table_coffee', tier: 1, name: 'Lowdown Coffee Table', category: 'surfaces', room: ['living'], price: 140, footprint: [2, 1], height: 0.42,
    environment: 1, colors: WOOD, isSurface: true, surfaceHeight: 0.42, tags: ['table', 'coffee_table'], description: 'Rounded corners, a shelf for magazines.' }),
  item({ id: 'table_coffee_glass', family: 'table_coffee', tier: 3, name: 'Clearview Coffee Table', category: 'surfaces', room: ['living'], price: 690, footprint: [2, 1], height: 0.4,
    environment: 4, colors: METAL, isSurface: true, surfaceHeight: 0.4, tags: ['table', 'coffee_table'], description: 'Tempered glass on a brass frame. Coasters strongly advised.' }),
  item({ id: 'table_end', family: 'table_end', tier: 1, name: 'Sidekick End Table', category: 'surfaces', room: ['living', 'bedroom'], price: 70, height: 0.55,
    environment: 1, colors: WOOD, isSurface: true, surfaceHeight: 0.55, tags: ['table', 'end_table'], description: 'Exactly where you need a lamp.' }),
  item({ id: 'desk', family: 'desk', tier: 1, name: 'Studyhall Desk', category: 'surfaces', room: ['study', 'bedroom', 'kids'], price: 220, footprint: [2, 1], height: 0.75,
    environment: 1, spots: [{ id: 'seat', x: 1, z: 1.05, face: 2, kind: 'sit', y: 0.48, uses: 'chair' }], colors: WOOD.concat(['#f2efe9']), isSurface: true, surfaceHeight: 0.75, tags: ['desk'],
    description: 'Two drawers, a cable hole and room for ambition.' }),
  item({ id: 'desk_executive', family: 'desk', tier: 3, name: 'Chairman Executive Desk', category: 'surfaces', room: ['study'], price: 1300, footprint: [2, 1], height: 0.76,
    environment: 4, spots: [{ id: 'seat', x: 1, z: 1.05, face: 2, kind: 'sit', y: 0.48, uses: 'chair' }], colors: ['#3d2c22', '#8a5a3b', '#1f2a36'], isSurface: true, surfaceHeight: 0.76, tags: ['desk'],
    description: 'Leather inlay and drawers that close with a satisfying thunk.' }),
  item({ id: 'counter_kitchen', family: 'counter', tier: 1, name: 'Workline Counter', category: 'surfaces', room: ['kitchen'], price: 150, height: 0.92,
    ads: { hunger: 6 }, interactions: ['prep_food'], spots: [front(1, 1)], colors: ['#f2f0ec', '#3a4a5c', '#6f8a73', '#2b2b2b'], isSurface: true, surfaceHeight: 0.92, tags: ['counter'],
    description: 'Laminate top, soft-close doors. Chop chop.' }),
  item({ id: 'counter_kitchen_marble', family: 'counter', tier: 3, name: 'Carrara Stone Counter', category: 'surfaces', room: ['kitchen'], price: 480, height: 0.92,
    ads: { hunger: 8 }, environment: 3, interactions: ['prep_food'], spots: [front(1, 1)], colors: ['#2f3a40', '#f2f0ec', '#5e7158', '#8a5a3b'], isSurface: true, surfaceHeight: 0.92, tags: ['counter'],
    description: 'Veined stone on handleless fronts. Your bread will feel fancy.' }),
  item({ id: 'counter_island', family: 'counter', tier: 2, name: 'Gather Kitchen Island', category: 'surfaces', room: ['kitchen'], price: 900, footprint: [2, 1], height: 0.92,
    ads: { hunger: 10, social: 4 }, environment: 3, interactions: ['prep_food', 'eat'],
    spots: [front(2, 1, 'front1', 0.5), front(2, 1, 'front2', 1.5), { id: 'back1', x: 0.5, z: -STAND, face: 0, kind: 'stand' }, { id: 'back2', x: 1.5, z: -STAND, face: 0, kind: 'stand' }],
    colors: ['#3a4a5c', '#f2f0ec', '#6f8a73', '#2b2b2b'], isSurface: true, surfaceHeight: 0.92, tags: ['counter', 'island'],
    description: 'A worktop with an overhang for stools and gossip.' }),
  item({ id: 'nightstand', family: 'nightstand', tier: 1, name: 'Bedside Buddy', category: 'surfaces', room: ['bedroom'], price: 90, height: 0.52,
    environment: 1, colors: WOOD.concat(['#f2efe9']), isSurface: true, surfaceHeight: 0.52, tags: ['nightstand'], description: 'One drawer for secrets, one shelf for books.' }),
  item({ id: 'nightstand_deluxe', family: 'nightstand', tier: 3, name: 'Lune Nightstand', category: 'surfaces', room: ['bedroom'], price: 320, height: 0.55,
    environment: 3, colors: ['#e9e4da', '#2b2b2b', '#8a5a3b'], isSurface: true, surfaceHeight: 0.55, tags: ['nightstand'], description: 'Rounded drawers on brass feet.' }),
  item({ id: 'dresser', family: 'dresser', tier: 2, name: 'Sixfold Dresser', category: 'surfaces', room: ['bedroom'], price: 450, footprint: [2, 1], height: 0.82,
    environment: 2, spots: [front(2, 1)], colors: WOOD.concat(['#f2efe9']), isSurface: true, surfaceHeight: 0.82, tags: ['dresser'], description: 'Six deep drawers. Socks finally have a home.' }),

  // ===================== beds =====================
  item({ id: 'bed_single', family: 'bed', tier: 1, name: 'Snoozewell Single Bed', category: 'beds', room: ['bedroom', 'kids'], price: 300, footprint: [1, 2], height: 0.9,
    ads: { energy: 55, comfort: 15 }, comfort: 6, environment: 1, interactions: ['sleep', 'nap', 'relax_in_bed'], spots: bedSpots(1, 2, 0.52), colors: BEDDING, tags: ['bed'],
    description: 'A firm mattress and a pine frame. Dreams sold separately.' }),
  item({ id: 'bed_double', family: 'bed', tier: 2, name: 'Restmore Double Bed', category: 'beds', room: ['bedroom'], price: 900, footprint: [2, 2], height: 1.0,
    ads: { energy: 65, comfort: 22 }, comfort: 8, environment: 3, interactions: ['sleep', 'nap', 'relax_in_bed'], spots: bedSpots(2, 2, 0.55), colors: BEDDING, tags: ['bed'],
    description: 'Upholstered headboard, room for two and a midnight snack.' }),
  item({ id: 'bed_double_deluxe', family: 'bed', tier: 3, name: 'Duvetta Grand Bed', category: 'beds', room: ['bedroom'], price: 2600, footprint: [2, 2], height: 1.15,
    ads: { energy: 80, comfort: 30 }, comfort: 10, environment: 6, interactions: ['sleep', 'nap', 'relax_in_bed'], spots: bedSpots(2, 2, 0.6), colors: BEDDING, tags: ['bed'],
    description: 'Hotel-thick mattress, tall channel-tufted headboard. Mornings get harder.' }),
  item({ id: 'bed_bunk', family: 'bed', tier: 2, name: 'Upstairs Bunk Bed', category: 'kids', room: ['kids', 'bedroom'], price: 650, footprint: [1, 2], height: 1.65,
    ads: { energy: 55, fun: 6 }, comfort: 6, environment: 2,
    interactions: ['sleep', 'nap', 'relax_in_bed'],
    spots: [{ id: 'lie_low', x: 0.5, z: 1.1, face: 0, kind: 'lie', y: 0.42 }, { id: 'lie_high', x: 0.5, z: 1.1, face: 0, kind: 'lie', y: 1.42 }, side(1, 2, 'left', 1.1), side(1, 2, 'right', 1.1)],
    colors: KIDS, tags: ['bed', 'bunk'], description: 'Two beds, one ladder, endless arguments about the top.' }),
  item({ id: 'crib', family: 'crib', tier: 1, name: 'Hushaby Crib', category: 'kids', room: ['kids', 'bedroom'], price: 280, height: 1.3,
    environment: 2, interactions: ['put_baby_to_sleep'], spots: [front(1, 1)], colors: ['#f2efe9', '#c49a6c', '#9ccf8a'], tags: ['crib'],
    description: 'Rounded rails and a mobile of little clouds.' }),

  // ===================== appliances =====================
  item({ id: 'fridge_basic', family: 'fridge', tier: 1, name: 'Chillmore Fridge', category: 'appliances', room: ['kitchen'], price: 600, height: 1.8,
    ads: { hunger: 40 }, interactions: ['grab_snack', 'cook_meal', 'have_quick_meal'], spots: [front(1, 1)], colors: APPLIANCE, breaks: true, tags: ['fridge'],
    description: 'Keeps things cold. Hums a little tune at night.' }),
  item({ id: 'fridge_deluxe', family: 'fridge', tier: 3, name: 'Glacier Pro Fridge', category: 'appliances', room: ['kitchen'], price: 2200, height: 1.9,
    ads: { hunger: 55 }, environment: 3, interactions: ['grab_snack', 'cook_meal', 'have_quick_meal'], spots: [front(1, 1)], colors: APPLIANCE_LUX, breaks: true, tags: ['fridge'],
    description: 'Stainless, frost-free, with an ice dispenser that clunks proudly.' }),
  item({ id: 'stove_basic', family: 'stove', tier: 1, name: 'Hotspot Range', category: 'appliances', room: ['kitchen'], price: 400, height: 0.92,
    ads: { hunger: 30 }, interactions: ['cook_meal'], spots: [front(1, 1)], colors: APPLIANCE, isSurface: false, breaks: true, tags: ['stove'],
    description: 'Four rings and an oven. Smoke alarm recommended.' }),
  item({ id: 'stove_deluxe', family: 'stove', tier: 3, name: 'Saucier Chef Range', category: 'appliances', room: ['kitchen'], price: 1900, height: 0.94,
    ads: { hunger: 45, fun: 5 }, environment: 3, interactions: ['cook_meal'], spots: [front(1, 1)], colors: APPLIANCE_LUX, breaks: true, tags: ['stove'],
    description: 'Gas burners, brass knobs, a glass door to watch the soufflé rise.' }),
  item({ id: 'dishwasher', family: 'dishwasher', tier: 2, name: 'Sparkle Dishwasher', category: 'appliances', room: ['kitchen'], price: 550, height: 0.92,
    ads: { hygiene: 4 }, interactions: ['wash_dishes'], spots: [front(1, 1)], colors: APPLIANCE, isSurface: true, surfaceHeight: 0.92, breaks: true, tags: ['dishwasher'],
    description: 'Hides under the counter and makes dishes your problem no longer.' }),
  item({ id: 'microwave', family: 'microwave', tier: 1, name: 'Zapper Microwave', category: 'appliances', room: ['kitchen'], price: 120, height: 0.3,
    ads: { hunger: 22 }, interactions: ['have_quick_meal'], spots: [front(1, 1)], colors: APPLIANCE, onSurface: true, blocksWalk: false, breaks: true, tags: ['microwave'],
    description: 'Ding! Dinner, more or less.' }),
  item({ id: 'trash_can', family: 'trash_can', tier: 1, name: 'Tidybin', category: 'appliances', room: ['kitchen', 'bathroom', 'study'], price: 40, height: 0.62,
    interactions: ['empty_trash'], spots: [front(1, 1)], colors: ['#c8ccd0', '#2a2c30', '#e9e4da', '#6f8a73'], tags: ['trash_can'],
    description: 'A pedal bin with a soft-drop lid.' }),

  // ===================== plumbing =====================
  item({ id: 'toilet_basic', family: 'toilet', tier: 1, name: 'Flushright Toilet', category: 'plumbing', room: ['bathroom'], price: 300, height: 0.8,
    ads: { bladder: 70 }, comfort: 2, interactions: ['use_toilet'], spots: [{ id: 'seat', x: 0.5, z: 0.6, face: 0, kind: 'sit', y: 0.42 }, front(1, 1)], colors: CERAMIC, breaks: true, isSeat: true, seatHeight: 0.42, tags: ['toilet'],
    description: 'Dependable, quiet and very white.' }),
  item({ id: 'toilet_deluxe', family: 'toilet', tier: 3, name: 'Throneline Wall Toilet', category: 'plumbing', room: ['bathroom'], price: 1200, height: 1.1,
    ads: { bladder: 80, comfort: 8 }, comfort: 5, environment: 2, interactions: ['use_toilet'], spots: [{ id: 'seat', x: 0.5, z: 0.6, face: 0, kind: 'sit', y: 0.42 }, front(1, 1)], colors: CERAMIC, breaks: true, isSeat: true, seatHeight: 0.42, tags: ['toilet'],
    description: 'Wall hung, soft close and a heated seat. Pure luxury.' }),
  item({ id: 'sink_kitchen', family: 'sink_kitchen', tier: 1, name: 'Rinseright Kitchen Sink', category: 'plumbing', room: ['kitchen'], price: 280, height: 1.15,
    ads: { hygiene: 8 }, interactions: ['wash_hands', 'wash_dishes'], spots: [front(1, 1)], colors: ['#f2f0ec', '#3a4a5c', '#6f8a73', '#2b2b2b'], isSurface: true, surfaceHeight: 0.92, breaks: true, tags: ['sink', 'counter'],
    description: 'A deep steel basin in a counter, with a swan-neck tap.' }),
  item({ id: 'sink_bathroom', family: 'sink_bathroom', tier: 1, name: 'Splashbasin Pedestal Sink', category: 'plumbing', room: ['bathroom'], price: 180, height: 1.0,
    ads: { hygiene: 15 }, interactions: ['wash_hands'], spots: [front(1, 1)], colors: CERAMIC, breaks: true, tags: ['sink'],
    description: 'A rounded basin on a slender pedestal.' }),
  item({ id: 'sink_bathroom_vanity', family: 'sink_bathroom', tier: 3, name: 'Serenity Vanity', category: 'plumbing', room: ['bathroom'], price: 850, height: 1.0,
    ads: { hygiene: 22 }, environment: 3, interactions: ['wash_hands'], spots: [front(1, 1)], colors: ['#8a5a3b', '#f2efe9', '#2f3a40', '#6f8a73'], isSurface: true, surfaceHeight: 0.86, breaks: true, tags: ['sink'],
    description: 'A stone vessel basin on a floating oak cabinet.' }),
  item({ id: 'shower_stall', family: 'shower', tier: 1, name: 'Drizzle Shower Stall', category: 'plumbing', room: ['bathroom'], price: 650, height: 2.1,
    ads: { hygiene: 65 }, interactions: ['take_shower'], spots: [{ id: 'inside', x: 0.5, z: 0.5, face: 0, kind: 'stand' }, front(1, 1)], colors: ['#dfe6e3', '#f4f4f2', '#c8ccd0'], breaks: true, tags: ['shower'],
    description: 'A tiled corner with a curtain and decent pressure.' }),
  item({ id: 'shower_deluxe', family: 'shower', tier: 3, name: 'Monsoon Rain Shower', category: 'plumbing', room: ['bathroom'], price: 1800, height: 2.2,
    ads: { hygiene: 80, comfort: 10 }, environment: 4, interactions: ['take_shower'], spots: [{ id: 'inside', x: 0.5, z: 0.5, face: 0, kind: 'stand' }, front(1, 1)], colors: ['#2b2b2b', '#c8b48a', '#e9e9e9'], breaks: true, tags: ['shower'],
    description: 'Frameless glass, slate tiles, a rain head the size of a pizza.' }),
  item({ id: 'bathtub', family: 'bathtub', tier: 2, name: 'Soakwell Bathtub', category: 'plumbing', room: ['bathroom'], price: 900, footprint: [2, 1], height: 0.58,
    ads: { hygiene: 70, comfort: 20 }, comfort: 6, environment: 2, interactions: ['take_bath', 'take_shower'], spots: [{ id: 'inside', x: 1, z: 0.5, face: 1, kind: 'lie', y: 0.25 }, front(2, 1)], colors: CERAMIC, breaks: true, tags: ['bathtub'],
    description: 'A panelled tub with a hand shower. Bubbles encouraged.' }),
  item({ id: 'bathtub_deluxe', family: 'bathtub', tier: 3, name: 'Clawfoot Reverie Tub', category: 'plumbing', room: ['bathroom'], price: 2800, footprint: [2, 1], height: 0.75,
    ads: { hygiene: 80, comfort: 32 }, comfort: 9, environment: 6, interactions: ['take_bath'], spots: [{ id: 'inside', x: 1, z: 0.5, face: 1, kind: 'lie', y: 0.3 }, front(2, 1)], colors: ['#f4f4f2', '#2c2f33', '#3f5b4f', '#a14d3a'], breaks: true, tags: ['bathtub'],
    description: 'A freestanding cast tub on brass feet. Candles feel compulsory.' }),

  // ===================== electronics =====================
  item({ id: 'tv_basic', family: 'tv', tier: 1, name: 'Glowbox TV', category: 'electronics', room: ['living', 'bedroom'], price: 350, height: 0.95,
    ads: { fun: 30 }, environment: 0, interactions: ['watch_tv'], spots: [{ id: 'view', x: 0.5, z: 2.6, face: 2, kind: 'stand' }], colors: ['#2a2c30', '#e9e4da'], breaks: true, tags: ['tv'],
    description: 'A 32-inch screen on a little stand. Four channels of good enough.' }),
  item({ id: 'tv_flat', family: 'tv', tier: 2, name: 'Vista 55 Flatscreen', category: 'electronics', room: ['living'], price: 1300, footprint: [2, 1], height: 1.25,
    ads: { fun: 45 }, environment: 2, interactions: ['watch_tv'], spots: [{ id: 'view', x: 1, z: 3, face: 2, kind: 'stand' }], colors: WOOD.concat(['#f2efe9']), breaks: true, tags: ['tv'],
    description: 'A big bright screen on a slatted media console.' }),
  item({ id: 'tv_wall', family: 'tv', tier: 3, name: 'Cinemaxa 75 Wall TV', category: 'electronics', room: ['living'], price: 3200, footprint: [2, 1], height: 1.1,
    ads: { fun: 60 }, environment: 4, interactions: ['watch_tv'], spots: [{ id: 'view', x: 1, z: 3.2, face: 2, kind: 'stand' }], colors: ['#1d1f22', '#c8ccd0'], wallMounted: true, mountHeight: 1.35, breaks: true, tags: ['tv'],
    description: 'Seventy-five inches, two centimetres thin, hung like a painting.' }),
  item({ id: 'computer_desktop', family: 'computer', tier: 1, name: 'Bytewise Home PC', category: 'electronics', room: ['study', 'bedroom', 'kids'], price: 800, height: 0.5,
    ads: { fun: 30 }, interactions: ['play_games', 'browse_web', 'work_from_home'], spots: [{ id: 'seat', x: 0.5, z: 1.05, face: 2, kind: 'sit', y: 0.48, uses: 'chair' }], colors: ['#2a2c30', '#e9e9e9'], onSurface: true, blocksWalk: false, breaks: true, tags: ['computer'],
    description: 'A monitor, a tower and a keyboard with one sticky key.' }),
  item({ id: 'computer_deluxe', family: 'computer', tier: 3, name: 'Quantra Creator Rig', category: 'electronics', room: ['study', 'bedroom'], price: 2600, height: 0.55,
    ads: { fun: 45 }, environment: 2, interactions: ['play_games', 'browse_web', 'work_from_home'], spots: [{ id: 'seat', x: 0.5, z: 1.05, face: 2, kind: 'sit', y: 0.48, uses: 'chair' }], colors: ['#1d1f22', '#d9d4cc'], onSurface: true, blocksWalk: false, breaks: true, tags: ['computer'],
    description: 'An ultrawide screen and a tower that glows softly. Very fast. Very.' }),
  item({ id: 'stereo', family: 'stereo', tier: 1, name: 'Groovebox Stereo', category: 'electronics', room: ['living', 'bedroom', 'kids'], price: 260, height: 1.0,
    ads: { fun: 25, social: 4 }, environment: 1, interactions: ['listen_music', 'dance'], spots: [front(1, 1), { id: 'dance', x: 0.5, z: 1.6, face: 2, kind: 'stand' }], colors: ['#2a2c30', '#c49a6c', '#e9e4da'], breaks: true, tags: ['stereo'],
    description: 'Two tall speakers and a deck. Neighbours have opinions.' }),
  item({ id: 'stereo_deluxe', family: 'stereo', tier: 3, name: 'Resonance Hi-Fi', category: 'electronics', room: ['living'], price: 1400, footprint: [2, 1], height: 1.05,
    ads: { fun: 38, social: 6 }, environment: 4, interactions: ['listen_music', 'dance'], spots: [front(2, 1), { id: 'dance', x: 1, z: 1.7, face: 2, kind: 'stand' }], colors: ['#8a5a3b', '#2a2c30', '#f2efe9'], breaks: true, tags: ['stereo'],
    description: 'A turntable on a walnut console between towering speakers.' }),
  item({ id: 'game_console', family: 'game_console', tier: 2, name: 'Playpod Console', category: 'electronics', room: ['living', 'kids', 'bedroom'], price: 450, height: 0.12,
    ads: { fun: 40 }, interactions: ['play_games'], spots: [{ id: 'play', x: 0.5, z: 2.4, face: 2, kind: 'stand' }], colors: ['#f2f2f2', '#1d1f22'], onSurface: true, blocksWalk: false, breaks: true, tags: ['game_console'],
    description: 'Plug it into a TV and lose a weekend. Two pads included.' }),
  item({ id: 'phone_wall', family: 'phone', tier: 1, name: 'Ringaling Wall Phone', category: 'electronics', room: ['kitchen', 'living'], price: 60, height: 0.25,
    ads: { social: 12 }, interactions: ['call_friend', 'order_pizza', 'invite_over'], spots: [front(1, 1)], colors: ['#e9e4da', '#b5654a', '#2a2c30'], wallMounted: true, mountHeight: 1.45, breaks: true, tags: ['phone'],
    description: 'A curly cord and a big friendly dial pad.' }),

  // ===================== lighting =====================
  item({ id: 'lamp_table', family: 'lamp', tier: 1, name: 'Glimmer Table Lamp', category: 'lighting', room: ['living', 'bedroom', 'study'], price: 60, height: 0.5,
    environment: 2, colors: ['#e9e4da', '#c98f7a', '#7d8fa3', '#2b2b2b'], onSurface: true, blocksWalk: false, light: { intensity: 1, distance: 4, color: '#ffd9a8', y: 0.38 }, tags: ['lamp'],
    description: 'A ceramic base and a linen shade. Instant cosy.' }),
  item({ id: 'lamp_table_deluxe', family: 'lamp', tier: 3, name: 'Orbit Brass Lamp', category: 'lighting', room: ['living', 'bedroom', 'study'], price: 240, height: 0.55,
    environment: 4, colors: ['#c8b48a', '#2b2b2b', '#e9e9e9'], onSurface: true, blocksWalk: false, light: { intensity: 1.2, distance: 4.5, color: '#ffe2b8', y: 0.42 }, tags: ['lamp'],
    description: 'An opal glass globe cradled in brass.' }),
  item({ id: 'lamp_floor', family: 'lamp', tier: 1, name: 'Tallboy Floor Lamp', category: 'lighting', room: ['living', 'bedroom', 'study'], price: 110, height: 1.6,
    environment: 3, colors: ['#e9e4da', '#2b2b2b', '#c98f7a'], light: { intensity: 1.4, distance: 5, color: '#ffd9a8', y: 1.45 }, tags: ['lamp'],
    description: 'A drum shade on a slim pole. Reads well with books.' }),
  item({ id: 'lamp_floor_arc', family: 'lamp', tier: 3, name: 'Swoop Arc Lamp', category: 'lighting', room: ['living'], price: 480, height: 2.0, overhang: true,
    environment: 5, colors: ['#e9e9e9', '#c8b48a', '#2b2b2b'], light: { intensity: 1.6, distance: 5.5, color: '#ffe2b8', y: 1.7, x: 0.95 }, tags: ['lamp'],
    description: 'A marble base and a steel arc that leans over the sofa.' }),
  item({ id: 'ceiling_light', family: 'ceiling_light', tier: 1, name: 'Halo Ceiling Light', category: 'lighting', room: [], price: 80, height: 0.15,
    environment: 2, colors: ['#f4f4f2', '#2b2b2b'], ceiling: true, light: { intensity: 2, distance: 7, color: '#fff1dc', y: -0.12 }, tags: ['lamp', 'ceiling_light'],
    description: 'A flush opal disc that lights the whole room.' }),
  item({ id: 'ceiling_pendant', family: 'ceiling_light', tier: 2, name: 'Bellhop Pendant', category: 'lighting', room: ['kitchen', 'dining'], price: 190, height: 0.9,
    environment: 4, colors: ['#2f3a40', '#c98f7a', '#e9e4da', '#c8b48a'], ceiling: true, light: { intensity: 1.8, distance: 6, color: '#ffe2b8', y: -0.85 }, tags: ['lamp', 'ceiling_light'],
    description: 'A spun metal dome over the dining table.' }),
  item({ id: 'chandelier', family: 'ceiling_light', tier: 3, name: 'Constellation Chandelier', category: 'lighting', room: ['dining', 'living'], price: 1200, height: 0.8,
    environment: 7, colors: ['#c8b48a', '#2b2b2b'], ceiling: true, light: { intensity: 2.4, distance: 8, color: '#ffe2b8', y: -0.7 }, tags: ['lamp', 'ceiling_light'],
    description: 'Brass arms and glowing globes, like a small solar system.' }),
  item({ id: 'wall_light', family: 'wall_light', tier: 1, name: 'Beacon Wall Sconce', category: 'lighting', room: [], price: 90, height: 0.3,
    environment: 2, colors: ['#2b2b2b', '#c8b48a', '#f4f4f2'], wallMounted: true, mountHeight: 1.8, light: { intensity: 1, distance: 4, color: '#ffd9a8', y: 0, z: 0.15 }, tags: ['lamp', 'wall_light'],
    description: 'An up-and-down glow for hallways and bedsides.' }),

  // ===================== decor =====================
  item({ id: 'plant_small', family: 'plant', tier: 1, name: 'Sprig Succulent', category: 'decor', room: [], price: 25, height: 0.22,
    environment: 2, colors: PLANT, onSurface: true, blocksWalk: false, tags: ['plant'], description: 'Hard to kill. Not impossible.' }),
  item({ id: 'plant_floor', family: 'plant', tier: 2, name: 'Monstera Deliciosa', category: 'decor', room: [], price: 120, height: 1.1,
    environment: 4, colors: PLANT, tags: ['plant'], description: 'Big glossy leaves with holes in them, on purpose.' }),
  item({ id: 'plant_tall', family: 'plant', tier: 3, name: 'Fiddleleaf Tree', category: 'decor', room: [], price: 260, height: 1.8,
    environment: 6, colors: PLANT, tags: ['plant'], description: 'A tall, dramatic, slightly needy indoor tree.' }),
  item({ id: 'rug_rect', family: 'rug', tier: 1, name: 'Weaveworks Rug', category: 'decor', room: [], price: 160, footprint: [3, 2], height: 0.02,
    environment: 3, colors: RUG, blocksWalk: false, floorCover: true, tags: ['rug'], description: 'A flatweave with a soft border pattern.' }),
  item({ id: 'rug_round', family: 'rug', tier: 2, name: 'Pebble Round Rug', category: 'decor', room: [], price: 220, footprint: [2, 2], height: 0.02,
    environment: 3, colors: RUG, blocksWalk: false, floorCover: true, tags: ['rug'], description: 'Thick concentric loops. Toes approve.' }),
  item({ id: 'rug_runner', family: 'rug', tier: 1, name: 'Hallway Runner', category: 'decor', room: [], price: 90, footprint: [1, 3], height: 0.02,
    environment: 2, colors: RUG, blocksWalk: false, floorCover: true, tags: ['rug'], description: 'Long and narrow, for corridors and kitchens.' }),
  item({ id: 'painting', family: 'painting', tier: 1, name: 'Sunday Abstract', category: 'decor', room: [], price: 150, height: 0.7,
    environment: 3, colors: ART, wallMounted: true, mountHeight: 1.5, tags: ['painting'], description: 'Bold shapes in a slim oak frame.' }),
  item({ id: 'painting_large', family: 'painting', tier: 3, name: 'Horizon Triptych', category: 'decor', room: [], price: 900, footprint: [2, 1], height: 0.9,
    environment: 7, colors: ART, wallMounted: true, mountHeight: 1.5, tags: ['painting'], description: 'Three canvases of one long sunset.' }),
  item({ id: 'mirror_wall', family: 'mirror', tier: 1, name: 'Reflecta Wall Mirror', category: 'decor', room: ['bathroom', 'bedroom'], price: 120, height: 0.9,
    ads: { social: 4 }, environment: 2, interactions: ['practice_speech'], spots: [front(1, 1)], colors: FRAME, wallMounted: true, mountHeight: 1.5, tags: ['mirror'],
    description: 'A rounded mirror. Practise your best hello.' }),
  item({ id: 'mirror_floor', family: 'mirror', tier: 2, name: 'Fullview Arch Mirror', category: 'decor', room: ['bedroom'], price: 340, height: 1.8,
    ads: { social: 6 }, environment: 4, interactions: ['practice_speech'], spots: [front(1, 1)], colors: FRAME, tags: ['mirror'],
    description: 'A tall arched mirror leaning on its own stand.' }),
  item({ id: 'bookshelf', family: 'bookshelf', tier: 1, name: 'Shelfwise Bookcase', category: 'decor', room: ['living', 'study', 'kids', 'bedroom'], price: 250, height: 1.8,
    ads: { fun: 18 }, environment: 3, interactions: ['read_book'], spots: [front(1, 1)], colors: WOOD.concat(['#f2efe9']), tags: ['bookshelf'],
    description: 'Five shelves of novels, cookbooks and one mystery binder.' }),
  item({ id: 'bookshelf_deluxe', family: 'bookshelf', tier: 3, name: 'Library Wall Unit', category: 'decor', room: ['living', 'study'], price: 1100, footprint: [2, 1], height: 2.1,
    ads: { fun: 26 }, environment: 6, interactions: ['read_book'], spots: [front(2, 1)], colors: WOOD, tags: ['bookshelf'],
    description: 'Floor to almost ceiling, with a light in every bay.' }),
  item({ id: 'clock_wall', family: 'clock', tier: 1, name: 'Tick Wall Clock', category: 'decor', room: [], price: 50, height: 0.35,
    environment: 1, colors: ['#f4f4f2', '#2b2b2b', '#b5654a'], wallMounted: true, mountHeight: 1.9, tags: ['clock'], description: 'Big numbers and a calm second hand.' }),
  item({ id: 'vase', family: 'vase', tier: 1, name: 'Bloom Vase', category: 'decor', room: [], price: 45, height: 0.45,
    environment: 3, colors: ['#e9e4da', '#3f5b4f', '#b5654a', '#2c2f33'], onSurface: true, blocksWalk: false, tags: ['vase'], description: 'A ceramic bottle vase with fresh stems.' }),
  item({ id: 'sculpture', family: 'sculpture', tier: 3, name: 'Thinking Loop', category: 'decor', room: [], price: 700, height: 1.3,
    environment: 6, colors: ['#c8b48a', '#2b2b2b', '#e9e9e9'], tags: ['sculpture'], description: 'A polished ribbon of metal on a plinth. Very conversational.' }),
  item({ id: 'aquarium', family: 'aquarium', tier: 3, name: 'Reefside Aquarium', category: 'decor', room: ['living', 'study'], price: 950, footprint: [2, 1], height: 1.35,
    ads: { fun: 8 }, environment: 6, colors: ['#2a2c30', '#f2efe9', '#8a5a3b'], breaks: true, tags: ['aquarium'], description: 'A glowing tank of plants and a few very busy fish.' }),
  item({ id: 'curtains', family: 'curtains', tier: 1, name: 'Drift Linen Curtains', category: 'decor', room: [], price: 80, footprint: [2, 1], height: 2.3,
    environment: 2, colors: ['#e8e4dc', '#9fb3c8', '#7e9278', '#c98f7a'], wallMounted: true, mountHeight: 1.2, tags: ['curtains'], description: 'Floor-length linen on a slim black rod. Hang over a window.' }),

  // ===================== hobbies =====================
  item({ id: 'easel', family: 'easel', tier: 1, name: 'Brushwork Easel', category: 'hobbies', room: ['study', 'living', 'kids'], price: 300, height: 1.7,
    ads: { fun: 30 }, environment: 1, interactions: ['paint'], spots: [front(1, 1)], colors: WOOD, tags: ['easel'],
    description: 'A tripod easel, a canvas and endless possibilities.' }),
  item({ id: 'guitar', family: 'guitar', tier: 1, name: 'Strummer Acoustic Guitar', category: 'hobbies', room: ['living', 'bedroom'], price: 250, height: 1.0,
    ads: { fun: 28 }, environment: 1, interactions: ['play_instrument'], spots: [front(1, 1)], colors: ['#c49a6c', '#1d1f22', '#a14d3a'], tags: ['guitar', 'instrument'],
    description: 'Comes on a stand. Wonderwall is optional.' }),
  item({ id: 'piano', family: 'piano', tier: 3, name: 'Maestro Upright Piano', category: 'hobbies', room: ['living', 'study'], price: 3000, footprint: [2, 1], height: 1.25,
    ads: { fun: 35 }, environment: 5, interactions: ['play_instrument'], spots: [{ id: 'bench', x: 1, z: 0.8, face: 2, kind: 'sit', y: 0.48 }], colors: ['#1d1f22', '#f4f1ea', '#5c3a26'], tags: ['piano', 'instrument'],
    description: 'Gloss lacquer, 88 keys and a matching bench.' }),
  item({ id: 'chess_table', family: 'chess_table', tier: 2, name: 'Gambit Chess Table', category: 'hobbies', room: ['living', 'study', 'outdoor'], price: 500, height: 0.75,
    ads: { fun: 25, social: 8 }, environment: 2, interactions: ['play_chess'],
    spots: [{ id: 'w', x: 0.5, z: -0.35, face: 0, kind: 'sit', y: 0.46, uses: 'chair' }, { id: 'b', x: 0.5, z: 1.35, face: 2, kind: 'sit', y: 0.46, uses: 'chair' }],
    colors: WOOD, isSurface: false, tags: ['chess_table'], description: 'An inlaid board with a drawer of pieces. Bring a chair or two.' }),
  item({ id: 'treadmill', family: 'exercise', tier: 2, name: 'Stride Treadmill', category: 'hobbies', room: ['study', 'living', 'outdoor'], price: 1100, footprint: [1, 2], height: 1.35,
    ads: { fun: 12, energy: -10 }, environment: 0, interactions: ['work_out'], spots: [{ id: 'belt', x: 0.5, z: 1.2, face: 2, kind: 'stand', y: 0.18 }], colors: ['#24272c', '#c8ccd0'], breaks: true, tags: ['treadmill', 'exercise'],
    description: 'Run to nowhere at a brisk pace. Folds away, in theory.' }),
  item({ id: 'exercise_machine', family: 'exercise', tier: 3, name: 'Ironcore Home Gym', category: 'hobbies', room: ['study', 'outdoor'], price: 1600, footprint: [2, 1], height: 2.05,
    ads: { fun: 14, energy: -12 }, environment: 1, interactions: ['work_out'], spots: [{ id: 'bench', x: 1, z: 0.6, face: 0, kind: 'sit', y: 0.5 }], colors: ['#24272c', '#a14d3a', '#c8ccd0'], breaks: true, tags: ['exercise_machine', 'exercise'],
    description: 'A weight stack, a padded bench and a pull-down bar.' }),
  item({ id: 'yoga_mat', family: 'exercise', tier: 1, name: 'Stretch Yoga Mat', category: 'hobbies', room: [], price: 45, footprint: [1, 2], height: 0.02,
    ads: { fun: 8 }, interactions: ['work_out'], spots: [{ id: 'mat', x: 0.5, z: 1, face: 0, kind: 'stand' }], colors: ['#7e9278', '#9fb3c8', '#c98f7a', '#4a3f5c'], blocksWalk: false, floorCover: true, tags: ['exercise'],
    description: 'Cushioned and grippy. Downward dog not included.' }),

  // ===================== kids =====================
  item({ id: 'toy_box', family: 'toy_box', tier: 1, name: 'Treasure Toy Chest', category: 'kids', room: ['kids', 'living'], price: 80, height: 0.5,
    ads: { fun: 30 }, environment: 1, interactions: ['play_with_toys'], spots: [front(1, 1)], colors: KIDS, tags: ['toy_box'],
    description: 'Blocks, a bear and a ball, all with a lid on top.' }),
  item({ id: 'dollhouse', family: 'toy_box', tier: 2, name: 'Tiny Town Dollhouse', category: 'kids', room: ['kids'], price: 260, height: 0.85,
    ads: { fun: 38 }, environment: 3, interactions: ['play_with_toys'], spots: [front(1, 1)], colors: KIDS, tags: ['toy_box', 'dollhouse'],
    description: 'Three tiny floors and a tiny family. Very meta.' }),
  item({ id: 'kids_table', family: 'kids_table', tier: 1, name: 'Little Chef Table', category: 'kids', room: ['kids'], price: 120, height: 0.5,
    ads: { fun: 6, hunger: 4 }, environment: 1, interactions: ['eat'], spots: [{ id: 'n', x: 0.5, z: -0.3, face: 0, kind: 'sit', y: 0.3, uses: 'chair' }, { id: 's', x: 0.5, z: 1.3, face: 2, kind: 'sit', y: 0.3, uses: 'chair' }],
    colors: KIDS, isSurface: true, surfaceHeight: 0.5, tags: ['table', 'dining_table'], description: 'Low and round-cornered, with two little stools.' }),

  // ===================== build: openings and stairs =====================
  item({ id: 'door_basic', family: 'door', tier: 1, name: 'Plainview Door', category: 'build', room: [], price: 120, height: 2.1,
    colors: DOOR, opening: { kind: 'door', width: 0.9, height: 2.1, sill: 0 }, blocksWalk: false, tags: ['door'], description: 'A five-panel door with a round knob.' }),
  item({ id: 'door_glass', family: 'door', tier: 2, name: 'Sunpane Glass Door', category: 'build', room: [], price: 340, height: 2.1,
    colors: DOOR, opening: { kind: 'door', width: 0.9, height: 2.1, sill: 0 }, blocksWalk: false, tags: ['door'], description: 'A slim frame around a tall pane of glass.' }),
  item({ id: 'door_double', family: 'door', tier: 3, name: 'Grandway Double Doors', category: 'build', room: [], price: 700, footprint: [2, 1], height: 2.2,
    colors: DOOR, opening: { kind: 'door', width: 1.6, height: 2.2, sill: 0 }, blocksWalk: false, tags: ['door'], description: 'French doors with divided lights.' }),
  item({ id: 'window_basic', family: 'window', tier: 1, name: 'Brightside Window', category: 'build', room: [], price: 90, height: 1.2,
    environment: 1, colors: FRAME, opening: { kind: 'window', width: 0.9, height: 1.2, sill: 0.9 }, blocksWalk: false, tags: ['window'], description: 'A two-pane casement with a deep sill.' }),
  item({ id: 'window_tall', family: 'window', tier: 2, name: 'Loftlight Tall Window', category: 'build', room: [], price: 180, height: 2.0,
    environment: 2, colors: FRAME, opening: { kind: 'window', width: 0.9, height: 2.0, sill: 0.3 }, blocksWalk: false, tags: ['window'], description: 'Nearly floor to ceiling. Lots of daylight.' }),
  item({ id: 'window_wide', family: 'window', tier: 2, name: 'Panorama Wide Window', category: 'build', room: [], price: 260, footprint: [2, 1], height: 1.3,
    environment: 3, colors: FRAME, opening: { kind: 'window', width: 1.8, height: 1.3, sill: 0.8 }, blocksWalk: false, tags: ['window'], description: 'A wide picture window with two side lights.' }),
  item({ id: 'stairs_straight', family: 'stairs', tier: 1, name: 'Stepwise Staircase', category: 'build', room: [], price: 900, footprint: [1, 4], height: 2.8,
    colors: WOOD, spots: [{ id: 'bottom', x: 0.5, z: 4 + STAND, face: 2, kind: 'stand' }, { id: 'top', x: 0.5, z: -STAND, face: 0, kind: 'stand', y: 2.8 }], tags: ['stairs'],
    description: 'Oak treads and a slim rail. Climbs from the front (bottom) to the back.' }),
];

export const CATALOG = Object.freeze(Object.fromEntries(ITEMS.map((i) => [i.id, i])));
export const CATALOG_LIST = Object.freeze(ITEMS);

/** The catalog item for an id, or null. */
export function itemById(id) { return CATALOG[id] || null; }

/** Items in a category, cheapest first (tier, then price). */
export function itemsIn(category) {
  return ITEMS.filter((i) => i.category === category).sort((a, b) => a.family.localeCompare(b.family) || a.tier - b.tier || a.price - b.price);
}

/** Buy-mode items (everything but build openings). */
export const BUYABLE = Object.freeze(ITEMS.filter((i) => i.category !== 'build'));

// ----- pure placement geometry shared by sim, lot, render and ui -----

/** Footprint size in tiles after rotation: [w, d]. */
export function rotatedFootprint(item, rot) {
  const [w, d] = item.footprint;
  return rot % 2 ? [d, w] : [w, d];
}

/** Tiles covered by an item placed with its rotated footprint's north-west corner at tile (x, z). */
export function footprintTiles(item, x, z, rot) {
  const [w, d] = rotatedFootprint(item, rot), out = [];
  for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) out.push([x + i, z + j]);
  return out;
}

/**
 * Where to put the mesh: position (px, pz) and rotation.y (ry) so that the rotated footprint covers tiles
 * [x, x + w) x [z, z + d). The mesh is built with its origin at the footprint's NW corner at rot 0.
 */
export function placeTransform(item, x, z, rot) {
  const r = ((rot % 4) + 4) % 4, [w, d] = item.footprint;
  const off = [[0, 0], [0, w], [w, d], [d, 0]][r];
  return { px: x + off[0], pz: z + off[1], ry: r * Math.PI / 2 };
}

/** A local (rot 0) point in world (lot) coordinates for an object at x, z, rot. */
export function localToLot(item, x, z, rot, lx, lz) {
  const { px, pz, ry } = placeTransform(item, x, z, rot);
  const c = Math.round(Math.cos(ry)), s = Math.round(Math.sin(ry));
  return { x: px + lx * c + lz * s, z: pz - lx * s + lz * c };
}

/** A lot point in the object's local (rot 0) frame (the inverse of localToLot). */
export function lotToLocal(item, x, z, rot, wx, wz) {
  const { px, pz, ry } = placeTransform(item, x, z, rot);
  const c = Math.round(Math.cos(ry)), s = Math.round(Math.sin(ry)), dx = wx - px, dz = wz - pz;
  return { x: dx * c - dz * s, z: dx * s + dz * c };
}

/** An object's spots in lot coordinates: [{ id, x, z, face (0..3 after rot), kind, y, uses }]. */
export function spotsAt(item, inst) {
  return item.spots.map((s) => ({ ...s, ...localToLot(item, inst.x, inst.z, inst.rot || 0, s.x, s.z), face: (s.face + (inst.rot || 0)) % 4 }));
}

/** Facing as an angle (radians, three.js rotation.y: 0 faces +z, PI/2 faces +x) for a quarter-turn face. */
export const faceAngle = (face) => (face % 4) * Math.PI / 2;

export const SELL = {
  sameSession: 1, // full refund for things bought in this buy session (undo-friendly)
  depreciated: 0.75, // otherwise this share of the price
  perDay: 0.02, // and a little less per game day owned, down to `floor`
  floor: 0.4,
};

/** What an object sells for: full price if bought this session, else depreciated by days owned. */
export function sellValue(item, inst, { now = 0, sessionIds = null } = {}) {
  if (sessionIds && sessionIds.has(inst.id)) return Math.round(item.price * SELL.sameSession);
  const days = inst.state && inst.state.boughtAt != null ? Math.max(0, (now - inst.state.boughtAt) / 1440) : 0;
  const k = Math.max(SELL.floor, SELL.depreciated - SELL.perDay * days);
  return Math.round(item.price * k);
}

/** The height an object stands at: on top of a surface under it for onSurface items, else 0. */
export function objectElevation(item, inst, objects, catalog = CATALOG) {
  if (!item.onSurface) return 0;
  const mine = new Set(footprintTiles(item, inst.x, inst.z, inst.rot || 0).map(([a, b]) => `${a},${b}`));
  let top = 0;
  for (const o of listObjects(objects)) {
    if (o.id === inst.id || (o.level || 0) !== (inst.level || 0)) continue;
    const it = catalog[o.item];
    if (!it || !it.isSurface) continue;
    for (const [a, b] of footprintTiles(it, o.x, o.z, o.rot || 0)) if (mine.has(`${a},${b}`)) top = Math.max(top, it.surfaceHeight || 0);
  }
  return top;
}

const listObjects = (objects) => (Array.isArray(objects) ? objects : Object.values(objects || {}));

/** Is a lot edge between tiles a wall? Walls run along tile edges (axis-aligned). */
function wallOnEdge(lot, level, ax, az, bx, bz) {
  const walls = (lot && lot.levels && lot.levels[level] && lot.levels[level].walls) || [];
  for (const w of walls) {
    if (w.x0 === w.x1 && ax === bx && ax === w.x0) { const lo = Math.min(w.z0, w.z1), hi = Math.max(w.z0, w.z1); if (Math.min(az, bz) >= lo && Math.max(az, bz) <= hi) return true; }
    if (w.z0 === w.z1 && az === bz && az === w.z0) { const lo = Math.min(w.x0, w.x1), hi = Math.max(w.x0, w.x1); if (Math.min(ax, bx) >= lo && Math.max(ax, bx) <= hi) return true; }
  }
  return false;
}

/** The back edge of a rotated footprint (the wall a wall-mounted item hangs on) as a lot segment. */
export function backEdge(item, x, z, rot) {
  const [w] = item.footprint;
  const a = localToLot(item, x, z, rot, 0, 0), b = localToLot(item, x, z, rot, w, 0);
  return { x0: Math.round(a.x), z0: Math.round(a.z), x1: Math.round(b.x), z1: Math.round(b.z) };
}

/**
 * A simple placement check for when the lot module's canPlace is not available: inside the lot, no overlap with
 * other blocking objects of the same layer, onSurface items need a surface, wall items need a wall behind them.
 * Layers: floor (blocking furniture), cover (rugs, mats), surface (onSurface), wall, ceiling.
 */
export function simpleCanPlace(lot, objects, item, x, z, rot, level = 0, { catalog = CATALOG, ignoreId = null } = {}) {
  const tiles = footprintTiles(item, x, z, rot);
  const W = lot ? lot.w : Infinity, D = lot ? lot.d : Infinity;
  for (const [a, b] of tiles) if (a < 0 || b < 0 || a >= W || b >= D) return { ok: false, reason: 'Outside the lot' };
  const layer = (it) => (it.ceiling ? 'ceiling' : it.wallMounted ? 'wall' : it.onSurface ? 'surface' : it.floorCover ? 'cover' : 'floor');
  const mine = layer(item), keys = new Set(tiles.map(([a, b]) => `${a},${b}`));
  const surfaceTiles = new Set();
  for (const o of listObjects(objects)) {
    if (o.id === ignoreId || (o.level || 0) !== level) continue;
    const it = catalog[o.item]; if (!it) continue;
    const ts = footprintTiles(it, o.x, o.z, o.rot || 0);
    if (it.isSurface) for (const [a, b] of ts) surfaceTiles.add(`${a},${b}`);
    if (layer(it) !== mine) continue;
    if (mine === 'wall' && (o.rot || 0) !== rot) continue; // two wall items on opposite sides of a tile are fine
    for (const [a, b] of ts) if (keys.has(`${a},${b}`)) return { ok: false, reason: `In the way of the ${it.name}` };
  }
  if (mine === 'surface') for (const k of keys) if (!surfaceTiles.has(k)) return { ok: false, reason: 'Needs a table or counter under it' };
  if (mine === 'wall') {
    const e = backEdge(item, x, z, rot);
    const steps = Math.max(Math.abs(e.x1 - e.x0), Math.abs(e.z1 - e.z0));
    const dx = Math.sign(e.x1 - e.x0), dz = Math.sign(e.z1 - e.z0);
    for (let i = 0; i < steps; i++) if (!wallOnEdge(lot, level, e.x0 + dx * i, e.z0 + dz * i, e.x0 + dx * (i + 1), e.z0 + dz * (i + 1))) return { ok: false, reason: 'Needs a wall behind it' };
  }
  return { ok: true, reason: '' };
}
