import {
  buildStory,
  casinoTable,
  GameError,
  raceStory,
  type GameModule,
  type GameResult,
  type GameTimer,
  type RecapEvent,
  type Rng,
  type StoryFact,
} from '@jackdaw/engine';
import { z } from 'zod';
import { chooseAction } from './bot';
import { meta } from './meta';

export const START_CHIPS = 100;
export const HOUSE_LOAN = 10;

/** Authentic European single-zero wheel order (37 pockets, clockwise from 0). */
export const WHEEL_ORDER: readonly number[] = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14,
  31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

const RED_SET = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

export type PocketColor = 'red' | 'black' | 'green';

export function pocketColor(n: number): PocketColor {
  if (n === 0) return 'green';
  return RED_SET.has(n) ? 'red' : 'black';
}

export function pocketIndex(n: number): number {
  return WHEEL_ORDER.indexOf(n);
}

const OUTSIDE_SPOTS = [
  'red',
  'black',
  'odd',
  'even',
  'low',
  'high',
  'd1',
  'd2',
  'd3',
  'c1',
  'c2',
  'c3',
] as const;

export type OutsideSpot = (typeof OUTSIDE_SPOTS)[number];
export type BetSpot = `n${number}` | OutsideSpot;

export const ALL_SPOTS: readonly BetSpot[] = [
  ...Array.from({ length: 37 }, (_, i) => `n${i}` as BetSpot),
  ...OUTSIDE_SPOTS,
];

const SPOT_SET = new Set<string>(ALL_SPOTS);

export function isValidSpot(spot: string): spot is BetSpot {
  return SPOT_SET.has(spot);
}

export function spotLabel(spot: BetSpot): string {
  if (spot.startsWith('n')) return spot.slice(1);
  const map: Record<OutsideSpot, string> = {
    red: 'Red',
    black: 'Black',
    odd: 'Odd',
    even: 'Even',
    low: '1 to 18',
    high: '19 to 36',
    d1: '1st 12',
    d2: '2nd 12',
    d3: '3rd 12',
    c1: 'Col 1',
    c2: 'Col 2',
    c3: 'Col 3',
  };
  return map[spot as OutsideSpot];
}

/** Profit odds multiplier (e.g. 35 means winning bet returns 36x stake). */
export function spotOdds(spot: BetSpot): number {
  if (spot.startsWith('n')) return 35;
  if (
    spot === 'd1' ||
    spot === 'd2' ||
    spot === 'd3' ||
    spot === 'c1' ||
    spot === 'c2' ||
    spot === 'c3'
  ) {
    return 2;
  }
  return 1;
}

export function spotWins(spot: BetSpot, pocket: number): boolean {
  if (spot.startsWith('n')) return Number(spot.slice(1)) === pocket;
  if (pocket === 0) return false;
  switch (spot) {
    case 'red':
      return pocketColor(pocket) === 'red';
    case 'black':
      return pocketColor(pocket) === 'black';
    case 'odd':
      return pocket % 2 === 1;
    case 'even':
      return pocket % 2 === 0;
    case 'low':
      return pocket >= 1 && pocket <= 18;
    case 'high':
      return pocket >= 19 && pocket <= 36;
    case 'd1':
      return pocket >= 1 && pocket <= 12;
    case 'd2':
      return pocket >= 13 && pocket <= 24;
    case 'd3':
      return pocket >= 25 && pocket <= 36;
    case 'c1':
      return pocket % 3 === 1;
    case 'c2':
      return pocket % 3 === 2;
    case 'c3':
      return pocket % 3 === 0;
    default:
      return false;
  }
}

/** Total chips returned (stake + profit) for one winning or losing bet entry. */
export function betPayout(spot: BetSpot, chips: number, pocket: number): number {
  return spotWins(spot, pocket) ? chips * (spotOdds(spot) + 1) : 0;
}

export const betItemSchema = z.object({
  spot: z.string().refine(isValidSpot, 'Unknown betting spot.'),
  chips: z.number().int().min(1).max(100_000),
});

export type BetItem = { spot: BetSpot; chips: number };

export const optionsSchema = z.object({
  spins: z.enum(['5', '10', '15']).default('10').describe('Spins'),
  betTime: z.enum(['off', '30', '60']).default('off').describe('Betting time'),
});
export type RouletteOptions = z.infer<typeof optionsSchema>;

