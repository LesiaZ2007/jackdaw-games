import type { Terrain } from '../../types';
import type { View } from './project';

/**
 * The paper cut-outs standing on each land: woods, peaks, a brick kiln, wheat, sheep and dunes,
 * cut from the 1519 atlas's own paint and packed in one picture. They are placed so nothing
 * that matters is ever hidden: their tops stop below the tile's far sides (where roads and
 * buildings are), and their feet stand behind the number.
 */

export const SHEET = { src: '/games/catan/scenery.webp', w: 1024, h: 511 };

const CUT = {
  t1: [415, 4, 95, 182],
  t2: [514, 4, 86, 154],
  t3: [882, 4, 82, 128],
  m1: [151, 4, 260, 199],
  m2: [4, 214, 162, 123],
  m3: [170, 214, 149, 110],
  h1: [604, 4, 274, 132],
  h2: [390, 341, 153, 83],
  kiln: [291, 341, 95, 87],
  w1: [323, 214, 207, 97],
  w2: [4, 341, 283, 92],
  w3: [547, 341, 95, 83],
  g1: [759, 341, 260, 74],
  sheep: [646, 341, 109, 79],
  d1: [534, 214, 260, 92],
  d2: [4, 437, 193, 70],
  robber: [4, 4, 143, 206],
} as const satisfies Record<string, readonly [number, number, number, number]>;

export type Cut = keyof typeof CUT;
export const crop = (c: Cut) => CUT[c];

/** A unit of the board is this many pixels of the sheet. */
const PX = 223.2;

type Place = [cut: Cut, x: number, z: number, flip?: true];
const PLACES: Partial<Record<Terrain, Place[]>> = {
  forest: [
    ['t2', -0.2, -0.6],
    ['t2', 0.22, -0.62],
    ['t1', -0.44, -0.4],
    ['t1', 0.03, -0.42],
    ['t2', 0.44, -0.36],
    ['t3', -0.6, -0.08],
    ['t3', 0.62, -0.06],
  ],
  mountains: [
    ['m1', -0.03, -0.58],
    ['m2', -0.4, -0.32],
    ['m3', 0.44, -0.28],
  ],
  hills: [
    ['h1', 0, -0.55],
    ['h2', -0.42, -0.26],
    ['kiln', 0.46, -0.22],
  ],
  fields: [
    ['w1', 0, -0.62],
    ['w2', 0, -0.42],
    ['w3', -0.52, -0.17],
    ['w3', 0.52, -0.17],
  ],
  pasture: [
    ['g1', 0, -0.6],
    ['t3', 0.5, -0.3],
    ['t3', 0.68, -0.1],
    ['sheep', -0.52, -0.2],
    ['sheep', 0.42, 0.44, true],
    ['sheep', -0.3, 0.56],
  ],
  desert: [
    ['d1', 0.05, -0.4],
    ['d2', -0.3, -0.05],
    ['d2', 0.3, 0.3],
  ],
};

/** How far each land's art is pressed down, so it reads as low scenery and not as pieces. */
const LOW: Partial<Record<Terrain, number>> = {
  mountains: 0.72,
  forest: 0.7,
  hills: 0.78,
  fields: 0.85,
  pasture: 0.85,
};

export interface Placed {
  cut: Cut;
  /** From the tile's middle, on the board. */
  x: number;
  z: number;
  /** Its size on screen, before perspective. */
  w: number;
  h: number;
  flip: boolean;
}

/** A land's cut-outs, back to front. */
export function sceneryOf(t: Terrain, v: View): Placed[] {
  const low = LOW[t] ?? 1;
  // How far back on the ground a thing's top seems to lie, per unit of its height.
  const reach = v.up / v.sin;
  return (PLACES[t] ?? [])
    .map(([cut, px, pz, flip]): Placed => {
      const [, , cw, ch] = CUT[cut];
      let w = (cw / PX) * 0.93;
      let h = (ch / PX) * low;
      const x = px * 0.93;
      let z = pz * 0.86 + (t === 'desert' ? 0 : 0.1);
      if (t !== 'desert' && pz > 0.2) {
        w *= 0.92;
        h *= 0.92;
      } else if (t !== 'desert') {
        const back = -0.82 + 0.577 * (Math.abs(x) + w * 0.16);
        const front = -0.19 + Math.max(0, Math.abs(x) - 0.3) * 0.75;
        z = Math.max(z, back + h * reach);
        if (z > front) {
          z = front;
          h *= Math.max(0.5, Math.min(1, (front - back) / (h * reach)));
        }
      }
      return { cut, x, z, w, h: h * v.up, flip: !!flip };
    })
    .sort((a, b) => a.z - b.z);
}
