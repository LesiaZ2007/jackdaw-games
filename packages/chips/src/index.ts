import {
  buildStory,
  casinoTable,
  raceStory,
  type GameResult,
  type RecapEvent,
  type StoryFact,
} from '@jackdaw/engine';

/**
 * The bank behind the games played against the house (Slots, Craps, Baccarat): who has how many
 * play chips, how that changed, and who won. It works the same for a game on its own, where
 * everyone starts level, and in casino mode, where they bring what they have. Nothing is lent:
 * someone with no chips watches, until the host hands out more in the casino.
 */
export interface Bank {
  ids: string[];
  chips: Record<string, number>;
  /** What each player sat down with, and any handed out since. */
  brought: Record<string, number>;
  /** Chips after each round, the start first. */
  trail: Record<string, number[]>;
  /** The most each player won in one round. */
  best: Record<string, number>;
  /** Playing for chips kept between games. */
  casino?: true;
}

/** What everyone starts with when a game is played on its own. */
export const START = 200;

const each = <T>(ids: string[], f: (id: string) => T): Record<string, T> =>
  Object.fromEntries(ids.map((id) => [id, f(id)]));

export function openBank(ids: string[], purse?: Record<string, number>): Bank {
  const chips = each(ids, (id) => (purse ? (purse[id] ?? 0) : START));
  return {
    ids: [...ids],
    chips,
    brought: chips,
    trail: each(ids, (id) => [chips[id]!]),
    best: each(ids, () => 0),
    ...(purse ? { casino: true as const } : {}),
  };
}

/** Pay a round: `net` is what each player won or lost. Anyone not named sat it out. */
export function settle(bank: Bank, net: Record<string, number>): Bank {
  const chips = each(bank.ids, (id) => Math.max(0, bank.chips[id]! + (net[id] ?? 0)));
  return {
    ...bank,
    chips,
    trail: each(bank.ids, (id) => [...bank.trail[id]!, chips[id]!]),
    best: each(bank.ids, (id) => Math.max(bank.best[id]!, net[id] ?? 0)),
  };
}

/** The host hands everyone more (casino mode). */
export function give(bank: Bank, amount: number): Bank {
  return {
    ...bank,
    chips: each(bank.ids, (id) => bank.chips[id]! + amount),
    brought: each(bank.ids, (id) => bank.brought[id]! + amount),
  };
}

export const gain = (bank: Bank, id: string): number => bank.chips[id]! - bank.brought[id]!;
export const signed = (n: number): string =>
  n > 0 ? `+${n.toLocaleString('en-US')}` : n < 0 ? `−${(-n).toLocaleString('en-US')}` : '0';

/** Four chip sizes that suit how much there is to bet. */
export const chipSizes = (chips: number): number[] =>
  chips >= 4000 ? [25, 100, 500, 1000] : chips >= 400 ? [5, 25, 100, 250] : [1, 5, 10, 25];

/** Total of a set of bets. */
export const staked = (bets: Partial<Record<string, number>>): number =>
  Object.values(bets).reduce<number>((n, b) => n + (b ?? 0), 0);

/** The end of a game against the house. Most won takes it; if nobody is up, the house does. */
export function bankResult(
  bank: Bank,
  o: {
    /** "Hand", "Roll", "Pull". */
    round: string;
    reveal: unknown;
    recap: RecapEvent[];
    facts?: StoryFact[];
    /** Extra columns after the chips: one value for each player, in seat order. */
    columns?: { title: string; values: (string | number)[] }[];
  },
): GameResult {
  const { ids } = bank;
  const table = casinoTable(ids, (id) => gain(bank, id));
  const order = [...ids].sort((a, b) => gain(bank, b) - gain(bank, a));
  const lucky = [...ids].sort((a, b) => bank.best[b]! - bank.best[a]!)[0]!;
  const best = bank.best[lucky]!;
  const word = o.round.toLowerCase();
  return {
    ...table,
    reveal: o.reveal,
    recap: o.recap,
    roundName: o.round,
    stats: {
      columns: ['Chips', 'Up or down', ...(o.columns ?? []).map((c) => c.title)],
      rows: order.map((id) => ({
        playerId: id,
        values: [
          bank.chips[id]!,
          signed(gain(bank, id)),
          ...(o.columns ?? []).map((c) => c.values[ids.indexOf(id)]!),
        ],
      })),
    },
    story: buildStory({
      race: raceStory({
        series: ids.map((playerId) => ({ playerId, points: bank.trail[playerId]! })),
        winners: table.winners,
        step: word,
        title: 'Play chips',
        unit: ' chips',
      }),
      facts: [
        ...(best > 0
          ? [
              {
                label: `Best ${word}`,
                text: `{${lucky}} won ${best.toLocaleString('en-US')} on one ${word}.`,
                playerIds: [lucky],
                tone: 'good' as const,
              },
            ]
          : []),
        ...(o.facts ?? []),
      ],
    }),
    highlights:
      best > 0
        ? [
            {
              award: 'High roller',
              playerIds: [lucky],
              text: `won ${best.toLocaleString('en-US')} play chips at once`,
              value: best,
            },
          ]
        : [],
  };
}

/** Pay one player, for a game where everyone plays at their own pace. */
export function settleOne(bank: Bank, id: string, net: number): Bank {
  const chips = Math.max(0, bank.chips[id]! + net);
  return {
    ...bank,
    chips: { ...bank.chips, [id]: chips },
    trail: { ...bank.trail, [id]: [...bank.trail[id]!, chips] },
    best: { ...bank.best, [id]: Math.max(bank.best[id]!, net) },
  };
}
