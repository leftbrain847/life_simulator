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

## People and sky (creator area: `people/`, `hdri/`)
Copied from world_builder `public/street/` at commit a5d559c, where they were built by its `tools/street/` scripts.

- **MakeHuman (CC0)**, https://static.makehumancommunity.org: base mesh, targets, cmu_mb rig and weights (MPFB2 data,
  assets CC0); system assets pack (CC0): skins, eyes, eyebrows, eyelashes, bob02, ponytail01, short01, short02,
  shoes01-04, female_elegantsuit01, male_casualsuit03, male_casualsuit05, male_worksuit01; community packs, each
  downloaded as its pack's CC0 zip: hair01/rehmanpolanski_hair_bun_brown, hair01/elvs_reverse_french_braid_bun,
  hair01/elvs_double_mh_braid (texture), hair01/toigo_curled_under_bob, hair01/toigo_inverted_bob_with_bangs (texture),
  dress01/toigo_shift_dress, dress01/toigo_dress_with_tiered_skirt, pants01/toigo_wool_pants,
  shirts01/toigo_basic_tucked_t-shirt, shirts01/toigo_fisherman_sweater, shoes01/toigo_ankle_boots_male,
  shoes01/toigo_ankle_boots_female, shoes01/toigo_flats, shoes01/cortu_t-bar, suits01/toigo_male_suit_3,
  suits01/toigo_female_double-breasted_suit. People shipped: amos, clara, hattie, henry, jake, lin, mae, otis, ruth,
  silas, walter (`people/<id>/`, phone copies in `people/<id>/s/`), and the morph library `people/morphs.gltf`.
- **Motion capture** (the walk, run and talk clips inside each person): Carnegie Mellon University Graphics Lab Motion
  Capture Database, http://mocap.cs.cmu.edu. "The data used in this project was obtained from mocap.cs.cmu.edu. The
  database was created with funding from NSF EIA-0196217." BVH conversion by B. Hahne (cgspeed). Clips 009/09_02,
  018/18_08, 035/35_01, 035/35_03, 077/77_02, 111/111_28.
- Every other Neighbor motion (idle, sit, sleep, eat, cook, wave, dance and the rest) is this game's own work, keyed
  in `src/render/people/motions.js` and baked at run time with 3d_engine's motion_author.
- **Poly Haven (CC0)**, https://polyhaven.com: sky `hdri/sky.hdr` (kloofendal_48d_partly_cloudy_puresky, shipped at 1k).
