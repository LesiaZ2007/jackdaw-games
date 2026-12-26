/**
 * The island is seen from a fixed spot above and in front of it, so a tilt is all the "3D" the
 * board needs: one function takes a place on the flat board, and a height above the sea, to a
 * place on the screen. Portrait screens look down more steeply than laptops and TVs do.
 */

export interface View {
  sin: number;
  cos: number;
  /** The row of the board the eye is on; one tile side there is one unit on screen. */
  aim: number;
  dist: number;
  /** How tall upright art stands for each unit of its height. */
  up: number;
  /** How much larger than life the pieces are drawn: phones need them bigger. */
  piece: number;
  /** A number disc's radius. */
  disc: number;
  wide: boolean;
}

export interface Point {
  x: number;
  y: number;
  /** How large things are drawn there. */
  k: number;
}

/** The land's top, and a tile's, above the sea (a tile's side is 1). */
export const LAND = 0.46;
export const TILE = 0.51;

/** Boards wider than this get the lower, wider view. */
export const WIDE = 1.15;

export function viewOf(bounds: readonly [number, number, number, number], wide: boolean): View {
  const [, y0, , y1] = bounds;
  const tilt = ((wide ? 47 : 58) * Math.PI) / 180;
  return {
    sin: Math.sin(tilt),
    cos: Math.cos(tilt),
    aim: (y0 + y1) / 2,
    // The same slight perspective whatever the board's size.
    dist: ((wide ? 20.6 : 30) * (y1 - y0)) / 8,
    up: wide ? 0.75 : 0.68,
    piece: wide ? 1.16 : 1.36,
    disc: wide ? 0.3 : 0.33,
    wide,
  };
}

/** Where a point of the board (x, z), h above the sea, is on the screen. */
export function project(v: View, x: number, z: number, h = 0): Point {
  const dz = z - v.aim;
  const k = v.dist / (v.dist - (h * v.sin + dz * v.cos));
  return { x: x * k, y: (dz * v.sin - h * v.cos) * k, k };
}

/** A path through points, closed. */
export const ring = (pts: readonly { x: number; y: number }[]): string =>
  pts.length ? `M${pts.map((p) => `${p.x.toFixed(3)} ${p.y.toFixed(3)}`).join('L')}Z` : '';

/** Whether a point is inside a polygon. */
export function inside(
  p: { x: number; y: number },
  poly: readonly { x: number; y: number }[],
): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x)
      hit = !hit;
  }
  return hit;
}
