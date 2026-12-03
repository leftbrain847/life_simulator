# Neighborhood: architecture and module contracts

Neighborhood is an original life simulation (needs, free will, a creator, build and buy, careers, relationships) for phone
and desktop. It is a genre game: **never use another game's names, logos, art, UI look, music, made-up language or icons**
(no diamond marker over heads, no "Simoleons" or "§", no made-up gibberish language). Money is plain **dollars ($)**.
People are **Neighbors**.

Everything is plain JS (ES modules), three.js 0.160.0, built with Vite. Tests are `node --test tests/` (pure modules
only; no DOM, no WebGL in tests).

## Folders and owners

| Path | What | Pure? |
| --- | --- | --- |
| `src/config.js` | every tunable number, grouped by module (`CONFIG.sim`, `CONFIG.lot`, `CONFIG.render`, ...) | yes |
| `src/sim/` | the simulation: world state, needs, moods, autonomy, interactions, time, money, careers, skills, relationships, aging, save/load | **yes**, deterministic |
| `src/content/` | data: object catalog (`catalog.js`), traits, aspirations, careers, social interactions, names, wall/floor materials | yes |
| `src/lot/` | the lot model: grid, walls, doors/windows, floors, rooms, placement rules, walk grid and paths, prices, starter homes | **yes** |
| `src/render/` | three.js: scene, look, camera rig, lot meshes with wall cutaway, furniture meshes, neighbors' figures and motion, picking | no |
| `src/creator/` | Create-a-Neighbor (body, face, hair, clothes, traits, aspiration, household) | no |
| `src/ui/` | DOM HUD and screens: title, neighborhood map, live-mode HUD, pie menu, action queue, build/buy panels, notifications | no |
| `src/main.js` | boot: screens and the game loop gluing sim, render and ui | no |
| `vendor/3d_engine/` | **generated** by `npm run vendor:engine` from 3D_engine main; never edit | - |
| `vendor/world_builder/` | pieces copied from world_builder (creator, figure building); edits allowed, note the source commit at the top | - |
| `public/assets/` | CC0 assets (people models, textures, sky); list each in `public/assets/CREDITS.md` | - |

## Hard rules

- **Pure modules** (`src/sim`, `src/lot`, `src/content`, `src/config.js`) import nothing from three, the DOM or `render/ui`.
  No `Math.random()`, no `Date.now()`: randomness is `rand(world)` from the world's seed (sim) or a passed rng.
- **Config, not literals**: tunables live in `src/config.js` (or the content data); logic reads them.
- **Every new behaviour gets a test** in `tests/<module>.test.mjs`.
- **Phone first**: touch (tap, drag, pinch, two-finger rotate), safe areas, buttons >= 44 px, 60 fps target on a mid phone
  (use `vendor/3d_engine/budget.js` device budgets), desktop adds mouse wheel, right-drag, keyboard shortcuts.
- **Self-hosted only**: no CDN, no remote fonts (system fonts), no network at runtime other than our own `assets/`.

## Shared data shapes (the contract between modules)

