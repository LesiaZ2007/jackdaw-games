import { rank, type Code } from '@jackdaw/cards';

/** What one card counts for; aces start at 1. */
export const pointsOf = (c: Code): number => {
  const r = rank(c);
  return r === 14 ? 1 : Math.min(10, r);
};

/** A hand's best total, and whether an ace in it still counts 11. */
export function count(cards: readonly Code[]): { total: number; soft: boolean } {
  const low = cards.reduce((n, c) => n + pointsOf(c), 0);
  const soft = low <= 11 && cards.some((c) => pointsOf(c) === 1);
  return { total: soft ? low + 10 : low, soft };
}
export const isNatural = (cards: readonly Code[]): boolean =>
  cards.length === 2 && count(cards).total === 21;

export type Move = 'hit' | 'stand' | 'double' | 'split';
/**
 * The well-known best play against a dealer who stands on every 17. `up` is the dealer's card
 * (an ace is 1). Doubling and splitting fall back to a hit or a stand when they aren't allowed.
 */
export function book(
  cards: readonly Code[],
  up: number,
  can: { double: boolean; split: boolean },
): Move {
  const { total, soft } = count(cards);
  const between = (a: number, b: number) => up >= a && up <= b;
  if (can.split && cards.length === 2 && pointsOf(cards[0]!) === pointsOf(cards[1]!)) {
    const p = pointsOf(cards[0]!);
    if (p === 1 || p === 8) return 'split';
    if ((p === 2 || p === 3 || p === 7) && between(2, 7)) return 'split';
    if (p === 4 && between(5, 6)) return 'split';
    if (p === 6 && between(2, 6)) return 'split';
    if (p === 9 && between(2, 9) && up !== 7) return 'split';
  }
  if (soft) {
    if (can.double) {
      if (total <= 14 && total >= 13 && between(5, 6)) return 'double';
      if ((total === 15 || total === 16) && between(4, 6)) return 'double';
      if ((total === 17 || total === 18) && between(3, 6)) return 'double';
    }
    if (total >= 19) return 'stand';
    return total === 18 && between(2, 8) ? 'stand' : 'hit';
  }
  if (can.double) {
    if (total === 11 && up !== 1) return 'double';
    if (total === 10 && between(2, 9)) return 'double';
    if (total === 9 && between(3, 6)) return 'double';
  }
  if (total >= 17) return 'stand';
  if (total >= 13) return between(2, 6) ? 'stand' : 'hit';
  return total === 12 && between(4, 6) ? 'stand' : 'hit';
}
