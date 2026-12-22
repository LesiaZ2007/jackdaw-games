import type { Rng, GameResult, RecapEvent } from '@jackdaw/engine';

export const suits = ['c', 'd', 's', 'h'] as const;
export type Suit = (typeof suits)[number];
export const ranks = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'] as const;
export type Code = `${(typeof ranks)[number]}${Suit}`;
export const names = { c: 'clubs', s: 'spades', h: 'hearts', d: 'diamonds' };
export const marks = { c: '♣', s: '♠', h: '♥', d: '♦' };
export const suit = (c: Code) => c[1] as Suit;
export const rank = (c: Code) => ranks.indexOf(c[0] as (typeof ranks)[number]) + 2;
export const face = (c: Code) => (c[0] === 'T' ? '10' : c[0]!);
export const short = (c: Code) => face(c) + marks[suit(c)];
export const label = (c: Code) =>
  (['Jack', 'Queen', 'King', 'Ace'][rank(c) - 11] ?? face(c)) + ' of ' + names[suit(c)];
export const deck = (size: 36 | 52 = 52) =>
  suits.flatMap((s) => ranks.slice(size === 36 ? 4 : 0).map((r) => (r + s) as Code));
export const shuffle = (rng: Rng, cards: readonly Code[] = deck()) => rng.shuffle(cards);
export const sort = (cards: readonly Code[], trump?: Suit) => {
  const weight = (c: Code) => rank(c) + 16 * (suit(c) === trump ? 4 : suits.indexOf(suit(c)));
  return [...cards].sort((a, b) => weight(a) - weight(b));
};
export function follow(hand: Code[], lead: Code) {
  const same = hand.filter((c) => suit(c) === suit(lead));
  return same.length ? same : hand;
}
export const beats = (c: Code, under: Code, trump?: Suit) =>
  suit(c) === suit(under) ? rank(c) > rank(under) : suit(c) === trump;
export interface Play {
  by: string;
  card: Code;
}
export const winning = (plays: Play[], trump?: Suit) =>
  plays.reduce((a, b) => (beats(b.card, a.card, trump) ? b : a));
export const seats = <T>(ids: string[], value: (id: string, i: number) => T): Record<string, T> =>
  Object.fromEntries(ids.map((id, i) => [id, value(id, i)]));
export type Scores = Record<string, number>;
export type Hands = Record<string, Code[]>;
export interface Series {
  ids: string[];
  scores: Scores;
  history: Scores[];
  recap: RecapEvent[];
}
export function series(ids: string[]): Series {
  return { ids, scores: seats(ids, () => 0), history: [], recap: [] };
}
export function record(s: Series, points: Scores, event: RecapEvent) {
  s.history.push(points);
  s.scores = seats(s.ids, (id) => s.scores[id]! + points[id]!);
  s.recap.push({ ...event, round: s.history.length });
}
export function leaders(scores: Scores, low = false) {
  const best = (low ? Math.min : Math.max)(...Object.values(scores));
  return Object.keys(scores).filter((id) => scores[id] === best);
}
export function result(s: Series, low = false): GameResult | null {
  if (!s.history.length) return null;
  const winners = leaders(s.scores, low);
  const ids = [...s.ids].sort((a, b) => (low ? 1 : -1) * (s.scores[a]! - s.scores[b]!));
  const series = ids.map((playerId) => {
    const points = [0];
    for (const h of s.history) points.push(points.at(-1)! + h[playerId]!);
    return { playerId, points };
  });
  const wins = (id: string) => s.history.filter((h) => leaders(h, low).includes(id)).length;
  const star = [...ids].sort((a, b) => wins(b) - wins(a))[0]!;
  const best = s.scores[ids[0]!]!;
  return {
    winners,
    summary:
      (winners.length > 1 ? 'Tied at ' : low ? 'Lowest score was ' : 'Won with ') +
      best +
      ' points',
    reveal: { scores: s.scores, history: s.history },
    roundName: 'Hand',
    recap: s.recap,
    standings: ids.map((playerId) => ({
      playerId,
      outcome: winners.length === ids.length ? 'draw' : winners.includes(playerId) ? 'win' : 'loss',
    })),
    stats: {
      columns: ['Points', 'Hands won'],
      rows: ids.map((playerId) => ({ playerId, values: [s.scores[playerId]!, wins(playerId)] })),
    },
    story: {
      headlines: [
        { label: 'Hands', value: String(s.history.length) },
        { label: 'Winning margin', value: String(Math.abs(best - s.scores[ids[1]!]!)) },
      ],
      charts: [{ title: low ? 'Penalty points' : 'Points', xLabel: 'Hand', series }],
      facts: [
        {
          label: 'Most hands won',
          text:
            '{' + star + '} came first in ' + wins(star) + ' of ' + s.history.length + ' hands.',
          playerIds: [star],
        },
      ],
    },
  };
}
