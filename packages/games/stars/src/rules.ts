import {
  buildStory,
  GameError,
  raceStory,
  type Announcement,
  type BotContext,
  type GameModule,
  type GameResult,
  type RecapEvent,
  type Standing,
} from '@jackdaw/engine';
import { z } from 'zod';
import {
  countHome,
  hasWon,
  HOLE_COUNT,
  HOLES,
  OPPOSITE_POINT,
  POINTS,
  reachableMoves,
  seatProgress,
  seatsForCount,
} from './board';
import { chooseMove } from './bot';
import { flightMs } from './flight';
import { meta } from './meta';

export const optionsSchema = z.object({}).strict();
export type StarsOptions = z.infer<typeof optionsSchema>;

export const actionSchema = z
  .object({
    type: z.literal('move'),
    from: z
      .number()
      .int()
      .min(0)
      .max(HOLE_COUNT - 1),
    to: z
      .number()
      .int()
      .min(0)
      .max(HOLE_COUNT - 1),
  })
  .strict();
export type StarsAction = z.infer<typeof actionSchema>;

export interface StarsMove {
  seq: number;
  playerId: string;
  seat: number;
  from: number;
  to: number;
  path: number[];
  hops: number;
}

export interface StarsState {
  players: string[];
  /** Starting triangle point index (0..5) for each player seat. */
  homePoints: number[];
  /** Target triangle point index (opposite of homePoint) for each player seat. */
  targetPoints: number[];
  /** 121-hole occupancy: -1 empty, or seat index 0..players.length-1. */
  board: number[];
  turn: number;
  round: number;
  movesCount: Record<string, number>;
  longestHop: Record<string, number>;
  lastOwnMove: Record<string, { from: number; to: number } | null>;
  series: Record<string, number[]>;
  lastMove: StarsMove | null;
  seq: number;
  winners: string[];
  recap: RecapEvent[];
}

export interface StarsTableView {
  players: string[];
  homePoints: number[];
  targetPoints: number[];
  board: number[];
  turn: string | null;
  round: number;
  inHome: Record<string, number>;
  movesCount: Record<string, number>;
  lastMove: StarsMove | null;
  winners: string[];
}

export interface StarsPlayerView extends StarsTableView {
  me: string;
  mySeat: number;
  canMove: boolean;
}

export interface StarsReveal {
  players: string[];
  homePoints: number[];
  targetPoints: number[];
  board: number[];
  winners: string[];
  inHome: Record<string, number>;
  movesCount: Record<string, number>;
  longestHop: Record<string, number>;
  lastMove: StarsMove | null;
}

function makeInHome(s: StarsState): Record<string, number> {
  return Object.fromEntries(
    s.players.map((id, seat) => [id, countHome(s.board, seat, s.targetPoints[seat]!)]),
  );
}

function buildResult(s: StarsState, partial = false): GameResult {
  const inHome = makeInHome(s);
  const progress = Object.fromEntries(
    s.players.map((id, seat) => [id, seatProgress(s.board, seat, s.targetPoints[seat]!)]),
  );
  const ordered = [...s.players].sort((a, b) => {
    const wa = s.winners.includes(a) ? 1 : 0;
    const wb = s.winners.includes(b) ? 1 : 0;
    if (wa !== wb) return wb - wa;
    const ha = inHome[a] ?? 0;
    const hb = inHome[b] ?? 0;
    if (ha !== hb) return hb - ha;
    return (progress[b] ?? 0) - (progress[a] ?? 0);
  });

  const winners = s.winners.length ? s.winners : [ordered[0]!];
  const standings: Standing[] = ordered.map((playerId) => ({
    playerId,
    outcome: winners.includes(playerId) ? (winners.length > 1 ? 'draw' : 'win') : 'loss',
  }));

  const race = raceStory({
    series: s.players.map((playerId) => ({ playerId, points: s.series[playerId] ?? [0] })),
    winners,
    step: 'round',
    title: 'Stones home',
    unit: ' stones',
  });

  let bestHop: { id: string; hops: number } | null = null;
  for (const id of s.players) {
    const h = s.longestHop[id] ?? 0;
    if (h > 1 && (!bestHop || h > bestHop.hops)) bestHop = { id, hops: h };
  }
  const extraFacts = bestHop
    ? [
        {
          label: 'Longest chain',
          text: `{${bestHop.id}} strung together ${bestHop.hops} hops in one turn.`,
          playerIds: [bestHop.id],
          tone: 'good' as const,
        },
      ]
    : [];

  const winnerId = winners[0]!;
  const reveal: StarsReveal = {
    players: s.players,
    homePoints: s.homePoints,
    targetPoints: s.targetPoints,
    board: s.board.slice(),
    winners,
    inHome,
    movesCount: { ...s.movesCount },
    longestHop: { ...s.longestHop },
    lastMove: s.lastMove,
  };

  return {
    winners,
    summary: partial
      ? `{${winnerId}} led with ${inHome[winnerId] ?? 0} of 10 stones home`
      : `{${winnerId}} filled their star point in ${s.movesCount[winnerId] ?? 0} moves`,
    standings,
    roundName: 'Round',
    stats: {
      columns: ['Home', 'Out', 'Moves', 'Best hop'],
      rows: ordered.map((playerId) => {
        const home = inHome[playerId] ?? 0;
        return {
          playerId,
          values: [home, 10 - home, s.movesCount[playerId] ?? 0, s.longestHop[playerId] ?? 0],
        };
      }),
    },
    story: buildStory({ race, facts: extraFacts }),
    recap: s.recap,
    reveal,
  };
}

