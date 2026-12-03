# Neighborhood

An original life simulation for phone and desktop: create a household of Neighbors, build and furnish a home, and guide them through needs, careers and relationships while free will runs their day.

## Run
```
npm ci
npm run dev            # http://localhost:5173
npm run build          # -> dist/ (GitHub Pages)
npm run snapshot:build # -> dist-snapshot/index.html (one self-contained file)
```

## Test
```
npm test
node tools/playtest.mjs 3   # headless 3-day run on the real modules
```

## Deployed
- Live (Pages, every merge to main): https://leftbrain847.github.io/life_simulator/
- Living version for the index: `live/Neighborhood.html` (rebuild with `npm run snapshot:build` and copy with the public tag)
- Day snapshot: `snapshots/2026-12-03 - Neighborhood.html` (frozen after its day)

## Ship a sprint day
Set `project` in `sprint.config.json`, build the game as one self-contained page (JS, CSS and a few phone-size people and textures inlined; runs from file:// with no network), then freeze it:
```
npm run snapshot:build                           # -> dist-snapshot/index.html
node scripts/snapshot.mjs dist-snapshot/index.html
node scripts/snapshot.mjs <page.html>            # private
node scripts/snapshot.mjs <page.html> --public   # opts in to the public sprint site
```
Commit `snapshots/` to `main` (via PR). The index's nightly refresh logs the day automatically; public pages still have to pass its UAT and secret scan.
