import {
  GameError,
  raceStory,
  type GameModule,
  type GameResult,
  type RecapEvent,
  type Rng,
  type StoryFact,
} from '@jackdaw/engine';
import { z } from 'zod';
import { choose } from './bot';
import { meta } from './meta';
import {
  canPlay,
  endsOf,
  fits,
  fivesFor,
  isDouble,
  lay,
  pips,
  pipsOf,
  same,
  SET,
  type Laid,
  type Tile,
} from './tiles';

/**
 * Dominoes with a double-six set, played in hands to a target. Hands and the boneyard are secret:
 * other screens only get how many tiles there are, until a hand ends and everyone lays theirs down.
 * Anyone who can't move is skipped by the rules, so a turn costs one request.
 */
export const PAUSE_MS = 11_000;

export const optionsSchema = z.object({
  rules: z.enum(['draw', 'block', 'fives']).describe('Rules'),
  target: z.enum(['50', '100', '150']).describe('Play to'),
  partners: z.boolean().describe('Partners'),
});
export type DominoOptions = z.infer<typeof optionsSchema>;

const tileSchema = z.tuple([z.number().int().min(0).max(6), z.number().int().min(0).max(6)]);
export const actionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('play'),
    ply: z.number().int().nonnegative(),
    tile: tileSchema,
    end: z.enum(['left', 'right']),
  }),
  /** Draw until something fits. */
  z.object({ type: z.literal('draw'), ply: z.number().int().nonnegative() }),
  z.object({ type: z.literal('next'), hand: z.number().int().nonnegative() }),
]);
export type DominoAction = z.infer<typeof actionSchema>;

export interface HandEnd {
  /** The side that scored, or null for a tied block. */
  side: number | null;
  /** Who went out, or held the least when it was blocked. */
  by: string | null;
  blocked: boolean;
  points: number;
  hands: Record<string, Tile[]>;
  /** Every side's points once this hand was counted. */
  scores: number[];
}
export interface Five {
  hand: number;
  by: string;
  points: number;
}
/** What just happened, for the line of text every screen shows. */
export type Note =
  | { kind: 'deal' }
  | { kind: 'play'; by: string; tile: Tile; points: number; skipped: string[] }
  | { kind: 'draw'; by: string; n: number; skipped: string[] };

export interface DominoState {
  ids: string[];
  options: DominoOptions;
  hand: number;
  ply: number;
  hands: Record<string, Tile[]>;
  yard: Tile[];
  line: Laid[];
  turn: string;
  scores: number[];
  /** Numbers each player has shown they didn't hold. */
  lacks: Record<string, number[]>;
  note: Note;
  log: HandEnd[];
  fives: Five[];
  pauseUntil: number | null;
  done: boolean;
}
export type DominoTable = Omit<DominoState, 'hands' | 'yard'> & {
  counts: Record<string, number>;
  yard: number;
};
export type DominoView = DominoTable & { mine: Tile[] };

export const sideOf = (s: Pick<DominoState, 'ids' | 'options'>, id: string): number => {
  const i = s.ids.indexOf(id);
  return s.options.partners ? i % 2 : i;
};
export const teamOf = (s: Pick<DominoState, 'ids' | 'options'>, side: number): string[] =>
  s.ids.filter((id) => sideOf(s, id) === side);

function deal(s: DominoState, starter: string | null, rng: Rng): DominoState {
  const each = s.ids.length === 2 || s.options.rules === 'block' ? 7 : 5;
  const tiles = rng.shuffle([...SET]);
  const hands = Object.fromEntries(
    s.ids.map((id, i) => [
      id,
      tiles.slice(i * each, (i + 1) * each).sort((a, b) => a[0] - b[0] || a[1] - b[1]),
    ]),
  );
  // The highest double opens the first hand; with none dealt, the heaviest tile.
  const heft = (id: string) =>
    Math.max(...hands[id]!.map((t) => (isDouble(t) ? 100 + t[0] : pips(t) + t[1] / 10)));
  const first = starter ?? [...s.ids].sort((a, b) => heft(b) - heft(a))[0]!;
  return {
    ...s,
    ply: s.ply + 1,
    hands,
    yard: tiles.slice(s.ids.length * each),
    line: [],
    turn: first,
    lacks: Object.fromEntries(s.ids.map((id) => [id, []])),
    note: { kind: 'deal' },
    pauseUntil: null,
  };
}

