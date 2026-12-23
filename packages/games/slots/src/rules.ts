import { bankResult, chipSizes, gain, give, openBank, settleOne, type Bank } from '@jackdaw/chips';
import { GameError, type GameModule, type GameResult, type RecapEvent } from '@jackdaw/engine';
import { z } from 'zod';
import { meta } from './meta';

/**
 * Slots for play chips. Everyone has their own machine and the same number of pulls, at their own
 * pace. One line pays: three alike, or two alike from the left. An elephant stands for anything.
 * A twentieth of every stake goes into a pot everyone shares; two elephants on the line take it.
 * All told the machine pays back about 93 chips in every 100.
 * Reels are drawn only when the lever is pulled, so nothing is ever hidden.
 */
export const SYMBOLS = [
  'elephant',
  'dragon',
  'bird',
  'falcon',
  'lotus',
  'fruit',
  'tassel',
] as const;
export type Symbol = (typeof SYMBOLS)[number];

/** How many of each are on a reel. */
export const ON_REEL: Record<Symbol, number> = {
  elephant: 2,
  dragon: 1,
  bird: 2,
  falcon: 3,
  lotus: 4,
  fruit: 4,
  tassel: 5,
};
export const REEL: readonly Symbol[] = SYMBOLS.flatMap((s) => Array<Symbol>(ON_REEL[s]).fill(s));

/** What three alike pay for each chip staked, the stake included. */
export const PAYS: Record<Symbol, number> = {
  elephant: 100,
  dragon: 40,
  bird: 16,
  falcon: 8,
  lotus: 5,
  fruit: 4,
  tassel: 2,
};
/** Two alike from the left hand the stake back. */
export const PAIR = 1;

export const optionsSchema = z.object({
  pulls: z.enum(['15', '30', '50']).describe('Pulls each'),
});
export type SlotsOptions = z.infer<typeof optionsSchema>;

export const actionSchema = z.object({
  type: z.literal('pull'),
  /** Which pull this is, so a resend can't pull twice. */
  pull: z.number().int().min(0).max(50),
  stake: z.number().int().min(1).max(1_000_000),
});
export type SlotsAction = z.infer<typeof actionSchema>;

export type Line = [Symbol, Symbol, Symbol];
export interface Pull {
  line: Line;
  stake: number;
  /** Chips paid out, the stake included, without the pot. */
  paid: number;
  /** The shared pot, if this pull took it. */
  pot: number;
}
export interface SlotsState {
  bank: Bank;
  pulls: number;
  done: Record<string, number>;
  last: Record<string, Pull>;
  /** What the house starts each pot with. */
  seed: number;
  /** Everything staked since the pot was last taken. */
  fed: number;
  recap: RecapEvent[];
  /** When the game ends, once every pull is done. */
  endAt: number | null;
  over: boolean;
}
export type SlotsView = SlotsState;
export const potOf = (s: Pick<SlotsState, 'seed' | 'fed'>): number =>
  s.seed + Math.floor(s.fed / 20);

/** What a line is worth for each chip staked, and which symbol it paid as. */
export function score(line: Line): { times: number; as: Symbol | null; alike: 0 | 2 | 3 } {
  const real = line.filter((s) => s !== 'elephant');
  if (!real.length) return { times: PAYS.elephant, as: 'elephant', alike: 3 };
  if (real.every((s) => s === real[0])) return { times: PAYS[real[0]!], as: real[0]!, alike: 3 };
  const [a, b] = line;
  const as = a === 'elephant' ? b : a;
  if (a === b || a === 'elephant' || b === 'elephant') return { times: PAIR, as, alike: 2 };
  return { times: 0, as: null, alike: 0 };
}
export const takesPot = (line: Line): boolean => line.filter((s) => s === 'elephant').length >= 2;

const END_MS = 5000;
const ids = (s: SlotsState) => s.bank.ids;
export const left = (s: SlotsState, id: string): number =>
  s.bank.chips[id]! < 1 ? 0 : s.pulls - s.done[id]!;

const NAMES: Record<Symbol, string> = {
  elephant: 'elephants',
  dragon: 'dragons',
  bird: 'birds',
  falcon: 'falcons',
  lotus: 'lotuses',
  fruit: 'bowls of fruit',
  tassel: 'tassels',
};

