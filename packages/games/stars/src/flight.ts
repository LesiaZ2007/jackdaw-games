import { HOLES } from './board';

/** How a move plays out over time, shared by the screens and the bots' patience. */
export interface Leg {
  from: { x: number; y: number };
  to: { x: number; y: number };
  /** A hop over a stone, or a roll into the next hole. */
  hop: boolean;
  /** The hole it passes over, if it's a hop. */
  over: number | null;
  start: number;
  ms: number;
}
/** Between hops: the stone touches the hole and pushes off again. */
export const TOUCH_MS = 70;
/** After the last landing, while it settles. */
export const SETTLE_MS = 260;

/** Holes sit 1 apart, so a hop covers 2. */
export function legs(path: readonly number[]): Leg[] {
  const hops = path.length - 1;
  // A long chain picks up speed so nobody waits for it.
  const hopMs = Math.max(290, 500 - 30 * (hops - 1));
  let start = 0;
  return path.slice(1).map((id, i) => {
    const from = HOLES[path[i]!]!;
    const to = HOLES[id]!;
    const hop = Math.hypot(to.x - from.x, to.y - from.y) > 1.3;
    const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
    const over = hop
      ? (HOLES.find((h) => Math.hypot(h.x - mid.x, h.y - mid.y) < 0.1)?.index ?? null)
      : null;
    const leg = { from, to, hop, over, start, ms: hop ? hopMs : 420 };
    start += leg.ms + TOUCH_MS;
    return leg;
  });
}

export function flightMs(path: readonly number[]): number {
  const last = legs(path).at(-1);
  return last ? last.start + last.ms + SETTLE_MS : 0;
}
