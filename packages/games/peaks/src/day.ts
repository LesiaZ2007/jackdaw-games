/**
 * One day on the mountains. Twenty-eight cards stand as three peaks, every one of them face up. A
 * card with others standing in front of it can't be taken yet. The rest of the pack is the day: the
 * card in the sun is the first hour, and each one turned after it is another.
 *
 * Suits don't matter, so a card is just its rank, 1 (ace) to 13 (king).
 */
export const CARDS = 28;
/** Turn the next card of the pack. */
export const TURN = -1;

/** Where each card stands: its row from the top, and its left edge in card widths (0 to 9). */
export const SPOTS: readonly { row: number; x: number }[] = [
  ...Array.from({ length: 3 }, (_, i) => ({ row: 0, x: 1.5 + 3 * i })),
  ...Array.from({ length: 6 }, (_, i) => ({ row: 1, x: 1 + 3 * Math.floor(i / 2) + (i % 2) })),
  ...Array.from({ length: 9 }, (_, i) => ({ row: 2, x: 0.5 + i })),
  ...Array.from({ length: 10 }, (_, i) => ({ row: 3, x: i })),
];
/** The two cards standing in front of each one, as bits; 0 for the bottom row. */
export const FRONT: readonly number[] = SPOTS.map((a) =>
  SPOTS.reduce(
    (bits, b, j) => (b.row === a.row + 1 && Math.abs(b.x - a.x) === 0.5 ? bits | (1 << j) : bits),
    0,
  ),
);
const ALL = (1 << CARDS) - 1;

export interface Deal {
  /** The 28 cards on the mountains. */
  cards: number[];
  /** The hours, the first of them already up. */
  pack: number[];
}
/** Where a day has got to: worked out from the deal and the moves, never stored. */
export interface Day {
  /** Cards taken, as bits. */
  gone: number;
  /** Which hour it is, from 0. */
  hour: number;
  /** Cards taken since the last hour was turned. */
  run: number;
  best: number;
  points: number;
  /** The card in the sun. */
  up: number;
}

/** What reaching the top of a peak adds, by how many were reached before it. */
export const SUMMIT = [10, 15, 25] as const;
/** What each hour of daylight left adds once all three are down. */
export const DAYLIGHT = 5;

export const next = (a: number, b: number): boolean => {
  const d = Math.abs(a - b);
  return d === 1 || d === 12;
};
export const bitsIn = (n: number): number => {
  let c = 0;
  for (let b = n; b; b &= b - 1) c++;
  return c;
};
export const isFree = (gone: number, i: number): boolean =>
  !(gone & (1 << i)) && (gone & FRONT[i]!) === FRONT[i]!;
export const cleared = (d: Day): boolean => d.gone === ALL;
export const summits = (gone: number): number => bitsIn(gone & 7);

export const start = (deal: Deal): Day => ({
  gone: 0,
  hour: 0,
  run: 0,
  best: 0,
  points: 0,
  up: deal.pack[0]!,
});

export const playable = (deal: Pick<Deal, 'cards'>, d: Day): number[] =>
  deal.cards.flatMap((c, i) => (isFree(d.gone, i) && next(c, d.up) ? [i] : []));

/** Nothing left to do: every card taken, or no light and no card that fits. */
export const isOver = (deal: Pick<Deal, 'cards'>, d: Day, hours: number): boolean =>
  cleared(d) || (d.hour >= hours - 1 && !playable(deal, d).length);

/** The day after one move, or null if it can't be made. */
export function step(deal: Deal, d: Day, move: number, hours: number): Day | null {
  if (move === TURN) {
    const up = deal.pack[d.hour + 1];
    if (cleared(d) || d.hour >= hours - 1 || up === undefined) return null;
    return { ...d, hour: d.hour + 1, run: 0, up };
  }
  const card = deal.cards[move];
  if (card === undefined || !isFree(d.gone, move) || !next(card, d.up)) return null;
  const gone = d.gone | (1 << move);
  const run = d.run + 1;
  const points =
    d.points +
    run +
    (move < 3 ? SUMMIT[summits(d.gone)]! : 0) +
    (gone === ALL ? DAYLIGHT * (hours - 1 - d.hour) : 0);
  return { ...d, gone, run, best: Math.max(d.best, run), points, up: card };
}

export const replay = (deal: Deal, moves: readonly number[], hours: number): Day =>
  moves.reduce((d, m) => step(deal, d, m, hours) ?? d, start(deal));

/** A way to take everything down, or null if there's none (or none found within `limit` looks). */
export function solve(deal: Deal, hours: number, limit = 60_000): number[] | null {
  const seen = new Set<number>();
  const path: number[] = [];
  const go = (gone: number, hour: number, up: number): boolean => {
    if (gone === ALL) return true;
    const key = (gone * 24 + hour) * 14 + up;
    if (seen.has(key) || seen.size >= limit) return false;
    seen.add(key);
    // The highest cards first: they're the ones that end up with nothing to go on.
    for (let i = 0; i < CARDS; i++) {
      if (!isFree(gone, i) || !next(deal.cards[i]!, up)) continue;
      path.push(i);
      if (go(gone | (1 << i), hour, deal.cards[i]!)) return true;
      path.pop();
    }
    if (hour >= hours - 1) return false;
    path.push(TURN);
    if (go(gone, hour + 1, deal.pack[hour + 1]!)) return true;
    path.pop();
    return false;
  };
  return go(0, 0, deal.pack[0]!) ? path : null;
}

/** Deals until the mountains can be taken down in the daylight there is. */
export function makeDeal(hours: number, shuffle: (pack: number[]) => number[]): Deal {
  const pack = Array.from({ length: 52 }, (_, i) => (i % 13) + 1);
  for (;;) {
    const s = shuffle(pack);
    const deal = { cards: s.slice(0, CARDS), pack: s.slice(CARDS, CARDS + hours) };
    // One that takes long to work out is dropped: another shuffle is quicker.
    if (solve(deal, hours, 15_000)) return deal;
  }
}

/** The best run from here: the moves, without turning. Looks at `limit` ways at most. */
export function bestRun(deal: Pick<Deal, 'cards'>, d: Day, limit: number): number[] {
  let best: number[] = [];
  let looks = 0;
  const path: number[] = [];
  const go = (gone: number, up: number) => {
    if (path.length > best.length) best = [...path];
    if (looks++ > limit) return;
    for (let i = 0; i < CARDS; i++) {
      if (!isFree(gone, i) || !next(deal.cards[i]!, up)) continue;
      path.push(i);
      go(gone | (1 << i), deal.cards[i]!);
      path.pop();
    }
  };
  go(d.gone, d.up);
  return best;
}