export const actionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('bet'),
    spin: z.number().int().min(1),
    bets: z.array(betItemSchema).max(60),
  }),
  z.object({
    type: z.literal('next'),
    spin: z.number().int().min(1),
  }),
]);
export type RouletteAction = z.infer<typeof actionSchema>;

export type RoulettePhase = 'bet' | 'result' | 'over';

export interface SpinPlayerResult {
  playerId: string;
  staked: number;
  returned: number;
  net: number;
  loaned: boolean;
  out: boolean;
  /** What they had on the table. */
  bets?: BetItem[];
}

export interface SpinOutcome {
  spin: number;
  pocket: number;
  color: PocketColor;
  entries: SpinPlayerResult[];
}

export interface RouletteState {
  ids: string[];
  totalSpins: number;
  betTimeSec: number; // 0 when off
  spin: number; // 1-indexed current spin
  phase: RoulettePhase;
  chips: Record<string, number>;
  loaned: Record<string, boolean>;
  out: Record<string, boolean>;
  /** Server-only map of submitted bets for this spin (public once placed, as chips on a table are). */
  currentBets: Record<string, BetItem[]>;
  /** Previous spin's bets per player (only returned to that player for "Same again"). */
  lastBets: Record<string, BetItem[]>;
  /** Public history of landed pockets (oldest first). */
  wheelHistory: number[];
  /** Present ONLY once betting closes for the current spin. Never exists during 'bet'. */
  lastOutcome: SpinOutcome | null;
  /** Number of settled spins (drives VerdictMoment and animation). */
  settledCount: number;
  /** Deadline timestamp (ms) when betting timer is active. */
  deadline: number | null;
  /** Cumulative chip count after each spin, index 0 = START_CHIPS. */
  chipHistory: Record<string, number[]>;
  /** Biggest single-spin net win per player (for story/stats). */
  bestGain: Record<string, number>;
  /** Public recap log. */
  recap: RecapEvent[];
  /** Casino mode: the chips each player sat down with, and any handed out since. */
  brought?: Record<string, number>;
}

/** Public view safe for TV and every phone. Never contains unrevealed spin outcomes, or bets that haven't been placed yet. */
export interface RouletteTableView {
  ids: string[];
  totalSpins: number;
  betTimeSec: number;
  spin: number;
  phase: RoulettePhase;
  chips: Record<string, number>;
  loaned: Record<string, boolean>;
  out: Record<string, boolean>;
  /** Players who have already placed bets or passed this spin. */
  submittedIds: string[];
  /** The chips on the table: everyone's placed bets, and the settled ones until the next spin. */
  placed: Record<string, BetItem[]>;
  wheelHistory: number[];
  lastOutcome: SpinOutcome | null;
  settledCount: number;
  deadline: number | null;
  /** Playing for chips kept between games: no loans, and out only until the host gives more. */
  casino?: true;
}

/** Private player view adds only this player's own submitted bets and prior spin's bets. */
export interface RoulettePlayerView extends RouletteTableView {
  myBets: BetItem[] | null;
  myLastBets: BetItem[];
}

export interface RouletteReveal {
  ids: string[];
  chips: Record<string, number>;
  loaned: Record<string, boolean>;
  wheelHistory: number[];
  totalSpins: number;
  spinsPlayed: number;
}

function activePlayers(s: Pick<RouletteState, 'ids' | 'out' | 'chips'>): string[] {
  return s.ids.filter((id) => !s.out[id] && (s.chips[id] ?? 0) > 0);
}

/** Aggregate duplicate spots in a bet list cleanly. */
export function mergeBets(bets: readonly BetItem[]): BetItem[] {
  const map = new Map<BetSpot, number>();
  for (const b of bets) {
    map.set(b.spot, (map.get(b.spot) ?? 0) + b.chips);
  }
  return [...map.entries()].map(([spot, chips]) => ({ spot, chips }));
}

function toTableView(s: RouletteState): RouletteTableView {
  return {
    ids: s.ids,
    totalSpins: s.totalSpins,
    betTimeSec: s.betTimeSec,
    spin: s.spin,
    phase: s.phase,
    chips: { ...s.chips },
    loaned: { ...s.loaned },
    out: { ...s.out },
    submittedIds: Object.keys(s.currentBets),
    placed:
      s.phase === 'bet'
        ? { ...s.currentBets }
        : Object.fromEntries((s.lastOutcome?.entries ?? []).map((e) => [e.playerId, e.bets ?? []])),
    wheelHistory: [...s.wheelHistory],
    lastOutcome: s.lastOutcome,
    settledCount: s.settledCount,
    deadline: s.deadline,
    ...(s.brought ? { casino: true as const } : {}),
  };
}

