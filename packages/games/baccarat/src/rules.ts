import { deck, rank, type Code } from '@jackdaw/cards';
import { bankResult, chipSizes, give, openBank, settle, staked, type Bank } from '@jackdaw/chips';
import {
  botSlips,
  GameError,
  type GameModule,
  type GameResult,
  type RecapEvent,
  type Rng,
} from '@jackdaw/engine';
import { z } from 'zod';
import { meta } from './meta';

/**
 * Baccarat (punto banco) for play chips. Two hands are dealt whatever anyone does: the Player's
 * and the Banker's. Everyone bets on which comes closer to nine, or on a tie. The cards are drawn,
 * from eight fresh decks, only once every bet is in.
 *
 * To keep chips whole there is no commission. Instead a Banker win with a 6 pays half.
 */
export const SPOTS = ['player', 'banker', 'tie', 'pairP', 'pairB'] as const;
export type Spot = (typeof SPOTS)[number];
export type Bets = Partial<Record<Spot, number>>;
export type Side = 'player' | 'banker' | 'tie';

export const optionsSchema = z.object({
  hands: z.enum(['10', '20', '30']).describe('Hands'),
  betTime: z.enum(['off', '30', '60']).describe('Betting time'),
});
export type BaccaratOptions = z.infer<typeof optionsSchema>;

const chips = z.number().int().min(1).max(1_000_000).optional();
export const actionSchema = z.object({
  type: z.literal('bet'),
  hand: z.number().int().min(0),
  bets: z.strictObject({ player: chips, banker: chips, tie: chips, pairP: chips, pairB: chips }),
});
export type BaccaratAction = z.infer<typeof actionSchema>;

/** Aces count 1, tens and pictures nothing. */
export const pointsOf = (c: Code): number => {
  const r = rank(c);
  return r === 14 ? 1 : r > 9 ? 0 : r;
};
export const total = (cards: readonly Code[]): number =>
  cards.reduce((n, c) => n + pointsOf(c), 0) % 10;

/** Whether the Banker takes a third card, given the Player's third if there was one. */
export function bankerDraws(banker: number, third: number | null): boolean {
  if (third === null) return banker <= 5;
  if (banker <= 2) return true;
  if (banker === 3) return third !== 8;
  if (banker === 4) return third >= 2 && third <= 7;
  if (banker === 5) return third >= 4 && third <= 7;
  return banker === 6 && (third === 6 || third === 7);
}

/** Play out a hand from cards in the order they leave the shoe: Player, Banker, Player, Banker. */
export function play(shoe: readonly Code[]): { player: Code[]; banker: Code[] } {
  const player = [shoe[0]!, shoe[2]!];
  const banker = [shoe[1]!, shoe[3]!];
  if (total(player) >= 8 || total(banker) >= 8) return { player, banker };
  let at = 4;
  let third: number | null = null;
  if (total(player) <= 5) {
    player.push(shoe[at++]!);
    third = pointsOf(player[2]!);
  }
  if (bankerDraws(total(banker), third)) banker.push(shoe[at]!);
  return { player, banker };
}

export interface Coup {
  player: Code[];
  banker: Code[];
  p: number;
  b: number;
  side: Side;
  bets: Record<string, Bets>;
  net: Record<string, number>;
}
const pair = (cards: Code[]) => rank(cards[0]!) === rank(cards[1]!);

/** What a hand does to one bet: chips won or lost. */
export function settleBet(
  spot: Spot,
  n: number,
  c: Pick<Coup, 'player' | 'banker' | 'b' | 'side'>,
): number {
  if (spot === 'pairP') return pair(c.player) ? n * 11 : -n;
  if (spot === 'pairB') return pair(c.banker) ? n * 11 : -n;
  if (spot === 'tie') return c.side === 'tie' ? n * 8 : -n;
  if (c.side === 'tie') return 0;
  if (c.side !== spot) return -n;
  return spot === 'banker' && c.b === 6 ? Math.floor(n / 2) : n;
}

