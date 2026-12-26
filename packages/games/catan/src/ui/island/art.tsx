import type { ReactNode } from 'react';
import type { Knight, Track } from '../../ck';

/**
 * The pieces, drawn after the 1519 atlas's painted towns: stepped gables and tiled roofs, round
 * towers behind a curtain wall. A hundred units are one tile side; every piece stands on 0,0.
 * Each is a list of parts, so a part can rise, drop or unfold on its own: the parts' outlines are
 * laid down first in ink, then in cream (the cut edge), then the art goes on top.
 */

export interface Part {
  /** What it is, for the building animations. */
  is: string;
  outline: string;
  art: ReactNode;
}

type Map2 = (x: number, y: number) => [number, number];
type Pt = readonly [number, number];

const n = (v: number) => +v.toFixed(2);
/** A path from letters and numbers, every point put through `at`. */
function path(at: Map2, ...cmds: (string | number)[]): string {
  let out = '';
  for (let i = 0; i < cmds.length;) {
    const c = cmds[i]!;
    if (typeof c === 'string') {
      out += c;
      i++;
    } else {
      const [x, y] = at(c, cmds[i + 1] as number);
      out += `${n(x)} ${n(y)} `;
      i += 2;
    }
  }
  return out;
}
const poly = (at: Map2, pts: readonly Pt[]) =>
  path(at, 'M', ...pts[0]!, ...pts.slice(1).flatMap((p) => ['L', ...p]), 'Z');

