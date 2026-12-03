// Live-mode tunables: the game loop, saves, the street, the camera, the look, lighting by time of day, sound and HUD.
// Owned by the live agent. Logic in src/app, src/render (index/scene/camera/pick) and src/ui reads these.
export const LIVE = {
  loop: {
    maxStepsPerFrame: 240, // a slow frame never runs more sim steps than this (avoids the spiral of death)
    maxFrameSeconds: 0.25, // real seconds of a frame counted at most (a background tab coming back)
    autosaveMinutes: 4, // real minutes between autosaves while playing
  },
  // time that passes while the tab was hidden: none under minSeconds, at rate x the chosen speed, at most maxMinutes
  away: { minSeconds: 30, rate: 0.25, maxMinutes: 180 },
  saves: {
    prefix: 'neighborhood.save.', // localStorage key prefix
    slots: ['auto', 'slot1', 'slot2', 'slot3'],
    settingsKey: 'neighborhood.settings',
    version: 1,
  },
  start: { funds: 36000, seed: 20261203 }, // enough for the cheapest furnished home on the street
  // the street: lots sit side by side on both sides of one road, fronts facing it
  street: {
    lotsPerSide: 3,
    gap: 2, // m between neighbouring lots
    sidewalk: 2, // m wide, between the lot front and the curb
    verge: 0.6, // m of grass between the lot and the sidewalk
    road: 7, // m wide carriageway
    curb: 0.15, // m high
    length: 160, // m of road drawn
  },
  camera: {
    fov: 34,
    portraitFovMax: 58, // degrees: vertical lens on tall phone screens
    near: 0.3,
    far: 900,
    dist: { min: 6, max: 70, start: 30 },
    pitch: { min: 0.32, max: 1.42, start: 0.78 }, // radians above the horizon
    yaw: { start: -0.62 },
    ease: 9, // 1/s: how fast the camera catches up with its target
    panPerPx: 0.0016, // world metres per pixel per metre of distance
    rotatePerPx: 0.006, // radians per pixel
    tiltPerPx: 0.004,
    wheelZoom: 0.0012, // per wheel delta unit
    keyPan: 0.9, // distance-relative pan speed per second
    keyRotate: 1.8, // rad/s
    keyZoom: 1.6, // per second (exp)
    followHeight: 0.9, // m: the focus height when following a neighbor
    bounds: 14, // m the focus may stray outside the active lot
    tapSlop: 10, // px of movement that still counts as a tap
    longPress: 520, // ms
    wallsUp: { pitch: 0.62 }, // walls up: the camera keeps above this tilt (rad) to look over them
  },
  loading: { figureSeconds: 15 }, // the moving-in card waits at most this long for the household's figures
  render: {
    assets: 'assets/', // where public/assets is served, relative to the page (works under /life_simulator/ on Pages)
    quality: { low: { ao: false, post: false, shadow: 1024, dpr: 1 }, medium: { ao: false, post: true, shadow: 2048, dpr: 1.25 }, high: { ao: true, post: true, shadow: 2048, dpr: 1.75 } },
    exposure: 1.08,
    look: {
      ao: { radius: 0.9, distanceExponent: 1.4, thickness: 1.6, scale: 1.6, distanceFallOff: 1.0, samples: 16 },
      bloom: { strength: 0.32, radius: 0.55, threshold: 0.86 },
      grade: { sat: 1.12, contrast: 1.05, warm: 0.035, vig: 0.22 },
    },
    // phones: which things cast sun shadows (each caster is a second draw in the shadow pass; walls always cast)
    phoneShadows: { furniture: false, neighbors: false },
    batchFurniture: { phone: true, desktop: true }, // still furniture parts merge across the lot by material
    phoneBudget: { draws: 250, tris: 300000 }, // what tools/perf_live.mjs checks a furnished starter home against
    shadowSpan: 26, // m: half-size of the sun's shadow box around the focus
    // ambient motion: tree crowns sway (m of lean per m of height), cloud shadows drift over the grass
    motion: {
      sway: 0.05, swaySpeed: 1.1,
      clouds: { scale: 0.055, speed: 0.04, wind: [1.0, 0.45], cover: 0.5, soft: 0.2, strength: 0.24 },
    },
    // the colour grade warms towards sunrise and sunset (added to look.grade.warm by how low the sun is)
    goldenWarm: 0.05,
    maxLampLights: { phone: 2, desktop: 6 },
    ghost: { ok: '#5fd39a', bad: '#ff6b6b', opacity: 0.45 },
    puddle: '#8fc8e8', // the sim's puddles (they have no furniture mesh)
    selectRing: '#ffd25e',
  },
  // the sky and sun through the day: keyframes by hour, colours blend between them
  sky: [
    { h: 0, top: '#0a1230', horizon: '#1d2850', sun: '#7f93d8', sunI: 0.35, hemiSky: '#3a4c80', hemiGround: '#151b2a', hemiI: 0.42, fog: '#18213e', night: 1 },
    { h: 4.6, top: '#111a42', horizon: '#2e3560', sun: '#8a90c8', sunI: 0.35, hemiSky: '#3d4b80', hemiGround: '#1b2030', hemiI: 0.45, fog: '#262c4c', night: 1 },
    { h: 5.6, top: '#4c69b0', horizon: '#f2a884', sun: '#ffb07a', sunI: 1.5, hemiSky: '#aab8e2', hemiGround: '#6e5a4a', hemiI: 0.95, fog: '#e6bfa8', night: 0.3 },
    { h: 7, top: '#5d9be6', horizon: '#f4dcc0', sun: '#ffe2b8', sunI: 2.6, hemiSky: '#cfe0ff', hemiGround: '#8a7458', hemiI: 1.25, fog: '#e6e0d4', night: 0 },
    { h: 9, top: '#4f97ea', horizon: '#d2e8f8', sun: '#fff2dc', sunI: 3.0, hemiSky: '#d6e8ff', hemiGround: '#8a7a5e', hemiI: 1.4, fog: '#d3e7f6', night: 0 },
    { h: 14, top: '#4a92e8', horizon: '#d6ebfa', sun: '#fffaf0', sunI: 3.2, hemiSky: '#d9eaff', hemiGround: '#8c7c60', hemiI: 1.45, fog: '#d3e7f6', night: 0 },
    { h: 17.5, top: '#5a8fd8', horizon: '#f5dcb6', sun: '#ffdca6', sunI: 2.9, hemiSky: '#dcdff2', hemiGround: '#8a7052', hemiI: 1.3, fog: '#efdcc0', night: 0 },
    { h: 19.3, top: '#4a5fa8', horizon: '#ff9f6e', sun: '#ff9a5c', sunI: 2.0, hemiSky: '#c0aed6', hemiGround: '#6a4a3a', hemiI: 0.95, fog: '#e9a888', night: 0.25 },
    { h: 20.6, top: '#1b2456', horizon: '#5d4676', sun: '#9c8ad0', sunI: 0.45, hemiSky: '#4c4a7a', hemiGround: '#1e1a28', hemiI: 0.5, fog: '#33305a', night: 0.9 },
    { h: 24, top: '#0a1230', horizon: '#1d2850', sun: '#7f93d8', sunI: 0.35, hemiSky: '#3a4c80', hemiGround: '#151b2a', hemiI: 0.42, fog: '#18213e', night: 1 },
  ],

  sun: { sunrise: 5.5, sunset: 20.2, maxElevation: 1.05, azimuth: 0.55, moonElevation: 0.9, distance: 60 },
  hood: {
    houseColors: ['#e9e2d3', '#cfdde6', '#e7d4c4', '#d6e2cf', '#f1e6c8', '#d9d4e6', '#c9d3d9'],
    roofColors: ['#6b4f45', '#4e5a66', '#7a5a3c', '#5c4c5e', '#46525a'],
    doorColors: ['#2f5d62', '#9c3d2e', '#2d3e5c', '#c58b2a', '#3d5a3a'],
    treeGreens: ['#5f9e4a', '#4f8f45', '#77b05a', '#6aa04f'],
    lawn: '#6fae4f',
  },
  // how sim object state shows on furniture (src/app/objview.js)
  objects: {
    lampsOnAt: 0.35, // night factor at which lamps switch on
    screenTags: ['tv', 'computer', 'stereo', 'game_console'], // on while someone uses them
    waterTags: ['shower', 'bathtub', 'sink'], // water runs while someone uses them
    cookTags: ['stove'],
    lampTags: ['lamp'],
    bedTags: ['bed', 'bunk'], // unmade while someone is in it
    dirtyAt: 60, // object dirt (0..100) above this shows as dirty
  },
  sound: {
    master: 0.6,
    music: 0.32,
    ambient: 0.4,
    ui: 0.5,
    tempo: 76, // bpm of the background music
  },
  ui: {
    toastSeconds: 4.5,
    // events that only go to the notifications log (they happen often and need nothing from the player)
    quietEvents: ['visitor_leaves', 'meal', 'repaired', 'bills_paid', 'pay'],
    maxToastsPerBatch: 3,
    wantMergeSeconds: 4, // wants done within this many real seconds add up in one toast
    logMax: 80,
    pieRadius: { phone: 112, desktop: 124 },
    piePage: 6, // choices per page before the More item
    sidePanelInset: 0.45, // a left panel taller than this share of the screen shifts the camera's frame right
    pieKeepDisabled: 2, // greyed-out choices kept (with their reason) when others are possible
    pieItemWidth: { phone: 150, desktop: 170 }, // px; labels wrap to two lines inside it
    needColors: ['#e5484d', '#f08c3a', '#f4c542', '#9ccf4f', '#3fbf74'], // 0 .. 100
    portraitColors: ['#ffb38a', '#9fd3c7', '#c3b1e1', '#ffd57e', '#a7c7e7', '#f4a6b8'],
  },
};
