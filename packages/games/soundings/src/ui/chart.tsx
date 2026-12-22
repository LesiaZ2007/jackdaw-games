import type { CSSProperties, ReactNode } from 'react';

/**
 * The chart itself, drawn from which squares are still covered. Covered squares are land and the
 * edge between land and water is a coast: every square's side gets a small wobble of its own, always
 * the same one, so a shore keeps its shape as the water moves past it.
 */
const wobble = (a: number, b: number) => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return (n - Math.floor(n) - 0.5) * 0.2;
};

/** The outline of the land as closed curves, in squares. Land at the edge runs on under the frame. */
export function coast(land: (x: number, y: number) => boolean, cols: number, rows: number): string {
  const on = (x: number, y: number) =>
    x >= -1 &&
    y >= -1 &&
    x <= cols &&
    y <= rows &&
    land(Math.min(cols - 1, Math.max(0, x)), Math.min(rows - 1, Math.max(0, y)));
  // Sides with land on their right, by where they start.
  type Side = { x: number; y: number; dx: number; dy: number; used?: boolean };
  const from = new Map<string, Side[]>();
  const all: Side[] = [];
  const add = (x: number, y: number, dx: number, dy: number) => {
    const side: Side = { x, y, dx, dy };
    const key = `${x},${y}`;
    from.set(key, [...(from.get(key) ?? []), side]);
    all.push(side);
  };
  for (let y = -1; y <= rows; y++)
    for (let x = -1; x <= cols; x++) {
      if (!on(x, y)) continue;
      if (!on(x, y - 1)) add(x, y, 1, 0);
      if (!on(x + 1, y)) add(x + 1, y, 0, 1);
      if (!on(x, y + 1)) add(x + 1, y + 1, -1, 0);
      if (!on(x - 1, y)) add(x, y + 1, 0, -1);
    }
  const mid = (s: Side) => {
    const w = wobble(s.x * 2 + s.dx, s.y * 2 + s.dy);
    return `${(s.x + s.dx / 2 + s.dy * w).toFixed(3)} ${(s.y + s.dy / 2 + s.dx * w).toFixed(3)}`;
  };
  let d = '';
  for (const first of all) {
    if (first.used) continue;
    let s = first;
    d += `M${mid(s)}`;
    do {
      s.used = true;
      const ex = s.x + s.dx;
      const ey = s.y + s.dy;
      const next = (from.get(`${ex},${ey}`) ?? []).filter((n) => !n.used || n === first);
      // Where two pieces of land meet at a corner, turn right so they stay two islands.
      const cur = s;
      s =
        next.find((n) => n.dx === -cur.dy && n.dy === cur.dx) ??
        next.find((n) => n.dx === cur.dx && n.dy === cur.dy) ??
        next[0] ??
        first;
      const kx = wobble(ex + 91, ey) * 0.7;
      const ky = wobble(ex, ey + 57) * 0.7;
      d += `Q${(ex + kx).toFixed(3)} ${(ey + ky).toFixed(3)} ${mid(s)}`;
    } while (s !== first);
    d += 'Z';
  }
  return d;
}

const TICKS = Array.from({ length: 72 }, (_, i) => i * 5);
/** The compass rose printed under everything, centered on the square you start from. */
function Rose({ x, y }: { x: number; y: number }) {
  return (
    <g className="snd-rose" transform={`translate(${x} ${y})`}>
      <circle r="2.3" />
      <circle r="1.62" />
      {TICKS.map((a) => (
        <line
          key={a}
          y1={-2.3}
          y2={a % 90 === 0 ? -1.62 : a % 30 === 0 ? -1.86 : a % 10 === 0 ? -2.06 : -2.18}
          transform={`rotate(${a})`}
        />
      ))}
      <path d="M0-3.05L.2-2.42H-.2Z" />
    </g>
  );
}

/** The chart's symbol for danger: a cross in a dotted ring. */
export const Danger = () => (
  <svg className="snd-danger" viewBox="-12 -12 24 24" aria-hidden="true">
    <circle r="9.4" />
    <path d="M-5 0H5M0-5V5" />
  </svg>
);
/** A moored mine from above. */
export const Mine = () => (
  <svg className="snd-mine" viewBox="-12 -12 24 24" aria-hidden="true">
    {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
      <path key={a} d="M-1.3-6h2.6v-3.4a1.3 1.3 0 0 0-2.6 0z" transform={`rotate(${a})`} />
    ))}
    <circle r="7" />
  </svg>
);
/** A ship from above, bow to the right. */
export const Ship = ({ sunk }: { sunk?: boolean }) => (
  <svg className={`snd-ship${sunk ? ' is-sunk' : ''}`} viewBox="0 0 40 16" aria-hidden="true">
    <path d="M1 3.2Q1 1 4 1H24Q34 2 39.4 8 34 14 24 15H4Q1 15 1 12.8Z" />
    <path className="snd-ship__deck" d="M7 5h8v6H7zM19 4.4h5v7.2h-5z" />
  </svg>
);

export function Chart({
  cols,
  rows,
  covered,
  rose,
  turned,
  wash,
  children,
  label,
}: {
  cols: number;
  rows: number;
  covered: boolean[];
  rose?: number;
  /** Lying on its side, for a wide screen: columns become rows. */
  turned?: boolean;
  /** Squares the water has just reached, and how long after the tap it gets to each. */
  wash?: { cell: number; delay: number }[];
  children?: ReactNode;
  label?: string;
}) {
  const w = turned ? rows : cols;
  const h = turned ? cols : rows;
  const at = (i: number): [number, number] => {
    const x = i % cols;
    const y = Math.floor(i / cols);
    return turned ? [y, x] : [x, y];
  };
  const land = coast((x, y) => covered[turned ? x * cols + y : y * cols + x]!, w, h);
  const [rx, ry] = at(rose ?? 0);
  return (
    <div
      className="snd-chart"
      style={{ '--cols': w, '--rows': h } as CSSProperties}
      role="group"
      aria-label={label}
    >
      <svg className="snd-map" viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
        {rose !== undefined && <Rose x={rx + 0.5} y={ry + 0.5} />}
        <path className="snd-line" d={land} strokeWidth="1.05" />
        <path className="snd-shoal" d={land} strokeWidth="1" />
        <path className="snd-line" d={land} strokeWidth=".53" />
        <path className="snd-shallow" d={land} strokeWidth=".48" />
        <path className="snd-land" d={land} />
        {wash?.map(({ cell, delay }) => {
          const [x, y] = at(cell);
          return (
            <rect
              key={cell}
              className="snd-wash"
              x={x - 0.06}
              y={y - 0.06}
              width="1.12"
              height="1.12"
              rx=".3"
              style={{ animationDelay: `${delay}ms` }}
            />
          );
        })}
      </svg>
      {children}
    </div>
  );
}