const canDraw = (s: DominoState) => s.options.rules !== 'block' && s.yard.length > 0;

function finish(s: DominoState, out: string | null, now: number): DominoState {
  const sum = Object.fromEntries(s.ids.map((id) => [id, pipsOf(s.hands[id]!)]));
  const sides = s.scores.map((_, side) => teamOf(s, side).reduce((n, id) => n + sum[id]!, 0));
  let side: number | null = out ? sideOf(s, out) : null;
  if (!out) {
    const least = Math.min(...sides);
    if (sides.filter((n) => n === least).length === 1) side = sides.indexOf(least);
  }
  let points = 0;
  if (side !== null) {
    points = sides.reduce((n, x, i) => (i === side ? n : n + x), 0) - (out ? 0 : sides[side]!);
    if (s.options.rules === 'fives') points = Math.round(points / 5) * 5;
  }
  const by =
    out ?? (side === null ? null : [...teamOf(s, side)].sort((a, b) => sum[a]! - sum[b]!)[0]!);
  const scores = s.scores.map((n, i) => (i === side ? n + points : n));
  return settle(
    { ...s, scores, log: [...s.log, { side, by, blocked: !out, points, hands: s.hands, scores }] },
    now,
  );
}
/** Ends the game at the target, unless the leaders are level. */
function settle(s: DominoState, now: number): DominoState {
  const top = Math.max(...s.scores);
  const done = top >= Number(s.options.target) && s.scores.filter((n) => n === top).length === 1;
  return { ...s, done, pauseUntil: done ? null : now + PAUSE_MS };
}

/** Passes the turn on, over anyone who can neither play nor draw. */
function pass(s: DominoState, from: string, now: number): DominoState {
  const at = s.ids.indexOf(from);
  const ends = endsOf(s.line)!;
  const lacks = { ...s.lacks };
  const skipped: string[] = [];
  for (let k = 1; k <= s.ids.length; k++) {
    const id = s.ids[(at + k) % s.ids.length]!;
    if (canPlay(s.line, s.hands[id]!) || canDraw(s))
      return { ...s, turn: id, lacks, note: { ...s.note, skipped } as Note };
    lacks[id] = [...new Set([...lacks[id]!, ...ends])];
    if (id !== from) skipped.push(id);
  }
  return finish({ ...s, lacks, note: { ...s.note, skipped } as Note }, null, now);
}

const table = ({ hands, yard, ...s }: DominoState): DominoTable => ({
  ...s,
  yard: yard.length,
  counts: Object.fromEntries(s.ids.map((id) => [id, hands[id]!.length])),
});

/** Points made in a hand that hasn't been written down. */
export const unlogged = (s: Pick<DominoState, 'log' | 'scores'>): boolean =>
  s.scores.some((n, i) => n !== (s.log.at(-1)?.scores[i] ?? 0));

