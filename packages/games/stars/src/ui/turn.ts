import { HOLES, holeAt } from '../board';
import type { StarsMove } from '../rules';

/** Hole numbers after the star is turned by a sixth, `k` times over: [old number] is the new one. */
const TURNS = Array.from({ length: 6 }, (_, k) =>
  HOLES.map((h) => {
    let { q, r, s } = h;
    for (let i = 0; i < k; i++) [q, r, s] = [-r, -s, -q];
    return holeAt(q, r);
  }),
);
const BACK = TURNS.map((to) => {
  const back: number[] = [];
  to.forEach((n, old) => (back[n] = old));
  return back;
});
/** Where each point goes, turned `k` times. */
const POINTS_TO = TURNS.map((to) =>
  [0, 1, 2, 3, 4, 5].map((p) => HOLES[to[HOLES.findIndex((h) => h.point === p)]!]!.point),
);

export interface Position {
  board: readonly number[];
  homePoints: readonly number[];
  targetPoints: readonly number[];
  lastMove: StarsMove | null;
}

/** The star as someone starting from `point` sees it, with that point nearest them. */
export function turned(t: Position, point = 0) {
  const k = Math.max(
      0,
      POINTS_TO.findIndex((to) => to[point] === 0),
    ),
    to = TURNS[k]!,
    back = BACK[k]!,
    points = POINTS_TO[k]!,
    m = t.lastMove;
  return {
    board: back.map((old) => t.board[old]!),
    homePoints: t.homePoints.map((p) => points[p]!),
    targetPoints: t.targetPoints.map((p) => points[p]!),
    lastMove: m && { ...m, from: to[m.from]!, to: to[m.to]!, path: m.path.map((i) => to[i]!) },
    /** The real number of the hole shown as `i`. */
    real: (i: number) => back[i]!,
  };
}
