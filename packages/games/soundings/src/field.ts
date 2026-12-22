/**
 * The mines and the logic that finds them. A field is a flat list of squares, `cols` to a row. The
 * same deductions check that a new field never needs a guess and drive the bots.
 */
export interface Size {
  cols: number;
  rows: number;
  mines: number;
}
export const SIZES = {
  cove: { cols: 7, rows: 9, mines: 9 },
  bay: { cols: 8, rows: 12, mines: 16 },
  strait: { cols: 9, rows: 14, mines: 25 },
} satisfies Record<string, Size>;
export type SizeName = keyof typeof SIZES;

export interface Field {
  /** Squares with a mine, in order. */
  mines: number[];
  /** The square everyone starts from; there's no mine on it or beside it. */
  start: number;
}

/** The most of the water a chart may start with open. */
export const MOST_GIVEN = 0.4;

const near = new Map<string, number[][]>();
/** The squares around each square. */
export function around({ cols, rows }: Pick<Size, 'cols' | 'rows'>): number[][] {
  const key = `${cols}x${rows}`;
  let all = near.get(key);
  if (!all) {
    all = Array.from({ length: cols * rows }, (_, i) => {
      const x = i % cols;
      const y = Math.floor(i / cols);
      const out: number[] = [];
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if ((dx || dy) && nx >= 0 && ny >= 0 && nx < cols && ny < rows) out.push(ny * cols + nx);
        }
      return out;
    });
    near.set(key, all);
  }
  return all;
}

/** Mines around each square, or -1 on a mine. */
export function depths(size: Size, field: Field): number[] {
  const mined = new Set(field.mines);
  return around(size).map((ns, i) =>
    mined.has(i) ? -1 : ns.reduce((n, j) => n + (mined.has(j) ? 1 : 0), 0),
  );
}

/** Everything that opens with `from`: a square with no mines around it opens its neighbors too. */
export function spread(size: Size, depth: number[], open: ReadonlySet<number>, from: number) {
  const out: number[] = [];
  const seen = new Set(open);
  const todo = [from];
  while (todo.length) {
    const i = todo.shift()!;
    if (seen.has(i) || depth[i]! < 0) continue;
    seen.add(i);
    out.push(i);
    if (depth[i] === 0) todo.push(...around(size)[i]!);
  }
  return out;
}

/**
 * What follows from what is showing. `cells` holds a number for open water, -1 for a mine already
 * hit and null for anything still covered. Works by comparing pairs of numbers, and by the count of
 * mines left, which is how people solve these.
 */
export function deduce(size: Size, cells: (number | null)[]): { safe: number[]; mines: number[] } {
  const ns = around(size);
  const safe = new Set<number>();
  const mines = new Set<number>();
  for (let again = true; again;) {
    again = false;
    const known = (i: number) => cells[i] === -1 || mines.has(i);
    const rules: { set: number[]; n: number }[] = [];
    const add = (set: number[], n: number) => {
      if (!set.length) return;
      if (n === 0) for (const i of set) safe.add(i);
      else if (n === set.length) for (const i of set) mines.add(i);
      else {
        rules.push({ set, n });
        return;
      }
      again = true;
    };
    const free = (i: number) => cells[i] === null && !mines.has(i) && !safe.has(i);
    cells.forEach((c, i) => {
      if (c === null || c < 1) return;
      const set = ns[i]!.filter(free);
      add(set, c - ns[i]!.filter(known).length);
    });
    if (again) continue;
    for (const a of rules)
      for (const b of rules) {
        if (a === b || again) continue;
        const only = b.set.filter((i) => !a.set.includes(i));
        const extra = a.set.filter((i) => !b.set.includes(i)).length;
        // b has so many more mines than a that they fill everything a doesn't cover
        if (b.n - a.n === only.length && only.length) {
          only.forEach((i) => mines.add(i));
          again = true;
        } else if (extra === 0 && a.n === b.n && only.length) {
          only.forEach((i) => safe.add(i));
          again = true;
        }
      }
    if (again) continue;
    const rest = cells.map((_, i) => i).filter(free);
    const left = size.mines - cells.map((_, i) => i).filter(known).length;
    if (rest.length && (left === 0 || left === rest.length)) add(rest, left);
  }
  return { safe: [...safe], mines: [...mines] };
}

/** How many safe squares logic alone leaves covered: 0 means the field never needs a guess. */
export function stuck(size: Size, field: Field): number {
  const depth = depths(size, field);
  const cells: (number | null)[] = depth.map(() => null);
  const open = new Set<number>();
  const go = (i: number) => {
    for (const j of spread(size, depth, open, i)) {
      open.add(j);
      cells[j] = depth[j]!;
    }
  };
  go(field.start);
  for (;;) {
    const { safe } = deduce(size, cells);
    if (!safe.length) return depth.length - size.mines - open.size;
    safe.forEach(go);
  }
}

/** A field that can be charted by logic from its starting square. */
export function makeField(size: Size, rand: () => number): Field {
  const total = size.cols * size.rows;
  let best: Field | null = null;
  let least = Infinity;
  // A few milliseconds in practice. The limit only guards against a size no field could satisfy.
  for (let tries = 0; tries < 20_000 && least > 0; tries++) {
    const x = 1 + Math.floor(rand() * (size.cols - 2));
    const y = 1 + Math.floor(rand() * (size.rows - 2));
    const start = y * size.cols + x;
    const clear = new Set([start, ...around(size)[start]!]);
    const pool = Array.from({ length: total }, (_, i) => i).filter((i) => !clear.has(i));
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [pool[i], pool[j]] = [pool[j]!, pool[i]!];
    }
    const field = { start, mines: pool.slice(0, size.mines).sort((a, b) => a - b) };
    // An opening that gives away half the chart leaves nothing to work out.
    const given = spread(size, depths(size, field), new Set(), start).length;
    if (given > (total - size.mines) * MOST_GIVEN) continue;
    const left = stuck(size, field);
    if (left < least) [best, least] = [field, left];
  }
  return best!;
}
