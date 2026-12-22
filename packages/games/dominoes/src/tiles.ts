/** The double-six set and the line on the table. A tile is its two halves, low half first. */
export type Tile = readonly [number, number];
export type End = 'left' | 'right';

/** A tile as it lies in the line: `a` faces the left end, `b` the right. */
export interface Laid {
  a: number;
  b: number;
  by: string;
  /** Which end it was added to; the first tile has none. */
  end: End | null;
}

export const SET: readonly Tile[] = Array.from({ length: 7 }, (_, a) =>
  Array.from({ length: 7 - a }, (_, k): Tile => [a, a + k]),
).flat();

export const isDouble = (t: Tile): boolean => t[0] === t[1];
export const pips = (t: Tile): number => t[0] + t[1];
export const pipsOf = (hand: readonly Tile[]): number => hand.reduce((n, t) => n + pips(t), 0);
export const same = (a: Tile, b: Tile): boolean => a[0] === b[0] && a[1] === b[1];
export const has = (t: Tile, n: number): boolean => t[0] === n || t[1] === n;

/** The two open numbers, or null before the first tile. */
export const endsOf = (line: readonly Laid[]): [number, number] | null =>
  line.length ? [line[0]!.a, line.at(-1)!.b] : null;

/** Where a tile can go. Any tile can open, and is said to go right. */
export function fits(line: readonly Laid[], t: Tile): End[] {
  const ends = endsOf(line);
  if (!ends) return ['right'];
  const at: End[] = [];
  if (has(t, ends[0])) at.push('left');
  if (has(t, ends[1])) at.push('right');
  return at;
}
export const canPlay = (line: readonly Laid[], hand: readonly Tile[]): boolean =>
  hand.some((t) => fits(line, t).length > 0);

export function lay(line: readonly Laid[], t: Tile, end: End, by: string): Laid[] {
  const ends = endsOf(line);
  if (!ends) return [{ a: t[0], b: t[1], by, end: null }];
  if (end === 'left') {
    const flip = t[1] !== ends[0];
    return [{ a: flip ? t[1] : t[0], b: flip ? t[0] : t[1], by, end }, ...line];
  }
  const flip = t[0] !== ends[1];
  return [...line, { a: flip ? t[1] : t[0], b: flip ? t[0] : t[1], by, end }];
}

/** All Fives counts the open ends, and a double lying across an end counts both halves. */
export function endCount(line: readonly Laid[]): number {
  const first = line[0],
    last = line.at(-1);
  if (!first || !last) return 0;
  if (line.length === 1) return first.a + first.b;
  return (first.a === first.b ? first.a * 2 : first.a) + (last.a === last.b ? last.b * 2 : last.b);
}
export const fivesFor = (line: readonly Laid[]): number => {
  const n = endCount(line);
  return n % 5 ? 0 : n;
};
