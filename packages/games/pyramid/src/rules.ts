import { deck, type Code } from '@jackdaw/cards';
import { botFate, GameError, type BotLevel, type GameModule } from '@jackdaw/engine';
import {
  announceRun,
  boardOf,
  checkTurn,
  clock,
  closeRun,
  finishBoard,
  finished,
  plural,
  runResult,
  runTimer,
  runWaiting,
  sinceOf,
  startRun,
  type Run,
} from '@jackdaw/race';
import { z } from 'zod';
import {
  cleared,
  DRAW,
  isOver,
  leftCount,
  legalMoves,
  makeDeal,
  replay,
  step,
  suggestMove,
  type Board,
  type Deal,
} from './board';
import { meta } from './meta';

/**
 * Pyramid: Egyptian faience and limestone pair-to-13 solitaire.
 * Solo allows undo and hints; multiplayer races the exact same deals via @jackdaw/race.
 */
export const MAX_BOARDS = 5;
/** Stock cards revealed ahead of the draw cursor so drawing never waits on the server. */
export const AHEAD = 2;

export const optionsSchema = z.object({
  boards: z.number().int().min(1).max(MAX_BOARDS).describe('Pyramids'),
  passes: z.enum(['1', '2', '3']).describe('Passes'),
});
export type PyramidOptions = z.infer<typeof optionsSchema>;

export const actionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('moves'),
    board: z.number().int().min(0).max(MAX_BOARDS),
    from: z.number().int().min(0).max(400),
    moves: z.array(z.number().int().min(DRAW).max(2000)).min(1).max(120),
  }),
  z.object({
    type: z.literal('undo'),
    board: z.number().int().min(0).max(MAX_BOARDS),
    /** Expected current move count so duplicate undo taps never pop twice. */
    from: z.number().int().min(1).max(400),
    /** Marks this undo, so a copy that arrives late never takes back a newer move. */
    key: z.string().min(1).max(40).optional(),
  }),
]);
export type PyramidAction = z.infer<typeof actionSchema>;

export interface PyramidState {
  run: Run;
  maxPasses: number;
  deals: Deal[];
  moves: Record<string, number[][]>;
  /** The key of the last undo that was played. */
  undone?: string;
}

export interface BoardView {
  cards: Code[];
  /** Revealed stock cards; unseen cards further down the stock are null. */
  stock: (Code | null)[];
  maxPasses: number;
  solvable: boolean;
  moves: number[];
}

/** Public progress shared with other players and the TV. */
export interface Progress {
  gone: number;
  left: number;
  pass: number;
  points: number;
  cleared: boolean;
}

export interface PyramidTableView {
  run: Run;
  maxPasses: number;
  progress: Record<string, Progress>;
}

export interface PyramidPlayerView extends PyramidTableView {
  me: string;
  board: number;
  since: number;
  solo: boolean;
  current: BoardView | null;
  last: BoardView | null;
}

export interface PyramidReveal {
  maxPasses: number;
  solvable: boolean[];
  boards: Record<string, Progress>[];
}

const PACK = deck(52);

const boardStateOf = (s: PyramidState, id: string, n: number): Board =>
  replay(s.deals[n]!, s.moves[id]![n] ?? [], s.maxPasses);

function boardView(s: PyramidState, id: string, n: number): BoardView {
  const deal = s.deals[n]!;
  const moves = s.moves[id]![n] ?? [];
  const b = replay(deal, moves, s.maxPasses);
  const revealUpTo = Math.min(deal.stock.length, b.seen + AHEAD);
  return {
    cards: deal.cards,
    stock: deal.stock.map((c, i) => (i < revealUpTo ? c : null)),
    maxPasses: s.maxPasses,
    solvable: deal.solvable,
    moves,
  };
}

const progressOf = (b: Board): Progress => ({
  gone: b.gone,
  left: leftCount(b.gone),
  pass: b.pass,
  points: b.points,
  cleared: cleared(b),
});

