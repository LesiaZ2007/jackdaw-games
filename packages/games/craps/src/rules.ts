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
 * Craps for play chips. Before each roll everyone sets their bets, then the shooter's dice go.
 * Bets sit on the table until the dice settle them, and still count as their owner's chips. The
 * roll is made only once every bet is in, so there is nothing to hide.
 *
 * On the first roll of a round, 7 or 11 wins the pass line and 2, 3 or 12 loses it. Any other
 * total becomes the point: roll it again before a 7 and the line wins. A 7 ends the round and
 * passes the dice on.
 */
export const POINTS = [4, 5, 6, 8, 9, 10] as const;
export type Point = (typeof POINTS)[number];
export const SPOTS = [
  'pass',
  'dont',
  'field',
  'seven',
  'craps',
  'p4',
  'p5',
  'p6',
  'p8',
  'p9',
  'p10',
] as const;
export type Spot = (typeof SPOTS)[number];
export type Bets = Partial<Record<Spot, number>>;
export const isLine = (s: Spot): boolean => s === 'pass' || s === 'dont';
export const placed = (s: Spot): Point | null =>
  s[0] === 'p' && s !== 'pass' ? (Number(s.slice(1)) as Point) : null;

export const optionsSchema = z.object({
  rolls: z.enum(['15', '25', '40']).describe('Rolls'),
  betTime: z.enum(['off', '30', '60']).describe('Betting time'),
});
export type CrapsOptions = z.infer<typeof optionsSchema>;

const chips = z.number().int().min(1).max(1_000_000);
export const actionSchema = z.object({
  type: z.literal('bet'),
  /** The roll these bets are for. */
  roll: z.number().int().min(0),
  /** Everything this player wants on the table, bets already there included. */
  bets: z.strictObject(
    Object.fromEntries(SPOTS.map((s) => [s, chips.optional()])) as Record<
      Spot,
      z.ZodOptional<typeof chips>
    >,
  ),
});
export type CrapsAction = z.infer<typeof actionSchema>;

export type Dice = [number, number];
export type Call = 'natural' | 'craps' | 'point' | 'made' | 'seven-out' | 'roll';
export interface Roll {
  dice: Dice;
  total: number;
  call: Call;
  shooter: string;
  /** The point this roll was made against. */
  point: Point | null;
  /** What each player won or lost; anyone the roll didn't touch is left out. */
  net: Record<string, number>;
  /** How each settled bet went, for each player. */
  hits: Record<string, Partial<Record<Spot, number>>>;
}

export interface CrapsState {
  bank: Bank;
  rolls: number;
  betMs: number;
  /** Rolls made so far. */
  roll: number;
  shooter: string;
  point: Point | null;
  /** Bets lying on the table. */
  table: Record<string, Bets>;
  /** Who has set their bets for the coming roll. */
  ready: string[];
  /** Up to the bets, or showing the dice until `until`. */
  phase: 'bet' | 'show' | 'over';
  until: number | null;
  last: Roll | null;
  totals: number[];
  /** Points made and naturals thrown by each shooter. */
  hot: Record<string, number>;
  recap: RecapEvent[];
}
export type CrapsView = CrapsState;

/** Profit on a winning place bet: 9 to 5, 7 to 5 and 7 to 6, whole chips only. */
export function placePays(p: Point, n: number): number {
  const [a, b] = p === 4 || p === 10 ? [9, 5] : p === 5 || p === 9 ? [7, 5] : [7, 6];
  return Math.floor((n * a!) / b!);
}

/** What a roll does to one bet: chips won or lost, or null if it stays where it is. */
export function settleBet(
  spot: Spot,
  n: number,
  total: number,
  point: Point | null,
): number | null {
  const craps = total === 2 || total === 3 || total === 12;
  if (spot === 'field') {
    if (total === 2 || total === 12) return n * 2;
    return [3, 4, 9, 10, 11].includes(total) ? n : -n;
  }
  if (spot === 'seven') return total === 7 ? n * 4 : -n;
  if (spot === 'craps') return craps ? n * 7 : -n;
  if (spot === 'pass') {
    if (point) return total === point ? n : total === 7 ? -n : null;
    return total === 7 || total === 11 ? n : craps ? -n : null;
  }
  if (spot === 'dont') {
    if (point) return total === 7 ? n : total === point ? -n : null;
    if (total === 12) return 0;
    return total === 2 || total === 3 ? n : total === 7 || total === 11 ? -n : null;
  }
  // A number is off until a point is set.
  if (!point) return null;
  return total === 7 ? -n : total === placed(spot) ? placePays(total as Point, n) : null;
}