Units: 1 tile = 1 metre. Lot coordinates: `x` east, `z` south, origin at the lot's north-west corner, `y` up. Rotation
`rot` is 0..3 quarter turns (0 = the object's front faces +z). Time: `world.t` is **game minutes** since day 1, 00:00.

```js
// src/content/catalog.js: one entry per buyable object
CatalogItem = {
  id: 'fridge_basic', name: 'Chillmore Fridge', category: 'appliances' /* seating|surfaces|beds|appliances|plumbing|electronics|decor|lighting|kids|misc */,
  room: ['kitchen'], price: 600, footprint: [1, 1] /* tiles w x d at rot 0 */, height: 1.9,
  ads: { hunger: 40 },                 // what free will sees: need -> advertised gain
  comfort: 0, environment: 2,          // passive: comfort while seated, room score contribution
  interactions: ['grab_snack', 'cook_meal'],   // ids into src/sim/interactions.js
  spots: [{ id: 'front', x: 0.5, z: 1.2, face: 0 }], // where a neighbor stands/sits to use it (tile-local, rot 0)
  mesh: 'fridge_basic',                // recipe id in src/render/furniture.js
  colors: ['#f2f2f2', '#2b2b2b'],     // swatches (buy mode)
  wallMounted: false, onSurface: false, // placement rules
  tags: ['fridge'],
}

// a placed object (sim world and lot share these)
ObjectInstance = { id: 'o12', item: 'fridge_basic', lot: 'lot1', x: 3, z: 4, level: 0, rot: 1, color: 0, state: {} }

// src/lot: one lot
Lot = {
  id: 'lot1', name: '12 Maple Way', w: 30, d: 20, price: 12000, value: 0,
  levels: [{
    walls: [{ id: 'w1', x0: 2, z0: 2, x1: 12, z1: 2, height: 2.8, inside: 'paint_cream', outside: 'siding_white' }],
    openings: [{ id: 'd1', wall: 'w1', at: 3.5, kind: 'door' | 'window', item: 'door_basic' }],   // at = metres from x0,z0
    floors: { '3,4': 'oak_planks' },   // tile key "x,z" -> floor material id
  }],
  roof: { style: 'gable' | 'hip' | 'flat', color: '#5a4a42' },
  terrain: { grass: '#5d8a3a' },
}

// src/sim: a neighbor
Neighbor = {
  id: 'n1', first: 'Maya', last: 'Okafor', age: 'child'|'teen'|'adult'|'elder', ageDays: 0, gender: 'f'|'m'|'x',
  traits: ['neat', 'cheerful', 'bookworm'], aspiration: 'family', lifetimeWish: null,
  look: { /* creator spec: 3d_engine character spec values + outfit choices + colours; opaque to the sim */ },
  needs: { hunger: 80, energy: 80, bladder: 80, hygiene: 80, fun: 80, social: 80, comfort: 80, room: 80 }, // 0..100
  mood: 0,            // -100..100 from needs + moodlets
  moodlets: [{ id: 'well_rested', amount: 10, until: 1440 }],
  skills: { cooking: 0, mechanical: 0, charisma: 0, body: 0, logic: 0, creativity: 0, cleaning: 0 }, // 0..10 with xp
  career: { id: 'tech', level: 1, performance: 0 } | null,
  household: 'h1', lot: 'lot1', funds: undefined /* funds live on the household */,
  pos: { x: 5.5, z: 6.5, level: 0 }, facing: 0,  // sim owns positions; render interpolates
  path: [], action: null /* { interaction, target, phase: 'walk'|'do', progress, anim } */, queue: [],
  autonomy: true, away: null /* { kind: 'work'|'school', until } */,
}

Household = { id: 'h1', name: 'Okafor', funds: 20000, lot: 'lot1', members: ['n1', 'n2'], bills: 0 }
Relationship = { a: 'n1', b: 'n2', friendship: 0, romance: 0, flags: ['married'] }  // key `${a}|${b}` with a < b

World = { version: 1, seed, rng, t, speed: 0|1|2|3, households: {}, neighbors: {}, lots: {}, objects: {}, rels: {},
          events: [] /* notifications for the UI: { t, kind, who, text } */, nextId }
```

### Sim API (`src/sim/index.js`)

```js
createWorld({ seed }) -> World
addHousehold(world, { name, funds, members: [NeighborInit], lot: Lot | lotId }) -> householdId
step(world, dtMinutes)               // decay, actions, autonomy, careers, aging; deterministic
interactionsFor(world, actorId, target) -> [{ id, label, cost? , disabled?: 'reason' }]   // target: { kind: 'object'|'neighbor'|'ground', id?, x?, z? }
enqueue(world, actorId, interactionId, target)   // player order
cancel(world, actorId, index)
save(world) -> string;  load(string) -> World
// the render reads world.neighbors[id].pos / .action.anim / .facing and world.objects every frame.
```

`action.anim` is a plain word the renderer maps to a motion clip or pose: `idle, walk, run, sit, sleep, eat, cook,
shower, toilet, talk, laugh, wave, hug, kiss, argue, dance, read, watch_tv, computer, exercise, clean, fix, play, cry, phone`.

### Lot API (`src/lot/index.js`)

```js
emptyLot({ id, w, d }) ; starterHomes() -> [Lot + objects]   // furnished modern homes
addWall(lot, level, x0, z0, x1, z1) ; removeWall ; addOpening ; paintWall ; setFloor ; rooms(lot, level) -> [{ id, tiles, kind }]
canPlace(lot, objects, item, x, z, rot, level) -> { ok, reason } ; walkGrid(lot, objects, level) ; findPath(grid, from, to) -> [{x,z}]
lotValue(lot, objects, catalog)
```

### Render API (`src/render/index.js`)

```js
createView(canvasHost, { device }) -> view
view.setLot(lot, objects) ; view.update(world, dt) ; view.setWalls('up'|'cutaway'|'down') ; view.setLevel(n)
view.pick(clientX, clientY) -> { kind, id?, x?, z? } ; view.focus(neighborId) ; view.dispose()
view.ghost(item, x, z, rot, ok) // build/buy placement preview
```

### UI

The UI owns the DOM over the canvas, reads `world` and calls the sim API. Phone layout: needs as a bottom sheet, the
pie menu centred on the tap, speed buttons top-right, mode buttons (Live / Buy / Build) bottom-right.
