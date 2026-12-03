// The material kit: every wall and floor finish the game offers, by id, with its name, price and swatch colour.
// Pure data (no three) so the lot model's game config, the build tools and materials.js share one table.
// Wall materials: price is per metre of wall side. color is the swatch / fallback colour.
export const WALL_MATERIALS = [
  { id: 'paint_white', name: 'Chalk White Paint', price: 2, color: '#f1efe9', kind: 'paint' },
  { id: 'paint_cream', name: 'Cream Paint', price: 2, color: '#efe4cc', kind: 'paint' },
  { id: 'paint_sage', name: 'Sage Paint', price: 3, color: '#a9b79a', kind: 'paint' },
  { id: 'paint_sky', name: 'Sky Paint', price: 3, color: '#a9c6dc', kind: 'paint' },
  { id: 'paint_blush', name: 'Blush Paint', price: 3, color: '#e7bfb3', kind: 'paint' },
  { id: 'paint_charcoal', name: 'Charcoal Paint', price: 3, color: '#45484d', kind: 'paint' },
  { id: 'wallpaper_stripe', name: 'Striped Wallpaper', price: 6, color: '#d9d2bf', kind: 'wallpaper' },
  { id: 'wallpaper_floral', name: 'Floral Wallpaper', price: 7, color: '#c9cfbf', kind: 'wallpaper' },
  { id: 'brick_red', name: 'Red Brick', price: 14, color: '#9a4a38', kind: 'brick' },
  { id: 'siding_white', name: 'White Lap Siding', price: 8, color: '#eceae4', kind: 'siding' },
  { id: 'siding_blue', name: 'Harbor Blue Siding', price: 8, color: '#7d97ad', kind: 'siding' },
  { id: 'siding_grey', name: 'Slate Grey Siding', price: 8, color: '#8d9096', kind: 'siding' },
  { id: 'tile_white', name: 'White Wall Tile', price: 10, color: '#f3f3f1', kind: 'tile' },
  { id: 'wood_panel', name: 'Oak Panelling', price: 12, color: '#b08a5e', kind: 'wood' },
];

// Floor materials: price is per tile.
export const FLOOR_MATERIALS = [
  { id: 'oak_planks', name: 'Oak Planks', price: 12, color: '#c49a6c', kind: 'wood' },
  { id: 'walnut_planks', name: 'Walnut Planks', price: 16, color: '#7a5539', kind: 'wood' },
  { id: 'tile_white', name: 'White Tile', price: 10, color: '#eeeeea', kind: 'tile' },
  { id: 'tile_checker', name: 'Checker Tile', price: 10, color: '#cfcfcf', kind: 'tile' },
  { id: 'tile_slate', name: 'Slate Tile', price: 14, color: '#5d6268', kind: 'tile' },
  { id: 'carpet_beige', name: 'Beige Carpet', price: 8, color: '#d8c8ad', kind: 'carpet' },
  { id: 'carpet_blue', name: 'Blue Carpet', price: 8, color: '#5f7899', kind: 'carpet' },
  { id: 'concrete', name: 'Concrete', price: 4, color: '#b5b3ad', kind: 'stone' },
  { id: 'grass', name: 'Lawn', price: 1, color: '#6b9a45', kind: 'grass' },
  { id: 'stone_patio', name: 'Stone Pavers', price: 9, color: '#8c867c', kind: 'stone' },
];

export const MATERIAL_BY_ID = {
  wall: Object.fromEntries(WALL_MATERIALS.map((m) => [m.id, m])),
  floor: Object.fromEntries(FLOOR_MATERIALS.map((m) => [m.id, m])),
};