function tableView(s: PyramidState): PyramidTableView {
  return {
    run: s.run,
    maxPasses: s.maxPasses,
    progress: Object.fromEntries(
      s.run.players.map((id) => [
        id,
        progressOf(boardStateOf(s, id, Math.min(boardOf(s.run, id), s.run.count - 1))),
      ]),
    ),
  };
}

function result(s: PyramidState, early: boolean) {
  const seen = Math.max(1, ...s.run.players.map((id) => boardOf(s.run, id)));
  const boards = Array.from({ length: early ? seen : s.run.count }, (_, n) =>
    Object.fromEntries(
      s.run.players.flatMap((id) =>
        s.run.done[id]![n] ? [[id, progressOf(boardStateOf(s, id, n))] as const] : [],
      ),
    ),
  );

  const facts: { label: string; text: string; playerIds?: string[]; tone?: 'good' | 'bad' }[] = [];
  const all = s.run.players.flatMap((id) =>
    s.run.done[id]!.map((_, n) => ({ id, n, board: boardStateOf(s, id, n) })),
  );
  const clearedAll = all.filter((a) => cleared(a.board));
  if (clearedAll.length > 0) {
    const best = clearedAll.reduce((a, b) => (b.board.points > a.board.points ? b : a));
    facts.push({
      label: 'Cleared',
      text: `{${best.id}} cleared ${s.run.count > 1 ? `pyramid ${best.n + 1}` : 'the pyramid'} on pass ${best.board.pass}.`,
      playerIds: [best.id],
      tone: 'good',
    });
  }
  const stuck = all
    .filter((a) => !cleared(a.board))
    .sort((a, b) => leftCount(a.board.gone) - leftCount(b.board.gone))[0];
  if (stuck) {
    const rem = leftCount(stuck.board.gone);
    facts.push({
      label: 'No moves left',
      text: `{${stuck.id}} finished with ${plural(rem, 'card')} left on the pyramid.`,
      playerIds: [stuck.id],
      tone: rem <= 4 ? 'bad' : undefined,
    });
  }
  if (s.deals.some((d) => !d.solvable)) {
    facts.push({
      label: 'Deal note',
      text: 'At least one deal was not confirmed winnable within the search budget.',
    });
  }

  return runResult(s.run, {
    unit: 'pyramid',
    early,
    reveal: {
      maxPasses: s.maxPasses,
      solvable: s.deals.map((d) => d.solvable),
      boards,
    } satisfies PyramidReveal,
    facts,
    ...(s.run.players.length > 1
      ? {
          bars: [
            {
              title: 'Cards cleared',
              rows: s.run.players.map((playerId) => ({
                playerId,
                value: s.run.done[playerId]!.reduce(
                  (n, _, i) => n + (28 - leftCount(boardStateOf(s, playerId, i).gone)),
                  0,
                ),
              })),
            },
          ],
        }
      : {}),
  });
}

function botWait(level: BotLevel, key: string): number {
  const base: Record<BotLevel, number> = { easy: 2600, normal: 1800, hard: 1200 };
  return base[level] * (0.5 + botFate(key).next());
}

export const pyramid: GameModule<
  PyramidState,
  PyramidAction,
  PyramidPlayerView,
  PyramidTableView,
  PyramidOptions
> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: (n) => ({ boards: n === 1 ? 1 : 3, passes: '3' }),

  setup({ playerIds, options, rng, now }) {
    const maxPasses = Number(options.passes);
    return {
      maxPasses,
      deals: Array.from({ length: options.boards }, () =>
        makeDeal(maxPasses, (p) => rng.shuffle(p), PACK),
      ),
      run: startRun(playerIds, options.boards, now),
      moves: Object.fromEntries(playerIds.map((id) => [id, [[]]])),
    };
  },

  getPlayerView(s, me) {
    const board = boardOf(s.run, me);
    return {
      ...tableView(s),
      me,
      board,
      since: sinceOf(s.run, me),
      solo: s.run.players.length === 1,
      current: finished(s.run, me) ? null : boardView(s, me, board),
      last: board > 0 ? boardView(s, me, board - 1) : null,
    };
  },

  getTableView: tableView,

  applyAction(s, id, action, _rng, now) {
    checkTurn(s.run, id, action.board);
    const n = action.board;
    const had = s.moves[id]![n]!;

    if (action.type === 'undo') {
      if (s.run.players.length !== 1) {
        throw new GameError('NO_UNDO', 'Undo is only available in solo play.');
      }
      if (action.from !== had.length || (action.key && action.key === s.undone)) {
        return s;
      }
      const moves = {
        ...s.moves,
        [id]: [...s.moves[id]!.slice(0, n), had.slice(0, -1)],
      };
      return { ...s, moves, undone: action.key };
    }

    if (action.from > had.length) throw new GameError('GAP', 'Some moves went missing.');
    const known = had.length - action.from;
    if (action.moves.slice(0, known).some((m, i) => m !== had[action.from + i])) {
      throw new GameError('STALE', 'This pyramid moved on somewhere else.');
    }
    const fresh = action.moves.slice(known);
    if (!fresh.length) return s;

    const deal = s.deals[n]!;
    let b = replay(deal, had, s.maxPasses);
    for (const m of fresh) {
      const next = step(deal, b, m, s.maxPasses);
      if (!next) {
        throw new GameError(
          'BAD_MOVE',
          m === DRAW ? 'No draws left.' : 'Those cards cannot be removed.',
        );
      }
      b = next;
    }

    const moves = {
      ...s.moves,
      [id]: [...s.moves[id]!.slice(0, n), [...had, ...fresh]],
    };
    if (!isOver(deal, b, s.maxPasses)) return { ...s, moves };

    const won = cleared(b);
    const rem = leftCount(b.gone);
    const run = finishBoard(
      s.run,
      id,
      {
        won,
        points: b.points,
        note: won ? 'Cleared' : `${rem} left`,
      },
      now,
      {
        unit: 'pyramid',
        text: won
          ? `{${id}} cleared ${s.run.count > 1 ? `pyramid ${n + 1}` : 'the pyramid'} on pass ${b.pass} (${clock(now - sinceOf(s.run, id))})`
          : `{${id}} ran out of moves${s.run.count > 1 ? ` on pyramid ${n + 1}` : ''} with ${plural(rem, 'card')} left`,
        tag: `${b.points}`,
        tone: won ? 'good' : undefined,
      },
    );
    if (!finished(run, id)) moves[id] = [...moves[id]!, []];
    return { ...s, moves, run };
  },

  nextTimer: (s) => runTimer(s.run),
  onTimer: (s, timer, _rng, now) => {
    const run = closeRun(s.run, timer, now);
    return run === s.run ? s : { ...s, run };
  },
  waitingOn: (s) => runWaiting(s.run),
  announce: (prev, next) =>
    announceRun(
      prev?.run ?? null,
      next.run,
      `${plural(next.run.count, 'pyramid')}. Clear pairs that add to 13.`,
    ),
  getResult: (s) => (s.run.over ? result(s, false) : null),
  partialResult: (s) => result(s, !s.run.over),

  // Everyone races on their own board, so each computer player keeps its own clock.
  realTime: true,
  botDelayMs: 1200,
  bot({ view, playerId, now, level, rng }) {
    const c = view.current;
    if (view.run.over || !c) return null;
    let due = view.since + 1200;
    for (let i = 0; i <= c.moves.length; i++) {
      due += botWait(level, `${playerId}:${view.run.startedAt}:${view.board}:${i}`);
    }
    if (now < due) return null;
    const deal = { cards: c.cards, stock: c.stock };
    const b = replay(deal, c.moves, c.maxPasses);
    const all = legalMoves(deal, b, c.maxPasses);
    if (!all.length) return null;
    const move =
      level === 'easy'
        ? rng.pick(all)
        : (suggestMove(deal, b, c.maxPasses, level === 'hard') ?? all[0]!);
    return { type: 'moves', board: view.board, from: c.moves.length, moves: [move] };
  },
};
