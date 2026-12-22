/**
 * Grids are strings, row by row, one character a square: a digit, or a dot while it's empty.
 * Nine by nine has square boxes; the quick six by six has boxes two rows tall and three wide.
 */
export type Size = 6 | 9;
export const EMPTY = '.';

export const sizeOf = (grid: string): Size => (grid.length === 36 ? 6 : 9);
export const boxRows = (size: Size): number => (size === 6 ? 2 : 3);

const cache = new Map<Size, number[][]>();
/** Every row, column and box, as the squares in it. */
export function units(size: Size): number[][] {
  const known = cache.get(size);
  if (known) return known;
  const n = [...Array(size).keys()];
  const h = boxRows(size);
  const all = [
    ...n.map((r) => n.map((c) => r * size + c)),
    ...n.map((c) => n.map((r) => r * size + c)),
    ...n.map((b) =>
      n.map((i) => {
        const row = Math.floor(b / h) * h + Math.floor(i / 3);
        return row * size + (b % h) * 3 + (i % 3);
      }),
    ),
  ];
  cache.set(size, all);
  return all;
}

/** Squares that share a row, column or box with this one. */
export function peers(size: Size, cell: number): Set<number> {
  const out = new Set(units(size).flatMap((u) => (u.includes(cell) ? u : [])));
  out.delete(cell);
  return out;
}

/** Every square whose digit appears twice in a row, column or box. */
export function clashes(grid: string): Set<number> {
  const out = new Set<number>();
  for (const unit of units(sizeOf(grid))) {
    const at = new Map<string, number>();
    for (const cell of unit) {
      const digit = grid[cell]!;
      if (digit === EMPTY) continue;
      const first = at.get(digit);
      if (first === undefined) at.set(digit, cell);
      else out.add(first).add(cell);
    }
  }
  return out;
}

export const countEmpty = (grid: string): number => grid.split(EMPTY).length - 1;
export const put = (grid: string, cell: number, digit: string): string =>
  grid.slice(0, cell) + digit + grid.slice(cell + 1);

/** The first full grid these digits allow, or null. */
export function solve(grid: string): string | null {
  const size = sizeOf(grid);
  const all = (1 << size) - 1;
  const cells = [...grid].map((d) => (d === EMPTY ? 0 : 1 << (Number(d) - 1)));
  const used = units(size).map((u) => u.reduce((m, c) => m | cells[c]!, 0));
  const inUnits = cells.map((_, c) => {
    const r = Math.floor(c / size);
    const col = c % size;
    const h = boxRows(size);
    return [r, size + col, 2 * size + Math.floor(r / h) * h + Math.floor(col / 3)] as const;
  });
  const go = (): boolean => {
    let best = -1;
    let choices = 0;
    let fewest = size + 1;
    for (let c = 0; c < cells.length; c++) {
      if (cells[c]) continue;
      const [a, b, d] = inUnits[c]!;
      const free = all & ~(used[a]! | used[b]! | used[d]!);
      let n = 0;
      for (let m = free; m; m &= m - 1) n++;
      if (n < fewest) {
        best = c;
        choices = free;
        fewest = n;
        if (n < 2) break;
      }
    }
    if (best < 0) return true;
    for (let m = choices; m; m &= m - 1) {
      const bit = m & -m;
      cells[best] = bit;
      for (const u of inUnits[best]!) used[u]! |= bit;
      if (go()) return true;
      cells[best] = 0;
      for (const u of inUnits[best]!) used[u]! &= ~bit;
    }
    return false;
  };
  return go() ? cells.map((b) => 32 - Math.clz32(b)).join('') : null;
}
