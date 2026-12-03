# Neighborhood Lite for Roku

A small, sideloadable life sim for Roku in native BrightScript. Two Neighbors share a furnished starter home on
14 Larkspur Lane, seen as an isometric dollhouse from four fixed camera angles. Needs decay, free will picks what to
do next, one job pays the bills, and you can buy, place, rotate and sell furniture. All art is pre-rendered from the
web game's real three.js furniture, so the Roku only blits sprites (made for the Streaming Stick HD).

## Run

```sh
cd roku
npm ci              # brighterscript + brs-node, installed inside roku/ only
npm run build       # dist/neighborhood_lite.zip (byte-identical between builds)
npm run check       # package gate: size < 1.9 MB, .brs/.png only, no network APIs, no secrets
```

Sideload on a Roku:

1. Enable developer mode: on the remote press Home ×3, Up ×2, Right, Left, Right, Left, Right. Note the IP address
   and set a developer password.
2. On a computer on the same network open `http://<roku-ip>` (user `rokudev`, your password).
3. Upload `dist/neighborhood_lite.zip` and press Install. The game starts on the TV.

Without a Roku, the brs-cli simulator runs the scripted session headless:
`node_modules/.bin/brs-cli -n -k autotest=1 dist/neighborhood_lite.zip` (prints `AUTOTEST OK`).

## Test

```sh
cd roku && npm test       # about 1-2 min
```

- bsc compile of every `.brs` (no errors).
- `tests/sim_test.brs`: 77 BrightScript checks run in brs-cli: needs decay and mood, free will picks the right object
  (fridge when hungry, toilet, bed at night, shower), A* paths and wall doors, job pay, carpool, promotion, bills,
  socials, cooking fire and repair, pass-out, buy rules, same-seed determinism, and a two-day free-will run.
- Autotest: the real game loop driven by scripted key presses (menus, orders, all 4 views, switch neighbor, walls,
  buy and sell).
- Package gate, reproducible builds, generated catalog up to date, every sprite name used by the code exists.

The root `npm test` includes `tests/roku.test.mjs`, which runs these when `roku/node_modules` is installed and skips
with a reason otherwise.

## Controls

| Remote | Live | In a menu / buy mode |
| --- | --- | --- |
| D-pad | move the tile cursor (camera follows) | move the highlight / the item being placed |
| OK | action menu for the Neighbor or object under the cursor (or Walk Here) | choose / place |
| Play/Pause | speed: pause, 1x, 2x, 3x | rotate the item being placed |
| Rew / FF | turn the camera 90° | |
| Replay | switch Neighbor | |
| `*` | options: Buy, Free Will on/off, Walls, Show FPS, Switch, Resume | |
| Back | close menu; in live mode, exit | close / cancel |

Every tunable (needs, decay, free will, job, bills, fire chance, prices, camera, colours) lives in `GameConfig()` in
`source/config.brs`.

## How the sprites are made

```sh
npm run sprites     # render_sprites.mjs, then pack_atlas.py
npm run catalog     # source/catalog_gen.brs from src/content/catalog.js
npm run shots       # staged screenshots from the real BrightScript renderer
```

1. `scripts/render_sprites.mjs` starts Vite on `scripts/sprites/` and opens it in headless Chromium (Playwright).
   The page imports the web game's own `buildFurniture` and catalog and renders each item with an orthographic
   camera at a true 2:1 isometric angle (30° elevation, 96×48 px tiles), the same light rig and a transparent
   background, at 4 rotations. Multi-tile items are cut into one sprite per tile with clipping planes so the
   painter's sort stays correct. Floors, wall pieces (full and cut-down), yard props, UI bits and the two Neighbors
   (original rounded low-poly figures, 4 facings × 20 poses) come from the same page. Raw PNGs go to `art_raw/`
   (ignored by git).
2. `scripts/pack_atlas.py` trims, shelf-packs and quantizes them into 1024² palette PNGs in `images/atlas/` and
   writes `source/sprites_gen.brs` (name → page, rect, anchor).

`scripts/make_icons.py <shot.png>` makes the channel icons and splash from a screenshot.
Copied tooling (`zip.mjs`, `build.mjs`, `check-package.mjs`) comes from kart_roku (source commit 235f725).

## Known gaps

No save/load, one career, single-storey lot, and frame rate not yet measured on a real stick.