function result(s: SlotsState): GameResult | null {
  const { ids, trail } = s.bank;
  const most = Math.max(...ids.map((id) => trail[id]!.length));
  if (most < 2) return null;
  // Everyone plays at their own pace, so a shorter run is carried on level to the end.
  const bank = {
    ...s.bank,
    trail: Object.fromEntries(
      ids.map((id) => {
        const t = trail[id]!;
        return [id, [...t, ...Array<number>(most - t.length).fill(t.at(-1)!)]];
      }),
    ),
  };
  return bankResult(bank, {
    round: 'Pull',
    reveal: s,
    recap: s.recap,
    columns: [{ title: 'Pulls', values: ids.map((id) => s.done[id]!) }],
  });
}

export const slots: GameModule<SlotsState, SlotsAction, SlotsView, SlotsView, SlotsOptions> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: () => ({ pulls: '30' }),

  setup({ playerIds, options, purse }) {
    const bank = openBank(playerIds, purse);
    const rich = Math.max(...Object.values(bank.chips));
    return {
      bank,
      pulls: Number(options.pulls),
      done: Object.fromEntries(playerIds.map((id) => [id, 0])),
      last: {},
      seed: chipSizes(rich)[0]! * 10,
      fed: 0,
      recap: [],
      endAt: null,
      over: false,
    };
  },

  casino: {
    least: () => 1,
    purse: (s) => s.bank.chips,
    give: (s, amount) => ({ ...s, bank: give(s.bank, amount), endAt: null }),
  },

  getPlayerView: (s) => s,
  getTableView: (s) => s,

  applyAction(s, id, a, rng, now) {
    if (s.over) throw new GameError('GAME_OVER', 'This game is over.');
    if (!s.bank.ids.includes(id)) throw new GameError('NOT_PLAYING', "You aren't in this game.");
    if (a.pull !== s.done[id]) throw new GameError('STALE', 'That pull is done.');
    if (left(s, id) < 1) throw new GameError('NO_PULLS', 'You have no pulls left.');
    if (a.stake > s.bank.chips[id]!) throw new GameError('TOO_MUCH', "You don't have that many.");
    const line: Line = [rng.pick(REEL), rng.pick(REEL), rng.pick(REEL)];
    const { times, as, alike } = score(line);
    const paid = a.stake * times;
    const fed = s.fed + a.stake;
    const pot = takesPot(line) ? potOf({ ...s, fed }) : 0;
    const net = paid + pot - a.stake;
    const bank = settleOne(s.bank, id, net);
    const pull = s.done[id]! + 1;
    const big = alike === 3;
    const recap = [...s.recap];
    if (pot || big)
      recap.push({
        round: pull,
        actor: id,
        text: `{${id}} ${big ? `lined up ${NAMES[as!]}` : 'drew two elephants'}${pot ? ' and took the pot' : ''}`,
        tag: `+${(paid + pot).toLocaleString('en-US')}`,
        tone: 'good',
        ...(pot && big ? { key: true } : {}),
      });
    if (!bank.chips[id])
      recap.push({ round: pull, actor: id, text: `{${id}} ran out of chips`, tone: 'bad' });
    const next: SlotsState = {
      ...s,
      bank,
      done: { ...s.done, [id]: pull },
      last: { ...s.last, [id]: { line, stake: a.stake, paid, pot } },
      fed: pot ? 0 : fed,
      recap,
    };
    return ids(next).every((p) => left(next, p) < 1) ? { ...next, endAt: now + END_MS } : next;
  },

  // The last pull stays up a few seconds before the game ends.
  nextTimer: (s) => (s.endAt ? { id: 'end', at: s.endAt } : null),
  onTimer: (s, _id, _rng, now) =>
    s.endAt && now >= s.endAt ? { ...s, over: true, endAt: null } : s,

  waitingOn: (s) => (s.over ? [] : s.bank.ids.filter((id) => left(s, id) > 0)),
  announce(prev, next) {
    if (!prev || next.recap.length === prev.recap.length) return [];
    return next.recap
      .slice(prev.recap.length)
      .filter((e) => e.text.includes('pot'))
      .map((e) => `${e.text}: ${e.tag}.`);
  },
  getResult: (s) => (s.over ? result(s) : null),
  partialResult: result,

  botDelayMs: 2600,
  bot({ view: s, playerId: id, level, rng }) {
    if (s.over || left(s, id) < 1) return null;
    const have = s.bank.chips[id]!;
    const sizes = chipSizes(have);
    // Behind near the end, bet bigger; otherwise a steady small stake.
    const behind = gain(s.bank, id) < 0 && left(s, id) <= 5;
    const stake = sizes[behind && level !== 'easy' ? 2 : rng.int(level === 'easy' ? 3 : 2)]!;
    return { type: 'pull', pull: s.done[id]!, stake: Math.min(have, stake) };
  },
};