function tableView(s: StarsState): StarsTableView {
  return {
    players: s.players,
    homePoints: s.homePoints,
    targetPoints: s.targetPoints,
    board: s.board.slice(),
    turn: s.winners.length ? null : (s.players[s.turn] ?? null),
    round: s.round,
    inHome: makeInHome(s),
    movesCount: { ...s.movesCount },
    lastMove: s.lastMove,
    winners: [...s.winners],
  };
}

export const stars: GameModule<
  StarsState,
  StarsAction,
  StarsPlayerView,
  StarsTableView,
  StarsOptions
> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: () => ({}),
  validateOptions(_options, playerCount) {
    if (!seatsForCount(playerCount)) {
      return 'Chinese Checkers plays with 2, 3, 4 or 6 players.';
    }
    return null;
  },
  setup({ playerIds }) {
    const homePoints = seatsForCount(playerIds.length);
    if (!homePoints) {
      throw new GameError('INVALID_PLAYERS', 'Chinese Checkers plays with 2, 3, 4 or 6 players.');
    }
    const targetPoints = homePoints.map((pt) => OPPOSITE_POINT[pt]!);
    const board = Array<number>(HOLE_COUNT).fill(-1);
    homePoints.forEach((pt, seat) => {
      for (const idx of POINTS[pt]!) board[idx] = seat;
    });
    const zero = Object.fromEntries(playerIds.map((id) => [id, 0]));
    const none = Object.fromEntries(playerIds.map((id) => [id, null]));
    const series = Object.fromEntries(playerIds.map((id) => [id, [0]]));
    return {
      players: [...playerIds],
      homePoints,
      targetPoints,
      board,
      turn: 0,
      round: 1,
      movesCount: { ...zero },
      longestHop: { ...zero },
      lastOwnMove: { ...none },
      series,
      lastMove: null,
      seq: 0,
      winners: [],
      recap: [],
    };
  },
  getTableView: tableView,
  getPlayerView(s, playerId) {
    const tv = tableView(s);
    const mySeat = s.players.indexOf(playerId);
    return {
      ...tv,
      me: playerId,
      mySeat,
      canMove: mySeat >= 0 && tv.turn === playerId && s.winners.length === 0,
    };
  },
  applyAction(s, playerId, action) {
    if (s.winners.length > 0) throw new GameError('GAME_OVER', 'The game is already over.');
    const seat = s.players.indexOf(playerId);
    if (seat < 0 || seat !== s.turn) throw new GameError('NOT_YOUR_TURN', 'Wait for your turn.');
    if (action.from < 0 || action.from >= HOLE_COUNT || action.to < 0 || action.to >= HOLE_COUNT) {
      throw new GameError('ILLEGAL_MOVE', 'Pick a hole on the star.');
    }
    if (s.board[action.from] !== seat) {
      throw new GameError('ILLEGAL_MOVE', 'Move one of your own stones.');
    }
    const reach = reachableMoves(s.board, action.from);
    const path = reach.get(action.to);
    if (!path) {
      throw new GameError('ILLEGAL_MOVE', 'That hole cannot be reached from there.');
    }

    const board = s.board.slice();
    board[action.to] = seat;
    board[action.from] = -1;
    const hops = path.length - 1;
    const isJump =
      path.length > 2 ||
      Math.hypot(
        HOLES[action.to]!.x - HOLES[action.from]!.x,
        HOLES[action.to]!.y - HOLES[action.from]!.y,
      ) > 1.3;
    const hopCount = isJump ? hops : 0;
    const won = hasWon(board, seat, s.targetPoints[seat]!);
    const seq = s.seq + 1;

    const movesCount = { ...s.movesCount, [playerId]: (s.movesCount[playerId] ?? 0) + 1 };
    const longestHop = {
      ...s.longestHop,
      [playerId]: Math.max(s.longestHop[playerId] ?? 0, hopCount),
    };
    const lastOwnMove = { ...s.lastOwnMove, [playerId]: { from: action.from, to: action.to } };

    const nextTurn = (s.turn + 1) % s.players.length;
    const roundClosed = nextTurn === 0;
    const nextRound = roundClosed ? s.round + 1 : s.round;
    const winners = won ? [playerId] : [];

    const series = { ...s.series };
    if (roundClosed || won) {
      s.players.forEach((id, i) => {
        series[id] = [...(s.series[id] ?? [0]), countHome(board, i, s.targetPoints[i]!)];
      });
    }

    const event: RecapEvent = {
      round: s.round,
      actor: playerId,
      text: won
        ? `{${playerId}} filled their destination point and won!`
        : hopCount > 1
          ? `{${playerId}} chained ${hopCount} hops across the star`
          : hopCount === 1
            ? `{${playerId}} hopped over a stone`
            : `{${playerId}} stepped forward`,
      ...(won
        ? { tag: 'Home', tone: 'good' as const, key: true }
        : hopCount >= 3
          ? { tag: `${hopCount} hops`, tone: 'good' as const, key: true }
          : {}),
    };

    return {
      ...s,
      board,
      turn: nextTurn,
      round: nextRound,
      movesCount,
      longestHop,
      lastOwnMove,
      series,
      lastMove: { seq, playerId, seat, from: action.from, to: action.to, path, hops: hopCount },
      seq,
      winners,
      recap: [...s.recap, event],
    };
  },
  getResult(s) {
    return s.winners.length > 0 ? buildResult(s, false) : null;
  },
  partialResult(s) {
    return s.seq > 0 ? buildResult(s, true) : null;
  },
  waitingOn(s) {
    return s.winners.length > 0 ? [] : [s.players[s.turn]!];
  },
  announce(prev, next): Announcement[] {
    if (!prev) return ['Chinese Checkers started. First to fill the opposite point wins.'];
    const m = next.lastMove;
    if (!m || m.seq === prev.seq) return [];
    if (next.winners.length > 0) return [`{${m.playerId}} reached home and won.`];
    if (m.hops >= 4) return [`{${m.playerId}} chained ${m.hops} hops across the star.`];
    return [];
  },
  bot(ctx: BotContext<StarsPlayerView, StarsTableView>) {
    if (!ctx.view.canMove) return null;
    const seat = ctx.view.mySeat;
    const last = ctx.view.lastMove?.playerId === ctx.playerId ? ctx.view.lastMove : null;
    const chosen = chooseMove({
      board: ctx.view.board,
      seat,
      targetPoint: ctx.view.targetPoints[seat]!,
      turnNumber: ctx.view.movesCount[ctx.playerId] ?? 0,
      lastMove: last,
      level: ctx.level,
      rng: ctx.rng,
    });
    return chosen ? { type: 'move', from: chosen.from, to: chosen.to } : null;
  },
  // Long enough for every screen to watch the last move land (a bot waits 0.8 to 1.8 times this).
  botDelayMs: (s) =>
    s.lastMove ? Math.max(1700, Math.round((flightMs(s.lastMove.path) + 700) / 0.8)) : 1700,
};
