import { face, marks, names, ranks, suit, type Code, type Suit } from '@jackdaw/cards';

/** All 54 cards: the usual 52 and two jokers, small ('js') and big ('jb'). */
export type FishCard = Code | 'js' | 'jb';

export interface FishSet {
  /** "Low spades". */
  name: string;
  /** The suit, or null for the eights and jokers. */
  suit: Suit | null;
  /** In the order they're laid out. */
  cards: readonly FishCard[];
}

const order: readonly Suit[] = ['s', 'h', 'd', 'c'];
const run = (s: Suit, from: number) => ranks.slice(from, from + 6).map((r) => (r + s) as FishCard);

/** The nine sets of six: low (2 to 7) and high (9 to ace) in each suit, then the 8s and jokers. */
export const SETS: readonly FishSet[] = [
  ...order.flatMap((s): FishSet[] => [
    { name: `Low ${names[s]}`, suit: s, cards: run(s, 0) },
    { name: `High ${names[s]}`, suit: s, cards: run(s, 7) },
  ]),
  { name: 'Eights and jokers', suit: null, cards: ['8s', '8h', '8d', '8c', 'js', 'jb'] },
];

export const CARDS: readonly FishCard[] = SETS.flatMap((s) => s.cards);
const where = new Map(SETS.flatMap((s, i) => s.cards.map((c) => [c, i] as const)));

/** Which of the nine sets a card belongs to. */
export const setOf = (c: FishCard): number => where.get(c)!;
export const isCard = (c: string): c is FishCard => where.has(c as FishCard);
export const isJoker = (c: FishCard): c is 'js' | 'jb' => c === 'js' || c === 'jb';
export const isRed = (c: FishCard) => c === 'jb' || (c !== 'js' && 'hd'.includes(suit(c)));

const position = new Map(CARDS.map((c, i) => [c, i]));
/** By set, then in order within it. */
export const sortHand = (hand: readonly FishCard[]) =>
  [...hand].sort((a, b) => position.get(a)! - position.get(b)!);

/** "3♥", "Big joker". */
export const shortName = (c: FishCard) =>
  c === 'js' ? 'Small joker' : c === 'jb' ? 'Big joker' : face(c) + marks[suit(c)];

const RANK: Record<string, string> = { T: '10', J: 'jack', Q: 'queen', K: 'king', A: 'ace' };
/** "the 3 of hearts", for a sentence. */
export const spoken = (c: FishCard) =>
  c === 'js'
    ? 'the small joker'
    : c === 'jb'
      ? 'the big joker'
      : `the ${RANK[c[0]!] ?? c[0]} of ${names[suit(c)]}`;