function toPlayerView(s: RouletteState, playerId: string): RoulettePlayerView {
  const base = toTableView(s);
  return {
    ...base,
    myBets: playerId in s.currentBets ? (s.currentBets[playerId] ?? []) : null,
    myLastBets: s.lastBets[playerId] ? [...s.lastBets[playerId]!] : [],
  };
}

/** How long a result stays up before the next spin opens by itself. */
export const RESULT_MS = 9000;

function resolveSpin(s: RouletteState, rng: Rng, now: number): RouletteState {
  // Winning pocket is generated strictly here, after betting closes.
  const pocket = WHEEL_ORDER[rng.int(WHEEL_ORDER.length)]!;
  const color = pocketColor(pocket);

  const nextChips: Record<string, number> = { ...s.chips };
  const nextLoaned: Record<string, boolean> = { ...s.loaned };
  const nextOut: Record<string, boolean> = { ...s.out };
  const nextLastBets: Record<string, BetItem[]> = { ...s.lastBets };
  const nextBestGain: Record<string, number> = { ...s.bestGain };
  const entries: SpinPlayerResult[] = [];

  for (const id of s.ids) {
    const bets = s.currentBets[id] ?? [];
    if (bets.length > 0) nextLastBets[id] = bets;
    const staked = bets.reduce((sum, b) => sum + b.chips, 0);
    const returned = bets.reduce((sum, b) => sum + betPayout(b.spot, b.chips, pocket), 0);
    const afterChips = (s.chips[id] ?? 0) - staked + returned;
    const net = returned - staked;

    let gotLoan = false;
    let isOut = Boolean(s.out[id]);
    let finalChips = afterChips;

    if (!isOut && finalChips <= 0) {
      if (!nextLoaned[id] && !s.brought) {
        nextLoaned[id] = true;
        finalChips = HOUSE_LOAN;
        gotLoan = true;
      } else {
        finalChips = 0;
        isOut = true;
      }
    }

    nextChips[id] = finalChips;
    nextOut[id] = isOut;
    if (net > (nextBestGain[id] ?? 0)) nextBestGain[id] = net;

    entries.push({
      playerId: id,
      staked,
      returned,
      net,
      loaned: gotLoan,
      out: isOut,
      bets,
    });
  }

  const nextHistory: Record<string, number[]> = {};
  for (const id of s.ids) {
    nextHistory[id] = [...(s.chipHistory[id] ?? [START_CHIPS]), nextChips[id] ?? 0];
  }

  const bigWinners = entries.filter((e) => e.net > 0).sort((a, b) => b.net - a.net);
  const tagColor = color === 'green' ? 'Zero' : color === 'red' ? 'Red' : 'Black';
  const loanNote = entries
    .filter((e) => e.loaned)
    .map((e) => `{${e.playerId}} took a ${HOUSE_LOAN}-chip loan`)
    .join(', ');
  const recapText =
    bigWinners.length > 0
      ? `Wheel landed on ${pocket} (${tagColor}). {${bigWinners[0]!.playerId}} won +${bigWinners[0]!.net} play chips.${loanNote ? ` ${loanNote}.` : ''}`
      : `Wheel landed on ${pocket} (${tagColor}).${loanNote ? ` ${loanNote}.` : ' Nobody profited.'}`;

  const recapEvent: RecapEvent = {
    round: s.spin,
    text: recapText,
    tag: `${pocket}`,
    tone: bigWinners.length > 0 ? 'good' : undefined,
    key: color === 'green' || (bigWinners[0]?.net ?? 0) >= 50,
  };

  const outcome: SpinOutcome = {
    spin: s.spin,
    pocket,
    color,
    entries,
  };

  return {
    ...s,
    // Even the last spin is shown before the game ends.
    phase: 'result',
    chips: nextChips,
    loaned: nextLoaned,
    out: nextOut,
    lastBets: nextLastBets,
    wheelHistory: [...s.wheelHistory, pocket],
    lastOutcome: outcome,
    settledCount: s.settledCount + 1,
    deadline: now + RESULT_MS,
    chipHistory: nextHistory,
    bestGain: nextBestGain,
    recap: [...s.recap, recapEvent],
  };
}

