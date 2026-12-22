import type { Laid } from '../tiles';

/** A tile on the felt, in half-tile units from the first tile's center. `turn` is in degrees. */
export interface Spot {
  x: number;
  y: number;
  turn: number;
}
/** An open end: where the next tile would touch, and which way the line runs there. */
export interface Tip {
  x: number;
  y: number;
  dx: number;
  dy: number;
}
export interface Snake {
  spots: Spot[];
  tips: { left: Tip; right: Tip } | null;
  box: { x: number; y: number; w: number; h: number };
}

/**
 * Lays tiles outward from the first one: right, then down and back, row under row. The left arm
 * is the same walk turned half around, so tiles already down never move as the line grows.
 */
function arm(tiles: { near: number; far: number }[], from: number, half: number) {
  const spots: Spot[] = [];
  let x = from,
    y = 0,
    dx = 1,
    below = 0.5;
  for (const t of tiles) {
    const cross = t.near === t.far;
    const long = cross ? 1 : 2;
    if (dx * x + long > half) {
      // Turn the corner under the last tile, then run back the other way.
      const cx = x - dx * 0.5;
      const top = y + below;
      spots.push({ x: cx, y: top + 1, turn: 0 });
      y = top + 1.5;
      dx = -dx;
      x = cx + dx * 0.5;
      below = 0.5;
      continue;
    }
    spots.push({ x: x + (dx * long) / 2, y, turn: cross ? 0 : dx > 0 ? -90 : 90 });
    x += dx * long;
    below = cross ? 1 : 0.5;
  }
  return { spots, tip: { x, y, dx, dy: 0 } };
}

export function snake(line: readonly Laid[], cols: number): Snake {
  if (!line.length) return { spots: [], tips: null, box: { x: -2, y: -1.5, w: 4, h: 3 } };
  const at = line.findIndex((t) => t.end === null);
  const first = line[at]!;
  const edge = first.a === first.b ? 0.5 : 1;
  const right = arm(
    line.slice(at + 1).map((t) => ({ near: t.a, far: t.b })),
    edge,
    cols / 2,
  );
  const left = arm(
    line
      .slice(0, at)
      .reverse()
      .map((t) => ({ near: t.b, far: t.a })),
    edge,
    cols / 2,
  );
  const spots: Spot[] = [
    // Laid tiles are drawn a over b; the left arm's near half is b, so its half turn cancels out.
    ...left.spots.map((s) => ({ x: -s.x, y: -s.y, turn: s.turn })).reverse(),
    { x: 0, y: 0, turn: first.a === first.b ? 0 : -90 },
    ...right.spots,
  ];
  const xs = spots.flatMap((s) => (s.turn ? [s.x - 1, s.x + 1] : [s.x - 0.5, s.x + 0.5]));
  const ys = spots.flatMap((s) => (s.turn ? [s.y - 0.5, s.y + 0.5] : [s.y - 1, s.y + 1]));
  const x = Math.min(...xs),
    y = Math.min(...ys);
  return {
    spots,
    tips: {
      right: right.tip,
      left: { x: -left.tip.x, y: -left.tip.y, dx: -left.tip.dx, dy: 0 },
    },
    box: { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y },
  };
}
