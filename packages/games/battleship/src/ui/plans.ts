import { SHIPS, type ShipId } from '../fleet';

/** Along the ship from the bow, then across it, in squares. */
export type Pt = [number, number];

export interface Plan {
  len: number;
  /** The deck's edge. */
  hull: Pt[];
  /** How high the deck stands off the water. */
  deck: number;
  wood: string;
  /** Raised works: footprint, bottom, top. */
  works: { at: Pt[]; from: number; to: number }[];
  /** Turrets: place along the deck, radius, barrels, and how far it's raised. */
  guns: { u: number; r: number; barrels: number; lift: number }[];
}

const HALF: Record<ShipId, number> = {
  carrier: 0.36,
  battleship: 0.38,
  cruiser: 0.31,
  submarine: 0.25,
  destroyer: 0.28,
};

function hullOf(id: ShipId, len: number): Pt[] {
  const beam = (t: number) => {
    if (id === 'carrier') return t < 0.06 ? 0.72 + t * 4.6 : 1;
    if (id === 'submarine') return Math.sqrt(1 - (2 * t - 1) ** 4);
    if (t < 0.34) return Math.sin(((t / 0.34) * Math.PI) / 2) ** 0.8;
    return t > 0.86 ? 1 - (t - 0.86) * 2.2 : 1;
  };
  const side = (sign: number): Pt[] =>
    Array.from({ length: 17 }, (_, i) => [
      0.08 + (i / 16) * (len - 0.16),
      sign * HALF[id] * beam(i / 16),
    ]);
  return [...side(-1), ...side(1).reverse()];
}

export const circle = (u: number, v: number, r: number, n = 12): Pt[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return [u + Math.cos(a) * r, v + Math.sin(a) * r];
  });
const block = (a: number, b: number, c: number, d: number): Pt[] => [
  [a, c],
  [b, c],
  [b, d],
  [a, d],
];
const work = (at: Pt[], from: number, to: number) => ({ at, from, to });
const gun = (u: number, r: number, barrels: number, lift = 0) => ({ u, r, barrels, lift });

const FITTINGS: Record<ShipId, Pick<Plan, 'deck' | 'wood' | 'works' | 'guns'>> = {
  carrier: {
    deck: 0.3,
    wood: '#a9744f',
    works: [
      work(block(3, 3.75, -0.36, -0.17), 0.3, 0.62),
      work(block(3.15, 3.45, -0.33, -0.2), 0.62, 0.84),
      work(circle(3.62, -0.265, 0.06), 0.62, 0.8),
    ],
    guns: [],
  },
  battleship: {
    deck: 0.3,
    wood: '#8a5e4a',
    works: [
      work(block(1.7, 2.75, -0.2, 0.2), 0.3, 0.43),
      work(block(1.8, 2.15, -0.14, 0.14), 0.43, 0.72),
      work(circle(2.45, 0, 0.1), 0.43, 0.78),
    ],
    guns: [gun(0.85, 0.17, 3), gun(1.32, 0.17, 3, 0.09), gun(3.28, 0.17, 3)],
  },
  cruiser: {
    deck: 0.26,
    wood: '#ad7d5c',
    works: [
      work(block(1.1, 2, -0.15, 0.15), 0.26, 0.37),
      work(block(1.18, 1.46, -0.11, 0.11), 0.37, 0.6),
      work(circle(1.75, 0, 0.08), 0.37, 0.64),
    ],
    guns: [gun(0.72, 0.14, 2), gun(2.4, 0.14, 2)],
  },
  submarine: {
    deck: 0.17,
    wood: '#8a5e4a',
    works: [
      work(
        circle(1.3, 0, 0.13).map(([u, v]): Pt => [1.3 + (u - 1.3) * 2.1, v]),
        0.17,
        0.42,
      ),
      work(block(1.12, 1.24, -0.3, 0.3), 0.3, 0.33),
      work(block(2.6, 2.78, -0.27, 0.27), 0.1, 0.14),
    ],
    guns: [],
  },
  destroyer: {
    deck: 0.22,
    wood: '#a9744f',
    works: [
      work(block(0.8, 1.25, -0.12, 0.12), 0.22, 0.44),
      work(circle(1.38, 0, 0.065), 0.22, 0.5),
    ],
    guns: [gun(0.5, 0.1, 1), gun(1.62, 0.1, 1)],
  },
};

export const PLANS = Object.fromEntries(
  SHIPS.map(({ id, len }) => [id, { len, hull: hullOf(id, len), ...FITTINGS[id] }]),
) as Record<ShipId, Plan>;

/** The ship from above as an SVG path, bow at the left, for the dock and the fleet lists. */
export const OUTLINE = Object.fromEntries(
  SHIPS.map(({ id }) => [
    id,
    `M${PLANS[id].hull.map((p) => p.map((n) => n.toFixed(2)).join(' ')).join('L')}Z`,
  ]),
) as Record<ShipId, string>;