function startNextSpin(s: RouletteState, now: number): RouletteState {
  if (s.spin >= s.totalSpins || activePlayers(s).length === 0) {
    return { ...s, phase: 'over', deadline: null };
  }
  return {
    ...s,
    spin: s.spin + 1,
    phase: 'bet',
    currentBets: {},
    deadline: s.betTimeSec > 0 ? now + s.betTimeSec * 1000 : null,
  };
}

function buildResult(s: RouletteState): GameResult | null {
  if (s.settledCount === 0) return null;
  const ranked = [...s.ids].sort((a, b) => (s.chips[b] ?? 0) - (s.chips[a] ?? 0));
  const top = s.chips[ranked[0]!] ?? 0;
  const table = s.brought
    ? casinoTable(s.ids, (id) => (s.chips[id] ?? 0) - (s.brought![id] ?? 0))
    : null;
  const winners = table?.winners ?? s.ids.filter((id) => (s.chips[id] ?? 0) === top);

  const race = raceStory({
    series: s.ids.map((playerId) => ({
      playerId,
      points: s.chipHistory[playerId] ?? [START_CHIPS],
    })),
    winners,
    step: 'spin',
    title: 'Play chips',
    unit: ' chips',
  });

  const bestId = [...s.ids].sort((a, b) => (s.bestGain[b] ?? 0) - (s.bestGain[a] ?? 0))[0]!;
  const bestAmt = s.bestGain[bestId] ?? 0;
  const facts: StoryFact[] = [];
  if (bestAmt > 0) {
    facts.push({
      label: 'Biggest spin win',
      text: `{${bestId}} gained ${bestAmt} play chips in one spin.`,
      playerIds: [bestId],
      tone: 'good',
    });
  }
  const zeros = s.wheelHistory.filter((n) => n === 0).length;
  if (zeros > 0) {
    facts.push({
      label: 'Green zero',
      text: `The ball landed on 0 ${zeros} ${zeros === 1 ? 'time' : 'times'}.`,
    });
  }

  return {
    winners,
    summary:
      table?.summary ??
      (winners.length > 1 ? `Tied at ${top} play chips` : `Won with ${top} play chips`),
    reveal: {
      ids: s.ids,
      chips: { ...s.chips },
      loaned: { ...s.loaned },
      wheelHistory: [...s.wheelHistory],
      totalSpins: s.totalSpins,
      spinsPlayed: s.settledCount,
    } satisfies RouletteReveal,
    roundName: 'Spin',
    recap: s.recap,
    standings:
      table?.standings ??
      s.ids.map((playerId) => ({
        playerId,
        outcome:
          winners.length === s.ids.length ? 'draw' : winners.includes(playerId) ? 'win' : 'loss',
      })),
    stats: {
      columns: ['Play chips', 'Best spin'],
      rows: ranked.map((id) => ({
        playerId: id,
        values: [s.chips[id] ?? 0, `+${s.bestGain[id] ?? 0}`],
      })),
    },
    highlights:
      bestAmt > 0
        ? [
            {
              award: 'Biggest spin',
              playerIds: [bestId],
              text: `+${bestAmt} play chips`,
              value: bestAmt,
            },
          ]
        : undefined,
    story: buildStory({
      race,
      headlines: [
        {
          label: 'Spins',
          value: `${s.settledCount}`,
          detail: `of ${s.totalSpins}`,
        },
      ],
      facts,
    }),
  };
}

export const roulette: GameModule<
  RouletteState,
  RouletteAction,
  RoulettePlayerView,
  RouletteTableView,
  RouletteOptions
> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: () => ({ spins: '10', betTime: 'off' }),

  setup({ playerIds, options, now, purse }) {
    if (playerIds.length < 1 || playerIds.length > 10) {
      throw new GameError('BAD_PLAYER_COUNT', 'Roulette takes 1 to 10 players.');
    }
    const start = (id: string) => (purse ? (purse[id] ?? 0) : START_CHIPS);
    const betTimeSec = options.betTime === 'off' ? 0 : Number(options.betTime);
    return {
      ids: [...playerIds],
      totalSpins: Number(options.spins),
      betTimeSec,
      spin: 1,
      phase: 'bet',
      chips: Object.fromEntries(playerIds.map((id) => [id, start(id)])),
      loaned: Object.fromEntries(playerIds.map((id) => [id, false])),
      out: Object.fromEntries(playerIds.map((id) => [id, start(id) <= 0])),
      currentBets: {},
      lastBets: {},
      wheelHistory: [],
      lastOutcome: null,
      settledCount: 0,
      deadline: betTimeSec > 0 ? now + betTimeSec * 1000 : null,
      chipHistory: Object.fromEntries(playerIds.map((id) => [id, [start(id)]])),
      bestGain: Object.fromEntries(playerIds.map((id) => [id, 0])),
      recap: [],
      ...(purse ? { brought: Object.fromEntries(playerIds.map((id) => [id, start(id)])) } : {}),
    };
  },

  casino: {
    least: () => 1,
    // Bets aren't taken from the count until the wheel stops.
    purse: (s) => s.chips,
    give(s, amount) {
      const add = (from: Record<string, number>) =>
        Object.fromEntries(s.ids.map((id) => [id, (from[id] ?? 0) + amount]));
      return {
        ...s,
        chips: add(s.chips),
        brought: add(s.brought ?? {}),
        out: Object.fromEntries(s.ids.map((id) => [id, false])),
      };
    },
  },

  getPlayerView: toPlayerView,
  getTableView: toTableView,

  applyAction(s, playerId, action, rng, now) {
    if (s.phase === 'over') throw new GameError('GAME_OVER', 'This game is over.');
    if (!s.ids.includes(playerId)) throw new GameError('NOT_SEATED', 'You are not seated.');
    if (action.spin !== s.spin) throw new GameError('STALE', 'That spin has already moved on.');

    if (action.type === 'bet') {
      if (s.phase !== 'bet') throw new GameError('BAD_PHASE', 'Betting is closed for this spin.');
      if (s.out[playerId] || (s.chips[playerId] ?? 0) <= 0) {
        throw new GameError('OUT_OF_CHIPS', 'You are watching the rest of the spins.');
      }
      if (playerId in s.currentBets) {
        throw new GameError('ALREADY_BET', 'You already placed your bets for this spin.');
      }
      const cleaned = mergeBets(action.bets as BetItem[]);
      const total = cleaned.reduce((sum, b) => sum + b.chips, 0);
      if (cleaned.some((b) => !Number.isInteger(b.chips) || b.chips <= 0)) {
        throw new GameError('BAD_BET', 'Each bet must be a positive whole number of play chips.');
      }
      if (total > (s.chips[playerId] ?? 0)) {
        throw new GameError('NOT_ENOUGH_CHIPS', 'That bet is more play chips than you have.');
      }

      const nextBets = { ...s.currentBets, [playerId]: cleaned };
      const updated: RouletteState = { ...s, currentBets: nextBets };
      const active = activePlayers(updated);
      if (active.every((id) => id in nextBets)) {
        return resolveSpin(updated, rng, now);
      }
      return updated;
    }

    if (action.type === 'next') {
      if (s.phase !== 'result')
        throw new GameError('BAD_PHASE', 'The wheel is not waiting to spin.');
      return startNextSpin(s, now);
    }

    throw new GameError('BAD_ACTION', 'Unknown action.');
  },

  nextTimer(s): GameTimer | null {
    if (s.phase === 'over' || s.deadline === null) return null;
    return { id: `${s.phase}:${s.spin}`, at: s.deadline };
  },

  onTimer(s, timerId, rng, now) {
    if (s.phase === 'over' || s.deadline === null || now < s.deadline) return s;
    if (timerId !== `${s.phase}:${s.spin}`) return s;
    if (s.phase === 'result') return startNextSpin(s, now);
    // Unsubmitted players pass automatically when time expires.
    const nextBets = { ...s.currentBets };
    for (const id of activePlayers(s)) {
      if (!(id in nextBets)) nextBets[id] = [];
    }
    return resolveSpin({ ...s, currentBets: nextBets }, rng, now);
  },

  waitingOn(s) {
    return s.phase === 'bet' ? activePlayers(s).filter((id) => !(id in s.currentBets)) : [];
  },

  announce(prev, next) {
    // Said once the result is put away, so the chat never beats the wheel.
    if (prev?.phase !== 'result' || next.phase === 'result' || !prev.lastOutcome) return [];
    const { pocket, color } = prev.lastOutcome;
    const tag = color === 'green' ? 'green zero' : color;
    return [`The wheel stopped on ${pocket} (${tag}).`];
  },

  getResult: (s) => (s.phase === 'over' ? buildResult(s) : null),
  partialResult: buildResult,

  botDelayMs: 1300,
  bot: ({ view, playerId, level, rng }) => chooseAction(view, playerId, level, rng),
};
