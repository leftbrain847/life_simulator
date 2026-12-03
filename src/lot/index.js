// The lot model (pure): grid, walls, doors/windows, floors, rooms, stairs, roof, placement rules, walking, prices,
// starter homes. Edits are pure functions that return a new Lot (undo = keep the old one); invalid edits throw a
// LotError whose .reason is a short sentence for the player, and every edit has a check*() twin that does not throw.
import { _setRoomsImpl } from './model.js';
import { rooms } from './rooms.js';

_setRoomsImpl((lot, level) => rooms(lot, level));

export { LOT, WALL_MATERIALS, FLOOR_MATERIALS, MATERIAL_BY_ID, ROOM_RULES, EMPTY_LOTS } from './config.js';
export {
  LotError, useCatalog, catalogMap, itemOf, wallLen, wallDir, sideNormal, unitsOf, wallUnits, unitMap, projectOnWall,
  solidPieces, openingSpec, openingSpan, footprintRect, localToWorld, spotsWorld, rotDims, rotFace, edgeOf, layerOf,
  tileKey, parseKey,
} from './geom.js';
export {
  emptyLot, normalizeLot, cloneLot, checkWall, addWall, addRoomWalls, removeWall, eraseWalls, findWall, checkOpening,
  addOpening, removeOpening, flipOpening, paintWall, paintWalls, checkFloor, setFloor, setFloors, fillFloor,
  checkStairs, addStairs, removeStairs, stairsRect, stairsEnds, stairsTiles, setRoof, addFence, removeFence,
  addLandscape, removeLandscape, sideMaterial, supportTiles,
} from './model.js';
export { rooms, roomAt, regions, regionAt, wallSides, roomWallSides, triOf } from './rooms.js';
export { canPlace, doorTiles } from './place.js';
export { walkGrid, findPath, createNav, unreachableObjects, cellOf, pathLength, DIRS } from './walk.js';
export { roofPlan, roofArea } from './roof.js';
export { editCost, lotValue, structureValue, wallCost, floorCost, paintCost, openingPrice, stairsPrice } from './value.js';
export { starterHomes, emptyLots, neighborhoodLots } from './starters.js';
