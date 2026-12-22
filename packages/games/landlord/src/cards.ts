import { deck, marks, suit, type Code, type Suit } from '@jackdaw/cards';
import type { Rng } from '@jackdaw/engine';

/**
 * 54-card deck for Landlord (Dou Dizhu).
 * Ranks run 3..10, J, Q, K, A, 2, small joker ('js'), big joker ('jb').
 * Suits never affect rank or legality; they are kept purely for card art.
 */
export type JokerCode = 'js' | 'jb';
export type CardCode = Code | JokerCode;

export const SMALL_JOKER: JokerCode = 'js';
export const BIG_JOKER: JokerCode = 'jb';

/** Numeric strength order: 3=3 .. 10=10, J=11, Q=12, K=13, A=14, 2=15, js=16, jb=17. */
export const MIN_RANK = 3;
export const MAX_STRAIGHT_RANK = 14; // Ace; 2 and jokers cannot join straights or airplanes.
export const RANK_TWO = 15;
export const RANK_SMALL_JOKER = 16;
export const RANK_BIG_JOKER = 17;

export const isJoker = (c: CardCode): c is JokerCode => c === SMALL_JOKER || c === BIG_JOKER;

const RANK_VAL: Record<string, number> = {
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  T: 10,
  J: 11,
  Q: 12,
  K: 13,
  A: 14,
  '2': 15,
};

export function cardRank(c: CardCode): number {
  if (c === SMALL_JOKER) return RANK_SMALL_JOKER;
  if (c === BIG_JOKER) return RANK_BIG_JOKER;
  return RANK_VAL[c[0]!]!;
}

const RANK_SHORT: Record<number, string> = {
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'J',
  12: 'Q',
  13: 'K',
  14: 'A',
  15: '2',
  16: 'Small Joker',
  17: 'Big Joker',
};

const RANK_COMPACT: Record<number, string> = {
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'J',
  12: 'Q',
  13: 'K',
  14: 'A',
  15: '2',
  16: 'SJ',
  17: 'BJ',
};

export const rankLabel = (r: number): string => RANK_SHORT[r] ?? String(r);
export const rankCompact = (r: number): string => RANK_COMPACT[r] ?? String(r);

const SUIT_ORDER: Record<Suit, number> = { s: 0, h: 1, c: 2, d: 3 };

export function fullDeck(): CardCode[] {
  return [...deck(52), SMALL_JOKER, BIG_JOKER];
}

export function shuffleDeck(rng: Rng): CardCode[] {
  return rng.shuffle(fullDeck());
}

/** Sort highest-to-lowest (classic Landlord hand order: Big Joker down to 3). */
export function sortHand(cards: readonly CardCode[]): CardCode[] {
  return [...cards].sort((a, b) => {
    const rd = cardRank(b) - cardRank(a);
    if (rd !== 0) return rd;
    if (isJoker(a) || isJoker(b)) return a.localeCompare(b);
    return SUIT_ORDER[suit(a)] - SUIT_ORDER[suit(b)];
  });
}

export function cardAria(c: CardCode): string {
  if (c === BIG_JOKER) return 'Big Joker';
  if (c === SMALL_JOKER) return 'Small Joker';
  const r = rankLabel(cardRank(c));
  const s = suit(c as Code);
  const suitWord = { c: 'clubs', d: 'diamonds', h: 'hearts', s: 'spades' }[s];
  return `${r} of ${suitWord}`;
}

export function cardShort(c: CardCode): string {
  if (c === BIG_JOKER) return 'BJ';
  if (c === SMALL_JOKER) return 'SJ';
  return `${rankCompact(cardRank(c))}${marks[suit(c as Code)]}`;
}