const onTable = (s: CrapsState, id: string): number => staked(s.table[id] ?? {});
/** Chips in hand: what's on the table can't be bet twice. */
export const inHand = (s: CrapsState, id: string): number => s.bank.chips[id]! - onTable(s, id);
/** Anyone with chips bets, or at least says they're ready. */
export const playing = (s: CrapsState): string[] =>
  s.bank.ids.filter((id) => s.bank.chips[id]! > 0);

/** The next player round the table with chips to play with. */
function nextShooter(s: CrapsState): string {
  const { ids, chips: have } = s.bank;
  const at = ids.indexOf(s.shooter);
  for (let i = 1; i <= ids.length; i++) {
    const id = ids[(at + i) % ids.length]!;
    if (have[id]! > 0) return id;
  }
  return s.shooter;
}

export const SHOW_MS = 5200;

const CALLS: Record<Call, string> = {
  natural: 'a natural',
  craps: 'craps',
  point: 'the point is set',
  made: 'made the point',
  'seven-out': 'seven out',
  roll: '',
};

function throwDice(s: CrapsState, rng: Rng, now: number): CrapsState {
  const dice: Dice = [1 + rng.int(6), 1 + rng.int(6)];
  const total = dice[0] + dice[1];
  const { point } = s;
  const call: Call = point
    ? total === point
      ? 'made'
      : total === 7
        ? 'seven-out'
        : 'roll'
    : total === 7 || total === 11
      ? 'natural'
      : total === 2 || total === 3 || total === 12
        ? 'craps'
        : 'point';
  const net: Record<string, number> = {};
  const hits: Roll['hits'] = {};
  const table: Record<string, Bets> = {};
  for (const id of s.bank.ids) {
    const keep: Bets = {};
    for (const spot of SPOTS) {
      const n = s.table[id]?.[spot];
      if (!n) continue;
      const won = settleBet(spot, n, total, point);
      if (won !== null) {
        net[id] = (net[id] ?? 0) + won;
        (hits[id] ??= {})[spot] = won;
      }
      // A number that hits stays up to hit again; other settled bets come down.
      if (won === null || (placed(spot) && won > 0)) keep[spot] = n;
    }
    table[id] = keep;
  }
  const bank = settle(s.bank, net);
  const roll = s.roll + 1;
  const top = Object.keys(net).sort((a, b) => net[b]! - net[a]!)[0];
  const won = top && net[top]! > 0 ? `; {${top}} won ${net[top]!.toLocaleString('en-US')}` : '';
  const by = `{${s.shooter}}`;
  const text =
    call === 'made'
      ? `${by} made the point`
      : call === 'seven-out'
        ? `${by} sevened out`
        : call === 'point'
          ? `${by} set the point at ${total}`
          : call === 'roll'
            ? `${by} rolled ${total}`
            : `${by} threw ${CALLS[call]}`;
  const recap: RecapEvent[] = [
    ...s.recap,
    {
      round: roll,
      actor: s.shooter,
      text: text + won,
      tag: String(total),
      ...(call === 'made' || call === 'natural'
        ? { tone: 'good' as const }
        : call === 'seven-out' || call === 'craps'
          ? { tone: 'bad' as const }
          : {}),
      ...(call === 'made' || call === 'seven-out' ? { key: true } : {}),
    },
    ...s.bank.ids
      .filter((id) => s.bank.chips[id]! > 0 && bank.chips[id] === 0)
      .map((id): RecapEvent => ({
        round: roll,
        actor: id,
        text: `{${id}} ran out of chips`,
        tone: 'bad',
      })),
  ];
  const good = call === 'made' || call === 'natural';
  return {
    ...s,
    bank,
    table,
    roll,
    ready: [],
    phase: 'show',
    until: now + SHOW_MS,
    last: { dice, total, call, shooter: s.shooter, point, net, hits },
    point: call === 'point' ? (total as Point) : call === 'roll' ? point : null,
    totals: [...s.totals, total],
    hot: good ? { ...s.hot, [s.shooter]: (s.hot[s.shooter] ?? 0) + 1 } : s.hot,
    recap,
  };
}

/** Up to the bets again, or the end: the last round is always played out. */
function openBets(s: CrapsState, now: number): CrapsState {
  if ((s.roll >= s.rolls && !s.point) || !playing(s).length)
    return { ...s, phase: 'over', until: null, table: {} };
  const moveOn = s.last?.call === 'seven-out' || !(s.bank.chips[s.shooter]! > 0);
  return {
    ...s,
    phase: 'bet',
    ready: [],
    shooter: moveOn ? nextShooter(s) : s.shooter,
    until: s.betMs ? now + s.betMs : null,
  };
}

