import type { Suit } from '@jackdaw/cards';

export type Strain = Suit | 'n';
/** From lowest to highest in the bidding. */
export const strains: Strain[] = ['c', 'd', 'h', 's', 'n'];
export interface Contract {
  level: number;
  strain: Strain;
  /** 1 plain, 2 doubled, 4 redoubled. */
  times: 1 | 2 | 4;
}
export const isMinor = (s: Strain) => s === 'c' || s === 'd';

/** What the tricks bid for are worth: 100 or more is a game. */
export const trickScore = ({ level, strain, times }: Contract) =>
  (level * (isMinor(strain) ? 20 : 30) + (strain === 'n' ? 10 : 0)) * times;

/** What going down costs, `down` tricks short. */
export function penalty(down: number, times: number, vulnerable: boolean) {
  if (times === 1) return down * (vulnerable ? 100 : 50);
  let points = 0;
  for (let i = 1; i <= down; i++)
    points += vulnerable ? (i === 1 ? 200 : 300) : ([100, 200, 200][i - 1] ?? 300);
  return (points * times) / 2;
}

/** Extra tricks, slams and doubled contracts made: the same however a match is scored. */
export function extras(c: Contract, tricks: number, vulnerable: boolean) {
  const over = tricks - 6 - c.level;
  const each = c.times === 1 ? (isMinor(c.strain) ? 20 : 30) : (vulnerable ? 100 : 50) * c.times;
  const slam =
    c.level === 7 ? (vulnerable ? 1500 : 1000) : c.level === 6 ? (vulnerable ? 750 : 500) : 0;
  return over * each + slam + (c.times === 1 ? 0 : c.times * 25);
}

/** A deal scored by itself, as in a four-deal match: with a game or part-score bonus. */
export function dealScore(c: Contract, tricks: number, vulnerable: boolean) {
  const down = 6 + c.level - tricks;
  if (down > 0) return -penalty(down, c.times, vulnerable);
  const bid = trickScore(c);
  return bid + extras(c, tricks, vulnerable) + (bid >= 100 ? (vulnerable ? 500 : 300) : 50);
}
