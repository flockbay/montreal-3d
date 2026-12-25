// The order of the tiles in /textures/walls.webp and /textures/relief.webp.
export const surfaces = [
  "smooth_brick",
  "rough_brick",
  "mixed_brick",
  "long_brick",
  "painted_brick",
  "cut_stone",
  "rough_stone",
  "stucco",
  "siding",
  "panel",
  "concrete",
  "boards",
  "fieldstone",
];
export const metres = 2.44;
// Glass comes after every tile. What hangs behind it is the rest of its number.
export const glazed = 40;
// The window of a shop, after the eight ways a home dresses its own.
export const shopGlass = glazed + 8;

// A box can say more of its surface than the tile that covers it: hundreds name what the weather
// or a mason's chisel did to it.
export const marks = { washed: 100, footing: 200, dressed: 300, dripped: 400 };
/** House numbers come after everything else, each as itself. */
export const numbered = 1000;
/** The tile under a mark. */
export const tileOf = (surface: number) =>
  surface < glazed || surface >= marks.washed ? Math.floor(surface) % 100 : surface;