export interface BaccaratState {
  bank: Bank;
  hands: number;
  betMs: number;
  /** Hands dealt so far. */
  hand: number;
  phase: 'bet' | 'show' | 'over';
  until: number | null;
  /** Bets in for the coming hand. Kept from everyone else until the cards are out. */
  bets: Record<string, Bets>;
  /** Each player's last bets, for "Same again". */
  before: Record<string, Bets>;
  last: Coup | null;
  /** Every hand so far, for the scorecard. */
  road: { side: Side; n: number }[];
  recap: RecapEvent[];
}
export interface BaccaratTable extends Omit<BaccaratState, 'bets' | 'before'> {
  ready: string[];
}
export interface BaccaratView extends BaccaratTable {
  mine: Bets | null;
  before: Bets;
}

export const playing = (s: { bank: Bank }): string[] =>
  s.bank.ids.filter((id) => s.bank.chips[id]! > 0);

/** Long enough to turn six cards and read who won. */
export const SHOW_MS = 9500;
export const SIDES: Record<Side, string> = { player: 'Player', banker: 'Banker', tie: 'Tie' };

function deal(s: BaccaratState, rng: Rng, now: number): BaccaratState {
  // Eight decks, shuffled anew: no more than six cards are ever needed.
  const whole = Array.from({ length: 8 }, () => deck()).flat();
  const shoe: Code[] = [];
  while (shoe.length < 6) shoe.push(whole.splice(rng.int(whole.length), 1)[0]!);
  const { player, banker } = play(shoe);
  const p = total(player);
  const b = total(banker);
  const side: Side = p > b ? 'player' : b > p ? 'banker' : 'tie';
  const cards = { player, banker, p, b, side };
  const net: Record<string, number> = {};
  for (const id of s.bank.ids) {
    const mine = s.bets[id];
    if (!mine || !staked(mine)) continue;
    net[id] = SPOTS.reduce((n, k) => (mine[k] ? n + settleBet(k, mine[k], cards) : n), 0);
  }
  const bank = settle(s.bank, net);
  const hand = s.hand + 1;
  const top = Object.keys(net).sort((x, y) => net[y]! - net[x]!)[0];
  const won = top && net[top]! > 0 ? `; {${top}} won ${net[top]!.toLocaleString('en-US')}` : '';
  return {
    ...s,
    bank,
    hand,
    phase: 'show',
    until: now + SHOW_MS,
    before: {
      ...s.before,
      ...Object.fromEntries(Object.entries(s.bets).filter(([, x]) => staked(x))),
    },
    bets: {},
    last: { ...cards, bets: s.bets, net },
    road: [...s.road, { side, n: Math.max(p, b) }],
    recap: [
      ...s.recap,
      {
        round: hand,
        text: `${side === 'tie' ? `Tied at ${p}` : `${SIDES[side]} won ${Math.max(p, b)} to ${Math.min(p, b)}`}${won}`,
        tag: SIDES[side],
        ...(side === 'tie' ? { key: true } : {}),
      },
      ...s.bank.ids
        .filter((id) => s.bank.chips[id]! > 0 && bank.chips[id] === 0)
        .map((id): RecapEvent => ({
          round: hand,
          actor: id,
          text: `{${id}} ran out of chips`,
          tone: 'bad',
        })),
    ],
  };
}

function openBets(s: BaccaratState, now: number): BaccaratState {
  if (s.hand >= s.hands || !playing(s).length) return { ...s, phase: 'over', until: null };
  return { ...s, phase: 'bet', bets: {}, until: s.betMs ? now + s.betMs : null };
}

function tableView({ bets, before: _before, ...s }: BaccaratState): BaccaratTable {
  return { ...s, ready: Object.keys(bets) };
}

