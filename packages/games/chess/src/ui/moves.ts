/** What the pieces do between two positions. */
export interface Setting {
  cells: number[];
  turn: number;
  last?: { to: number; from?: number };
  companion?: { from: number; to: number };
  check: boolean;
  revision: number;
  /** The game is decided, and this side's king lies down. */
  over: boolean;
  fallen?: number;
  /** Pieces travel. Otherwise they're simply there. */
  moving: boolean;
}
export type Step =
  | {
      kind: 'move' | 'castle';
      from: number;
      to: number;
      hop?: boolean;
      /** What a pawn becomes when it lands. */
      crown?: number;
    }
  | { kind: 'take'; cell: number; by?: number }
  | { kind: 'put'; cell: number; v: number };

/**
 * One move forward is told as it was played. Anything else (a move taken back, moves missed
 * behind a locked screen) glides each piece to the nearest square that wants one. Null when so
 * much changed that it's a new board.
 */
export function plan(a: Setting | undefined, b: Setting): Step[] | null {
  if (!a) return null;
  if (a.revision === b.revision) return [];
  const { last, companion } = b;
  if (b.revision === a.revision + 1 && last?.from !== undefined) {
    const v = a.cells[last.from]!;
    const steps: Step[] = [];
    if (companion) {
      // The rook goes over the king.
      steps.push({ kind: 'move', from: last.from, to: last.to });
      steps.push({ kind: 'castle', ...companion, hop: true });
    } else {
      const taken = a.cells.findIndex((w, i) => w * v < 0 && b.cells[i] !== w);
      if (taken >= 0) steps.push({ kind: 'take', cell: taken, by: last.from });
      steps.push({
        kind: 'move',
        from: last.from,
        to: last.to,
        hop: Math.abs(v) === 2,
        crown: b.cells[last.to] === v ? undefined : b.cells[last.to],
      });
    }
    if (v) return steps;
  }
  const gone = a.cells.flatMap((v, i) => (v && b.cells[i] !== v ? [i] : [])),
    come = b.cells.flatMap((v, i) => (v && a.cells[i] !== v ? [i] : []));
  if (gone.length + come.length > 12) return null;
  const steps: Step[] = [];
  for (const to of come) {
    const near = gone
      .filter((i) => a.cells[i] === b.cells[to])
      .sort((x, y) => apart(x, to) - apart(y, to))[0];
    if (near === undefined) steps.push({ kind: 'put', cell: to, v: b.cells[to]! });
    else {
      gone.splice(gone.indexOf(near), 1);
      steps.push({ kind: 'move', from: near, to, hop: Math.abs(b.cells[to]!) === 2 });
    }
  }
  return [...gone.map((cell): Step => ({ kind: 'take', cell })), ...steps];
}
const apart = (a: number, b: number) =>
  Math.hypot((a % 8) - (b % 8), (a >> 3) - (b >> 3));