function result(s: DominoState): GameResult | null {
  if (!s.log.length && !s.fives.length) return null;
  const top = Math.max(...s.scores);
  const best = s.scores.flatMap((n, i) => (n === top ? [i] : []));
  const winners = best.flatMap((side) => teamOf(s, side));
  const scoreOf = (id: string) => s.scores[sideOf(s, id)]!;
  const order = [...s.ids].sort((a, b) => scoreOf(b) - scoreOf(a));
  const outs = (id: string) => s.log.filter((h) => h.by === id && !h.blocked).length;
  const second = [...s.scores].sort((a, b) => b - a)[1]!;
  const facts: StoryFact[] = [];
  const caught = s.log
    .flatMap((h) => Object.entries(h.hands).map(([id, hand]) => ({ id, n: pipsOf(hand) })))
    .sort((a, b) => b.n - a.n)[0];
  if (caught && caught.n >= 15)
    facts.push({
      label: 'Left holding',
      text: `{${caught.id}} was caught with ${caught.n} pips.`,
      playerIds: [caught.id],
      tone: 'bad',
    });
  const heavy = s.log.flatMap((h) =>
    Object.entries(h.hands).flatMap(([id, hand]) =>
      hand.some((t) => t[0] === 6 && t[1] === 6) ? [id] : [],
    ),
  );
  if (heavy.length)
    facts.push({
      label: 'Double six',
      text: `{${heavy.at(-1)!}} never found a place for it.`,
      playerIds: [heavy.at(-1)!],
      tone: 'bad',
    });
  const blocks = s.log.filter((h) => h.blocked).length;
  if (blocks)
    facts.push({
      label: 'Blocked',
      text: blocks === 1 ? 'One hand locked up.' : `${blocks} hands locked up.`,
      playerIds: [],
    });
  const five = [...s.fives].sort((a, b) => b.points - a.points)[0];
  if (five && five.points >= 15)
    facts.push({
      label: 'Best count',
      text: `{${five.by}} made ${five.points} with one tile.`,
      playerIds: [five.by],
      tone: 'good',
    });
  const race = raceStory({
    series: s.ids.map((playerId) => ({
      playerId,
      points: [
        0,
        ...s.log.map((h) => h.scores[sideOf(s, playerId)]!),
        // A count can win the game with the hand still going.
        ...(unlogged(s) ? [s.scores[sideOf(s, playerId)]!] : []),
      ],
    })),
    winners,
    step: 'hand',
    title: 'Score',
    unit: ' points',
  });
  const big = [...s.log].sort((a, b) => b.points - a.points)[0];
  return {
    winners: s.done || best.length === 1 ? winners : [],
    summary: best.length > 1 ? `Level on ${top}` : `${top} points to ${second}`,
    reveal: table(s),
    recap: s.log.map((h, i): RecapEvent => {
      return {
        round: i + 1,
        ...(h.by ? { actor: h.by } : {}),
        text: h.by
          ? h.blocked
            ? `The line was blocked and {${h.by}} held the least`
            : `{${h.by}} went out`
          : 'The line was blocked, level on pips',
        tag: '+' + h.points,
        ...(h === big && h.points >= 20 ? { tone: 'good' as const, key: true } : {}),
      };
    }),
    roundName: 'Hand',
    standings: s.ids.map((playerId) => ({
      playerId,
      outcome: best.length > 1 ? 'draw' : winners.includes(playerId) ? 'win' : 'loss',
    })),
    stats: {
      columns: s.options.rules === 'fives' ? ['Score', 'Went out', 'Fives'] : ['Score', 'Went out'],
      rows: order.map((playerId) => ({
        playerId,
        values: [
          scoreOf(playerId),
          outs(playerId),
          ...(s.options.rules === 'fives'
            ? [s.fives.filter((f) => f.by === playerId).reduce((n, f) => n + f.points, 0)]
            : []),
        ],
      })),
    },
    story: {
      headlines: race.headlines.slice(0, 4),
      charts: [race.chart],
      facts: [...facts, ...race.facts].slice(0, 6),
    },
    ...(big?.by && big.points
      ? {
          highlights: [
            {
              award: 'Best hand',
              playerIds: [big.by],
              text: `${big.points} points from one hand`,
              value: big.points,
            },
          ],
        }
      : {}),
  };
}

export const dominoes: GameModule<
  DominoState,
  DominoAction,
  DominoView,
  DominoTable,
  DominoOptions
> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: () => ({ rules: 'draw', target: '100', partners: false }),
  validateOptions: (o, n) => (o.partners && n !== 4 ? 'Partners needs exactly 4 players.' : null),

  setup: ({ playerIds, options, rng }) =>
    deal(
      {
        ids: playerIds,
        options,
        hand: 0,
        ply: 0,
        hands: {},
        yard: [],
        line: [],
        turn: playerIds[0]!,
        scores: Array.from({ length: options.partners ? 2 : playerIds.length }, () => 0),
        lacks: {},
        note: { kind: 'deal' },
        log: [],
        fives: [],
        pauseUntil: null,
        done: false,
      },
      null,
      rng,
    ),

  getPlayerView: (s, id) => ({ ...table(s), mine: s.hands[id] ?? [] }),
  getTableView: table,

  applyAction(s, id, a, rng, now) {
    if (s.done) throw new GameError('GAME_OVER', 'This game is over.');
    if (a.type === 'next') {
      if (!s.pauseUntil || a.hand !== s.hand)
        throw new GameError('STALE', 'The next hand has started.');
      return nextHand(s, rng);
    }
    if (s.pauseUntil || s.turn !== id || a.ply !== s.ply)
      throw new GameError('NOT_YOUR_TURN', "It isn't your turn.");
    const hand = s.hands[id]!;
    if (a.type === 'draw') {
      if (canPlay(s.line, hand)) throw new GameError('CAN_PLAY', 'You have a tile that fits.');
      if (!canDraw(s)) throw new GameError('EMPTY', 'The boneyard is empty.');
      const until = s.yard.findIndex((t) => fits(s.line, t).length);
      const n = until < 0 ? s.yard.length : until + 1;
      const next: DominoState = {
        ...s,
        ply: s.ply + 1,
        hands: { ...s.hands, [id]: [...hand, ...s.yard.slice(0, n)] },
        yard: s.yard.slice(n),
        lacks: { ...s.lacks, [id]: until < 0 ? [...new Set(endsOf(s.line)!)] : [] },
        note: { kind: 'draw', by: id, n, skipped: [] },
      };
      return until < 0 ? pass(next, id, now) : next;
    }
    const tile = hand.find((t) => same(t, a.tile));
    if (!tile) throw new GameError('NOT_HELD', "You don't have that tile.");
    if (!fits(s.line, tile).includes(a.end))
      throw new GameError('NO_FIT', "That tile doesn't fit there.");
    const line = lay(s.line, tile, a.end, id);
    const points = s.options.rules === 'fives' ? fivesFor(line) : 0;
    const side = sideOf(s, id);
    const next: DominoState = {
      ...s,
      ply: s.ply + 1,
      line,
      hands: { ...s.hands, [id]: hand.filter((t) => t !== tile) },
      scores: s.scores.map((n, i) => (i === side ? n + points : n)),
      fives: points ? [...s.fives, { hand: s.hand, by: id, points }] : s.fives,
      note: { kind: 'play', by: id, tile, points, skipped: [] },
    };
    if (points && next.scores[side]! >= Number(s.options.target)) return { ...next, done: true };
    return next.hands[id]!.length ? pass(next, id, now) : finish(next, id, now);
  },

  nextTimer: (s) => (s.pauseUntil ? { id: 'hand' + s.hand, at: s.pauseUntil } : null),
  onTimer: (s, id, rng) => (s.pauseUntil && id === 'hand' + s.hand ? nextHand(s, rng) : s),

  waitingOn: (s) => (s.pauseUntil || s.done ? [] : [s.turn]),
  announce(prev, next) {
    const h = prev && next.log.length > prev.log.length ? next.log.at(-1)! : null;
    if (!h) return [];
    if (!h.by) return ['The line was blocked and nobody scored.'];
    return [
      h.blocked
        ? `The line was blocked. {${h.by}} held the least, for ${h.points}.`
        : `{${h.by}} went out for ${h.points}.`,
    ];
  },
  getResult: (s) => (s.done ? result(s) : null),
  partialResult: result,

  botDelayMs: () => 1500,
  bot({ view: v, playerId, level, rng }) {
    if (v.done || v.pauseUntil || v.turn !== playerId) return null;
    const pick = choose(
      {
        line: v.line,
        hand: v.mine,
        fives: v.options.rules === 'fives',
        rivals: v.ids
          .filter((id) => sideOf(v, id) !== sideOf(v, playerId))
          .map((id) => ({ count: v.counts[id]!, lacks: v.lacks[id]! })),
      },
      level,
      rng,
    );
    return pick
      ? { type: 'play', ply: v.ply, tile: [pick.tile[0], pick.tile[1]], end: pick.end }
      : { type: 'draw', ply: v.ply };
  },
};

/** The side that scored leads the next hand; after a tied block the same player leads again. */
function nextHand(s: DominoState, rng: Rng): DominoState {
  const lead = s.log.at(-1)?.by ?? s.turn;
  return deal({ ...s, hand: s.hand + 1 }, lead, rng);
}