/** Rows of tiles down a roof (a-b is the ridge, d-c the eaves). */
function tiles(at: Map2, [a, b, c, d]: readonly [Pt, Pt, Pt, Pt], rows: number, across = 8) {
  const on = (u: number, v: number): Pt => [
    (a[0] + (b[0] - a[0]) * u) * (1 - v) + (d[0] + (c[0] - d[0]) * u) * v,
    (a[1] + (b[1] - a[1]) * u) * (1 - v) + (d[1] + (c[1] - d[1]) * u) * v,
  ];
  let out = '';
  for (let r = 1; r < rows; r++) {
    for (let i = 0; i < across; i++) {
      const u0 = Math.max(0, (i + (r % 2) / 2) / across);
      const u1 = Math.min(1, (i + 1 + (r % 2) / 2) / across);
      if (u0 >= 1) continue;
      const p = on(u0, r / rows);
      const q = on(u1, r / rows);
      out += path(at, 'M', ...p, 'Q', (p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 0.035, ...q);
    }
  }
  return out;
}

const slit = (at: Map2, x: number, y: number, w: number, h: number) =>
  path(
    at,
    'M',
    x - w / 2,
    y + h / 2,
    'L',
    x - w / 2,
    y - h * 0.2,
    'Q',
    x - w / 2,
    y - h * 0.6,
    x,
    y - h * 0.6,
    'Q',
    x + w / 2,
    y - h * 0.6,
    x + w / 2,
    y - h * 0.2,
    'L',
    x + w / 2,
    y + h / 2,
    'Z',
  );

function Roof({ at, p, rows }: { at: Map2; p: readonly [Pt, Pt, Pt, Pt]; rows: number }) {
  const d = poly(at, p);
  const ridge = path(
    at,
    'M',
    p[0][0] + 0.01,
    p[0][1] + 0.035,
    'L',
    p[1][0] - 0.01,
    p[1][1] + 0.035,
  );
  return (
    <>
      <path d={d} className="isl-c" />
      <path d={tiles(at, p, rows)} className="isl-tiles" />
      <path d={ridge} className="isl-ridge" />
      <path d={d} className="isl-line" />
    </>
  );
}

/* ---------- The house ---------- */

const H: Map2 = (x, y) => [(x - 0.5) * 56, (y - 1) * 35];
const GABLE: Pt[] = [
  [0.03, 1],
  [0.03, 0.62],
  [0.1, 0.62],
  [0.1, 0.47],
  [0.15, 0.47],
  [0.15, 0.32],
  [0.2, 0.32],
  [0.2, 0.1],
  [0.29, 0.1],
  [0.29, 0.32],
  [0.34, 0.32],
  [0.34, 0.47],
  [0.4, 0.47],
  [0.4, 0.62],
  [0.46, 0.62],
  [0.46, 1],
];
const LONG: Pt[] = [
  [0.42, 0.55],
  [0.95, 0.55],
  [0.95, 1],
  [0.42, 1],
];
const CHIMNEY: Pt[] = [
  [0.7, 0.02],
  [0.8, 0.02],
  [0.8, 0.3],
  [0.7, 0.3],
];
const HOUSE_ROOF = [
  [0.23, 0.13],
  [0.83, 0.13],
  [1, 0.64],
  [0.47, 0.64],
] as const;
const FOOT: Pt[] = [
  [0.03, 0.86],
  [0.95, 0.86],
  [0.95, 1],
  [0.03, 1],
];

export const HOUSE: Part[] = [
  {
    is: 'walls',
    outline: poly(H, LONG),
    art: (
      <>
        <path d={poly(H, LONG)} className="isl-side isl-line" />
        <path
          d={slit(H, 0.6, 0.76, 0.07, 0.11) + slit(H, 0.8, 0.76, 0.07, 0.11)}
          className="isl-dark"
        />
      </>
    ),
  },
  {
    is: 'roof',
    outline: poly(H, CHIMNEY) + poly(H, HOUSE_ROOF),
    art: (
      <>
        <path d={poly(H, CHIMNEY)} className="isl-wall isl-line" />
        <Roof at={H} p={HOUSE_ROOF} rows={4} />
      </>
    ),
  },
  {
    is: 'walls',
    outline: poly(H, GABLE),
    art: (
      <>
        <path d={poly(H, GABLE)} className="isl-wall isl-line" />
        <path d={slit(H, 0.245, 0.52, 0.07, 0.13)} className="isl-dark" />
      </>
    ),
  },
  {
    is: 'foot',
    outline: poly(H, FOOT),
    art: (
      <>
        <path d={poly(H, FOOT)} className="isl-c isl-line" />
        <path
          d={path(
            H,
            'M',
            0.17,
            1,
            'L',
            0.17,
            0.8,
            'Q',
            0.17,
            0.68,
            0.245,
            0.68,
            'Q',
            0.32,
            0.68,
            0.32,
            0.8,
            'L',
            0.32,
            1,
            'Z',
          )}
          className="isl-d isl-line"
        />
      </>
    ),
  },
];

/* ---------- The city ---------- */

/** The keep's own drawing, 1 by 1, standing a little behind the curtain wall. */
const K: Map2 = (x, y) => [(x - 0.5) * 64, (y - 1) * 45 - 8];
const RATIO = 68 / 64;

function tower(is: string, x: number, y: number, w: number, cap: number, window: number): Part {
  const l = x - w / 2;
  const r = x + w / 2;
  const e = w * 0.16;
  const t = w * RATIO;
  const body: Pt[] = [
    [l, y],
    [r, y],
    [r, 1],
    [l, 1],
  ];
  const lip: Pt[] = [
    [l - e, y - t * 0.24],
    [r + e, y - t * 0.24],
    [r + e * 0.9, y + t * 0.1],
    [l - e * 0.9, y + t * 0.1],
  ];
  const base = y - t * 0.22;
  const cone = path(
    K,
    'M',
    l - e * 1.3,
    base,
    'Q',
    x - w * 0.2,
    base - cap * 0.45,
    x,
    base - cap,
    'Q',
    x + w * 0.2,
    base - cap * 0.45,
    r + e * 1.3,
    base,
    'Q',
    x,
    y - t * 0.02,
    l - e * 1.3,
    base,
    'Z',
  );
  const dim = path(
    K,
    'M',
    x + w * 0.1,
    base + t * 0.1,
    'Q',
    x + w * 0.12,
    base - cap * 0.4,
    x,
    base - cap,
    'Q',
    x + w * 0.2,
    base - cap * 0.45,
    r + e * 1.3,
    base,
    'Q',
    x + w * 0.4,
    base + t * 0.08,
    x + w * 0.1,
    base + t * 0.1,
    'Z',
  );
  return {
    is,
    outline: poly(K, body) + poly(K, lip) + cone,
    art: (
      <>
        <path d={poly(K, body)} className="isl-wall" />
        <path
          d={poly(K, [
            [x + w * 0.16, y],
            [r, y],
            [r, 1],
            [x + w * 0.16, 1],
          ])}
          className="isl-round"
        />
        <path d={poly(K, body)} className="isl-line" />
        <path d={poly(K, lip)} className="isl-wall isl-line" />
        <path d={cone} className="isl-c" />
        <path d={dim} className="isl-d isl-half" />
        <path
          d={path(
            K,
            'M',
            x - w * 0.08,
            base - cap * 0.62,
            'Q',
            x - w * 0.18,
            base - cap * 0.34,
            x - w * 0.36,
            base - cap * 0.04,
          )}
          className="isl-ridge"
        />
        <path d={cone} className="isl-line" />
        <path d={slit(K, x, y + window, w * 0.27, 0.09)} className="isl-dark" />
      </>
    ),
  };
}

const C: Map2 = (x, y) => [(x - 0.5) * 67.7, (y - 1) * 18.3];
const BATTLEMENT: Pt[] = [[0, 1]];
for (let i = 0; i < 9; i++) {
  BATTLEMENT.push([i / 9, 0], [(i + 0.55) / 9, 0]);
  if (i < 8) BATTLEMENT.push([(i + 0.55) / 9, 0.2], [(i + 1) / 9, 0.2]);
}
BATTLEMENT.push([8.55 / 9, 1]);
const BAND: Pt[] = [
  [0, 0.72],
  [0.95, 0.72],
  [0.95, 1],
  [0, 1],
];
const HALL_L = [
  [0.22, 0.55],
  [0.4, 0.55],
  [0.46, 0.78],
  [0.14, 0.78],
] as const;
const HALL_R = [
  [0.6, 0.55],
  [0.78, 0.55],
  [0.86, 0.78],
  [0.54, 0.78],
] as const;
const HALL: Pt[] = [
  [0.1, 0.78],
  [0.9, 0.78],
  [0.9, 1],
  [0.1, 1],
];
const banner = (x: number): Pt[] => [
  [x - 0.075, 0.27],
  [x + 0.075, 0.27],
  [x + 0.075, 0.8],
  [x, 0.95],
  [x - 0.075, 0.8],
];

export const CASTLE: Part[] = [
  tower('tower-1', 0.16, 0.42, 0.15, 0.2, 0.12),
  tower('tower-3', 0.84, 0.42, 0.15, 0.2, 0.12),
  tower('tower-2', 0.5, 0.3, 0.21, 0.24, 0.13),
  {
    is: 'hall',
    outline: poly(K, HALL_L) + poly(K, HALL_R) + poly(K, HALL),
    art: (
      <>
        <Roof at={K} p={HALL_L} rows={3} />
        <Roof at={K} p={HALL_R} rows={3} />
        <path d={poly(K, HALL)} className="isl-side isl-line" />
      </>
    ),
  },
  {
    is: 'curtain',
    outline: poly(C, BATTLEMENT),
    art: (
      <>
        <path d={poly(C, BATTLEMENT)} className="isl-wall isl-line" />
        <path d={poly(C, BAND)} className="isl-c isl-line" />
        <path
          d={path(
            C,
            'M',
            0.38,
            1,
            'L',
            0.38,
            0.62,
            'Q',
            0.38,
            0.26,
            0.48,
            0.26,
            'Q',
            0.58,
            0.26,
            0.58,
            0.62,
            'L',
            0.58,
            1,
            'Z',
          )}
          className="isl-dark isl-line"
        />
      </>
    ),
  },
  {
    is: 'banners',
    outline: '',
    art: <path d={poly(C, banner(0.2)) + poly(C, banner(0.76))} className="isl-c isl-line" />,
  },
];

/** Cities & Knights' city wall: a long rampart in front of the city. */
const W: Map2 = (x, y) => [(x - 0.5) * 88, (y - 1) * 13 + 5];
const RAMPART: Pt[] = [[0, 1]];
for (let i = 0; i < 11; i++) {
  RAMPART.push([i / 11, 0], [(i + 0.6) / 11, 0]);
  RAMPART.push([(i + 0.6) / 11, 0.3], [(i + 1) / 11, 0.3]);
}
RAMPART.push([1, 1]);
export const WALLED: Part = {
  is: 'rampart',
  outline: poly(W, RAMPART),
  art: (
    <>
      <path d={poly(W, RAMPART)} className="isl-stone isl-line" />
      <path
        d={path(
          W,
          'M',
          0.02,
          0.62,
          'L',
          0.98,
          0.62,
          'M',
          0.12,
          0.62,
          'L',
          0.12,
          1,
          'M',
          0.34,
          0.62,
          'L',
          0.34,
          1,
          'M',
          0.66,
          0.62,
          'L',
          0.66,
          1,
          'M',
          0.88,
          0.62,
          'L',
          0.88,
          1,
          'M',
          0.23,
          0.3,
          'L',
          0.23,
          0.62,
          'M',
          0.5,
          0.3,
          'L',
          0.5,
          0.62,
          'M',
          0.77,
          0.3,
          'L',
          0.77,
          0.62,
        )}
        className="isl-tiles isl-tiles--stone"
      />
    </>
  ),
};

/** A metropolis flies a big banner in its track's color from its right tower, clear of the number
 * behind it. */
export const metropolis = (track: Track): Part => ({
  is: 'metro',
  outline: 'M25.4 -30V-72H28.6V-30ZM28 -72H52L46 -63L52 -54H28Z',
  art: (
    <>
      <path d="M27 -30V-72" className="isl-pole" />
      <path
        d="M28 -72H52L46 -63L52 -54H28Z"
        className="isl-line"
        style={{ fill: `var(--ctn-${track})` }}
      />
    </>
  ),
});

/* ---------- Ships, knights, the merchant ---------- */

const HULL = 'M-27 -11L-22 -13V-9H15V-15L27 -17Q24 -2 15 0H-15Q-25 -2 -27 -11Z';
const SAIL = 'M-15 -39Q0 -36 16 -39Q21 -26 16 -14Q0 -11 -15 -14Q-11 -26 -15 -39Z';
export const COG: Part[] = [
  {
    is: 'ship',
    outline: `${HULL}${SAIL}M-1.4 -46H1.4V-8H-1.4Z`,
    art: (
      <>
        <path d="M0 -8V-46" className="isl-pole" />
        <path d={HULL} className="isl-c isl-line" />
        <path d="M-25 -7Q0 -3 25 -9" className="isl-tiles isl-tiles--hull" />
        <path d={SAIL} className="isl-sail isl-line" />
        <path d="M-12.2 -30.5Q0 -28 18.4 -30.5L19 -22Q0 -19.5 -12 -22Z" className="isl-c" />
      </>
    ),
  },
];
export const PIRATE: Part[] = [
  {
    is: 'ship',
    outline: `${HULL}${SAIL}M-1.4 -46H1.4V-8H-1.4Z`,
    art: (
      <>
        <path d="M0 -8V-46" className="isl-pole" />
        <path d={HULL} className="isl-black isl-line" />
        <path d={SAIL} className="isl-black isl-line" />
        <path
          d="M1 -33a6 5.4 0 0 1 3.6 9.6v2.6h-7.2v-2.6A6 5.4 0 0 1 1 -33ZM-1.6 -28.6a1.3 1.3 0 1 0 .1 0ZM3.4 -28.6a1.3 1.3 0 1 0 .1 0Z"
          className="isl-bone"
        />
      </>
    ),
  },
];

const SHIELD = 'M-15 -33H15V-17Q15 -5 0 0Q-15 -5 -15 -17Z';
const SWORD = 'M-1.8 -52H1.8V-34H-1.8ZM-6 -40H6V-36.5H-6Z';
export const knight = (k: Pick<Knight, 'level' | 'active'>): Part[] => [
  {
    is: 'knight',
    outline: k.active ? SHIELD + SWORD : SHIELD,
    art: (
      <>
        {k.active && <path d={SWORD} className="isl-stone isl-line" />}
        <path d={SHIELD} className={k.active ? 'isl-c isl-line' : 'isl-resting isl-line'} />
        {Array.from({ length: k.level }, (_, i) => {
          const y = -17 - (i - (k.level - 1) / 2) * 7.6;
          return (
            <path
              key={i}
              d={`M-9 ${n(y - 3)}L0 ${n(y + 2)}L9 ${n(y - 3)}V${n(y + 0.8)}L0 ${n(y + 5.8)}L-9 ${n(y + 0.8)}Z`}
              className="isl-chevron"
            />
          );
        })}
      </>
    ),
  },
];

const AWNING =
  'M-19 -26L-14 -37H14L19 -26V-21Q15.8 -16 12.6 -21Q9.4 -16 6.3 -21Q3.2 -16 0 -21Q-3.2 -16 -6.3 -21Q-9.4 -16 -12.6 -21Q-15.8 -16 -19 -21Z';
export const STALL: Part[] = [
  {
    is: 'stall',
    outline: `${AWNING}M-15 -24H15V0H-15Z`,
    art: (
      <>
        <path d="M-15 -24H15V0H-15Z" className="isl-side isl-line" />
        <path d="M-15 -11H15V0H-15Z" className="isl-wall isl-line" />
        <path
          d="M-10 -14a3 3 0 0 1 6 0ZM-3 -14a3 3 0 0 1 6 0ZM4 -14a3 3 0 0 1 6 0Z"
          className="isl-d"
        />
        <path d={AWNING} className="isl-sail" />
        <path
          d="M-14 -37H-8.4L-11 -26V-19Q-15.8 -16 -19 -21V-26ZM-2.8 -37H2.8L4 -26V-19Q0 -17 -4 -19V-26ZM8.4 -37H14L19 -26V-21Q15.8 -16 11 -19V-26Z"
          className="isl-c"
        />
        <path d={AWNING} className="isl-line" />
      </>
    ),
  },
];

/** A piece from its parts. Its color comes from the `--c` set around it. */
export function Piece({ parts, className }: { parts: readonly Part[]; className?: string }) {
  return (
    <g className={className ? `isl-piece ${className}` : 'isl-piece'}>
      {(['ink', 'cut'] as const).map((edge) => (
        <g key={edge} className={`isl-${edge}`}>
          {parts.map((p, i) =>
            p.outline ? (
              <path key={i} d={p.outline} className={`isl-part isl-part--${p.is}`} />
            ) : null,
          )}
        </g>
      ))}
      {parts.map((p, i) => (
        <g key={i} className={`isl-part isl-part--${p.is}`}>
          {p.art}
        </g>
      ))}
    </g>
  );
}
