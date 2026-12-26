import type { CSSProperties } from 'react';

export const NAMES = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

/** A suit, 0 to 3: hearts, spades, diamonds, clubs, as they lie in the shared card art. */
export type Suit = number;

/**
 * Suits don't matter, so the rules leave them out. These are only for looks: the first five of a
 * day is given one suit, the second five another, and so on, the same on every screen.
 */
export function suitsOf(ranks: readonly number[]): Suit[] {
  const seen: number[] = [];
  return ranks.map((r) => (r + (seen[r] = (seen[r] ?? 0) + 1)) % 4);
}

/** What the styles need to know to draw a card. */
export const cardVars = (rank: number, suit: Suit) => ({
  '--suit': `${(suit / 3) * 100}%`,
  '--court': `${Math.max(0, 13 - rank) * 50}%`,
});
export const cardClass = (rank: number, suit: Suit): string =>
  `tpk-card${suit % 2 ? '' : ' is-red'}${rank > 10 ? ' is-court' : ''}${rank === 11 ? ' is-jack' : ''}`;

/** The face of a card, `--w` wide. Its only text is the rank. */
export function Face({ rank, suit }: { rank: number; suit: Suit }) {
  return (
    <span className={cardClass(rank, suit)} style={cardVars(rank, suit) as CSSProperties}>
      <b>{NAMES[rank]}</b>
      <i />
      <i />
    </span>
  );
}
