# Assets: credits and licences

Everything under `public/assets/` is free to ship in a public repo.

## Textures (`tex/`), Poly Haven (CC0), https://polyhaven.com
Copied from world_builder `public/street/tex/` at commit a5d559c (world_builder downloaded them from Poly Haven at 1k;
`s/` holds the 512 px phone versions). Maps: `diff` (colour), `nor` (OpenGL normal), `arm` (AO, roughness, metalness).
- red_brick_03: the `brick_red` wall
- brushed_concrete: the `concrete` floor (driveways)
- painted_plaster_wall: the surface relief under every painted wall

## Made here
All other wall and floor materials (paint colours, wallpapers, lap siding, wall tile, oak panelling, oak and walnut
planks, floor tiles, carpets, lawn, pavers; the concrete colour, with the brushed_concrete relief), roofs, doors, windows, stairs, fences, trees and shrubs are procedural
(`src/render/materials.js`, `src/render/lot_view.js`).
