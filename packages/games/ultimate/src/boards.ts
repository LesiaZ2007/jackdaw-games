/** Squares run in reading order over the whole 9×9; so do the nine small boards. */
export const LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
] as const;
export const boardOf = (i: number) => Math.floor(i / 27) * 3 + Math.floor((i % 9) / 3);
/** The square's place within its own small board: the board it sends the next player to. */
export const spotOf = (i: number) => (Math.floor(i / 9) % 3) * 3 + ((i % 9) % 3);
export const squares = Array.from({ length: 9 }, (_, b) =>
  Array.from({ length: 81 }, (_, i) => i).filter((i) => boardOf(i) === b),
);
export const lineOf = (cells: number[], side: number) =>
  LINES.find((line) => line.every((i) => cells[i] === side));

/** 1 or −1 once won, 2 when full, 0 while open. */
export interface Position {
  cells: number[];
  won: number[];
  /** The board that must be played in, or −1 for any open one. */
  target: number;
}
export function options({ cells, won, target }: Position) {
  const out: number[] = [];
  for (let b = 0; b < 9; b++)
    if (!won[b] && (target < 0 || target === b))
      for (const i of squares[b]!) if (!cells[i]) out.push(i);
  return out;
}
export function mark(p: Position, side: number, i: number): Position {
  const cells = p.cells.slice(),
    won = p.won.slice(),
    b = boardOf(i);
  cells[i] = side;
  const small = squares[b]!.map((j) => cells[j]!);
  if (lineOf(small, side)) won[b] = side;
  else if (!small.includes(0)) won[b] = 2;
  const next = spotOf(i);
  return { cells, won, target: won[next] ? -1 : next };
}