function result(s: BaccaratState): GameResult | null {
  if (!s.hand) return null;
  const n = (side: Side) => s.road.filter((r) => r.side === side).length;
  let best = 0;
  let run = 0;
  let who: Side = 'player';
  let prev: Side | null = null;
  for (const { side } of s.road.filter((r) => r.side !== 'tie')) {
    run = side === prev ? run + 1 : 1;
    prev = side;
    if (run > best) [best, who] = [run, side];
  }
  return bankResult(s.bank, {
    round: 'Hand',
    reveal: tableView(s),
    recap: s.recap,
    facts: [
      {
        label: 'The shoe',
        text: `Player won ${n('player')}, Banker ${n('banker')}, and ${n('tie')} tied.`,
      },
      ...(best > 2
        ? [{ label: 'Longest run', text: `${SIDES[who]} won ${best} in a row, ties aside.` }]
        : []),
    ],
  });
}

export const baccarat: GameModule<
  BaccaratState,
  BaccaratAction,
  BaccaratView,
  BaccaratTable,
  BaccaratOptions
> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: () => ({ hands: '20', betTime: 'off' }),

  setup({ playerIds, options, purse, now }) {
    const betMs = options.betTime === 'off' ? 0 : Number(options.betTime) * 1000;
    return {
      bank: openBank(playerIds, purse),
      hands: Number(options.hands),
      betMs,
      hand: 0,
      phase: 'bet',
      until: betMs ? now + betMs : null,
      bets: {},
      before: {},
      last: null,
      road: [],
      recap: [],
    };
  },

  casino: {
    least: () => 1,
    purse: (s) => s.bank.chips,
    give: (s, amount) => ({ ...s, bank: give(s.bank, amount) }),
  },

  getTableView: tableView,
  getPlayerView: (s, id) => ({
    ...tableView(s),
    mine: s.bets[id] ?? null,
    before: s.before[id] ?? {},
  }),

  applyAction(s, id, a, rng, now) {
    if (s.phase === 'over') throw new GameError('GAME_OVER', 'This game is over.');
    if (s.phase !== 'bet' || a.hand !== s.hand)
      throw new GameError('STALE', 'That hand has been dealt.');
    if (!playing(s).includes(id)) throw new GameError('NO_CHIPS', 'You have no chips to bet.');
    if (s.bets[id]) throw new GameError('READY', 'Your bets are already in.');
    if (staked(a.bets) > s.bank.chips[id]!)
      throw new GameError('TOO_MUCH', "You don't have that many.");
    if (a.bets.player && a.bets.banker)
      throw new GameError('BOTH_SIDES', 'Bet on the Player or the Banker, not both.');
    const next = { ...s, bets: { ...s.bets, [id]: a.bets } };
    return playing(next).every((p) => next.bets[p]) ? deal(next, rng, now) : next;
  },

  nextTimer: (s) =>
    s.phase !== 'over' && s.until ? { id: `${s.phase}:${s.hand}`, at: s.until } : null,
  onTimer(s, id, rng, now) {
    if (!s.until || now < s.until || id !== `${s.phase}:${s.hand}`) return s;
    return s.phase === 'show' ? openBets(s, now) : deal(s, rng, now);
  },

  waitingOn: (s) => (s.phase === 'bet' ? playing(s).filter((id) => !s.bets[id]) : []),
  getResult: (s) => (s.phase === 'over' ? result(s) : null),
  partialResult: result,

  botDelayMs: 1300,
  bot({ view: s, playerId: id, level, rng }) {
    if (s.phase !== 'bet' || s.mine || !(s.bank.chips[id]! > 0)) return null;
    const have = s.bank.chips[id]!;
    const sizes = chipSizes(have);
    const wild = botSlips(level, rng, 1.5);
    const main = Math.min(have, sizes[wild ? 2 : 1]! * (1 + rng.int(2)));
    const bets: Bets = { [rng.next() < 0.55 ? 'banker' : 'player']: main };
    if (wild && have > main)
      bets[rng.pick(['tie', 'pairP', 'pairB'] as const)] = Math.min(have - main, sizes[0]!);
    return { type: 'bet', hand: s.hand, bets };
  },
};