function result(s: CrapsState): GameResult | null {
  if (!s.roll) return null;
  const hot = Object.entries(s.hot).sort((a, b) => b[1] - a[1])[0];
  const sevens = s.totals.filter((t) => t === 7).length;
  return bankResult(s.bank, {
    round: 'Roll',
    reveal: s,
    recap: s.recap,
    facts: [
      ...(hot && hot[1] > 1
        ? [
            {
              label: 'Hot hand',
              text: `{${hot[0]}} threw ${hot[1]} winners for the pass line.`,
              playerIds: [hot[0]],
              tone: 'good' as const,
            },
          ]
        : []),
      {
        label: 'Sevens',
        text: `${sevens} of ${s.roll} rolls ${sevens === 1 ? 'was a 7' : 'were 7s'}. One in six is usual.`,
      },
    ],
  });
}

export const craps: GameModule<CrapsState, CrapsAction, CrapsView, CrapsView, CrapsOptions> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: () => ({ rolls: '25', betTime: 'off' }),

  setup({ playerIds, options, purse, rng, now }) {
    const bank = openBank(playerIds, purse);
    const betMs = options.betTime === 'off' ? 0 : Number(options.betTime) * 1000;
    return {
      bank,
      rolls: Number(options.rolls),
      betMs,
      roll: 0,
      shooter: rng.pick(playerIds.filter((id) => bank.chips[id]! > 0)),
      point: null,
      table: {},
      ready: [],
      phase: 'bet',
      until: betMs ? now + betMs : null,
      last: null,
      totals: [],
      hot: {},
      recap: [],
    };
  },

  casino: {
    least: () => 1,
    purse: (s) => s.bank.chips,
    give: (s, amount) => ({ ...s, bank: give(s.bank, amount) }),
  },

  getPlayerView: (s) => s,
  getTableView: (s) => s,

  applyAction(s, id, a, rng, now) {
    if (s.phase === 'over') throw new GameError('GAME_OVER', 'This game is over.');
    if (s.phase !== 'bet' || a.roll !== s.roll)
      throw new GameError('STALE', 'Those dice have been thrown.');
    if (!playing(s).includes(id)) throw new GameError('NO_CHIPS', 'You have no chips to bet.');
    if (s.ready.includes(id)) throw new GameError('READY', 'Your bets are already in.');
    if (staked(a.bets) > s.bank.chips[id]!)
      throw new GameError('TOO_MUCH', "You don't have that many.");
    const now_ = s.table[id] ?? {};
    // Once there's a point, the line can't be joined, left or changed.
    if (s.point && (a.bets.pass !== now_.pass || a.bets.dont !== now_.dont))
      throw new GameError('LINE_SET', 'Line bets stay as they are until the point is settled.');
    if (a.bets.pass && a.bets.dont)
      throw new GameError('BOTH_LINES', 'Bet on the pass line or against it, not both.');
    const next = { ...s, table: { ...s.table, [id]: a.bets }, ready: [...s.ready, id] };
    return playing(next).every((p) => next.ready.includes(p)) ? throwDice(next, rng, now) : next;
  },

  nextTimer: (s) =>
    s.phase !== 'over' && s.until ? { id: `${s.phase}:${s.roll}`, at: s.until } : null,
  onTimer(s, id, rng, now) {
    if (!s.until || now < s.until || id !== `${s.phase}:${s.roll}`) return s;
    return s.phase === 'show' ? openBets(s, now) : throwDice(s, rng, now);
  },

  waitingOn: (s) => (s.phase === 'bet' ? playing(s).filter((id) => !s.ready.includes(id)) : []),
  announce(prev, next) {
    if (prev?.phase !== 'show' || next.phase === 'show' || !prev.last) return [];
    if (prev.last.call !== 'seven-out') return [];
    return [
      next.phase === 'bet' && next.shooter !== prev.shooter
        ? `Seven out. The dice go to {${next.shooter}}.`
        : 'Seven out.',
    ];
  },
  getResult: (s) => (s.phase === 'over' ? result(s) : null),
  partialResult: result,

  botDelayMs: 1300,
  bot({ view: s, playerId: id, level, rng }) {
    if (s.phase !== 'bet' || s.ready.includes(id) || !(s.bank.chips[id]! > 0)) return null;
    const bets: Bets = { ...s.table[id] };
    let left = inHand(s, id);
    const sizes = chipSizes(s.bank.chips[id]!);
    const put = (spot: Spot, n: number) => {
      const add = Math.min(left, n);
      if (add > 0) bets[spot] = (bets[spot] ?? 0) + add;
      left -= Math.max(0, add);
    };
    const wild = botSlips(level, rng, 1.5);
    if (!s.point) put(rng.next() < 0.8 ? 'pass' : 'dont', sizes[wild ? 2 : 1]!);
    // The 6 and 8 are the best numbers to take.
    else if (!bets.p6 && !bets.p8 && rng.next() < 0.5)
      put(rng.pick(['p6', 'p8'] as const), sizes[1]!);
    if (wild) put(rng.pick(['field', 'seven', 'craps'] as const), sizes[0]!);
    return { type: 'bet', roll: s.roll, bets };
  },
};
