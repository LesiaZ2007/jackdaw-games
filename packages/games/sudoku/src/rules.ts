import { botFate, GameError, type BotLevel, type GameModule, type Rng } from '@jackdaw/engine';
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
import { BANK, type Level } from './bank';
import { boxRows, clashes, countEmpty, EMPTY, put, sizeOf, solve, type Size } from './grid';
import { meta } from './meta';

/**
 * Sudoku as a race: the same puzzles for everyone. Digits are placed on the phone and sent now
 * and then, so others can see how full a grid is; which digits went where stays private.
 */
export const MAX_BOARDS = 5;
export const CLOSE_MS = 180_000;

export const optionsSchema = z.object({
  size: z.enum(['full', 'quick']).describe('Grid'),
  level: z.enum(['easy', 'medium', 'hard']).describe('Difficulty'),
  boards: z.number().int().min(1).max(MAX_BOARDS).describe('Puzzles'),
});
export type SudokuOptions = z.infer<typeof optionsSchema>;

export const actionSchema = z.object({
  type: z.enum(['grid', 'hint']),
  /** Which puzzle (0-based), so a late resend can't touch the next one. */
  board: z.number().int().min(0).max(MAX_BOARDS),
  grid: z.string().regex(/^(?:[1-6.]{36}|[1-9.]{81})$/),
});
export type SudokuAction = z.infer<typeof actionSchema>;

export interface Puzzle {
  clues: string;
  /** Secret until the game is over. */
  answer: string;
}
export interface SudokuState {
  run: Run;
  puzzles: Puzzle[];
  grids: Record<string, string>;
  /** Squares filled in by a hint, by player and puzzle. Only someone playing alone gets them. */
  hints: Record<string, number[][]>;
}
export interface Progress {
  /** One character a square: a clue (c), filled in (x), or empty. Never a digit. */
  squares: string;
  left: number;
}
export interface SudokuTableView {
  run: Run;
  size: Size;
  progress: Record<string, Progress>;
}
export interface SudokuPlayerView extends SudokuTableView {
  me: string;
  board: number;
  since: number;
  clues: string;
  grid: string;
  hinted: number[];
}
export interface SudokuReveal {
  boards: { puzzle: Puzzle; times: Record<string, number> }[];
  /** Which puzzle each player was on at the end, and the empty squares left in it. */
  left: Record<string, { board: number; squares: number }>;
}

/** Turns a puzzle from the bank around and relabels it: same logic, new look. */
export function dress(source: string, rng: Rng): Puzzle {
  const size = sizeOf(source);
  const n = [...Array(size).keys()];
  const h = boxRows(size);
  const lines = (group: number) => {
    const bands = rng.shuffle([...Array(size / group).keys()]);
    return bands.flatMap((b) => rng.shuffle([...Array(group).keys()]).map((i) => b * group + i));
  };
  const rows = lines(h);
  const cols = lines(3);
  const flip = size === 9 && rng.next() < 0.5;
  const digits = rng.shuffle(n.map((i) => String(i + 1)));
  const cells = n.flatMap((r) =>
    n.map((c) => source[flip ? cols[c]! * size + rows[r]! : rows[r]! * size + cols[c]!]!),
  );
  const value = (ch: string) => digits[/\d/.test(ch) ? Number(ch) - 1 : ch.charCodeAt(0) - 97]!;
  return {
    clues: cells.map((ch) => (/\d/.test(ch) ? value(ch) : EMPTY)).join(''),
    answer: cells.map(value).join(''),
  };
}

const current = (s: SudokuState, id: string) => Math.min(boardOf(s.run, id), s.run.count - 1);

function tableView(s: SudokuState): SudokuTableView {
  return {
    run: s.run,
    size: sizeOf(s.puzzles[0]!.clues),
    progress: Object.fromEntries(
      s.run.players.map((id) => {
        const { clues } = s.puzzles[current(s, id)]!;
        const grid = s.grids[id]!;
        return [
          id,
          {
            squares: [...grid]
              .map((d, i) => (clues[i] !== EMPTY ? 'c' : d === EMPTY ? EMPTY : 'x'))
              .join(''),
            left: countEmpty(grid),
          },
        ];
      }),
    ),
  };
}

function result(s: SudokuState, early: boolean) {
  const times = s.puzzles.map((_, n) =>
    Object.fromEntries(
      s.run.players.flatMap((id) => {
        const done = s.run.done[id]!;
        return done[n] ? [[id, done[n].at - (n ? done[n - 1]!.at : s.run.startedAt)]] : [];
      }),
    ),
  );
  const facts: { label: string; text: string; playerIds?: string[]; tone?: 'good' | 'bad' }[] = [];
  const left = Object.fromEntries(
    s.run.players.map((id) => [
      id,
      {
        board: boardOf(s.run, id),
        squares: finished(s.run, id) ? 0 : countEmpty(s.grids[id]!),
      },
    ]),
  );
  const close = s.run.players
    .filter(
      (id) =>
        left[id]!.board === s.run.count - 1 && left[id]!.squares > 0 && left[id]!.squares <= 6,
    )
    .sort((a, b) => left[a]!.squares - left[b]!.squares)[0];
  if (close)
    facts.push({
      label: 'So close',
      text: `{${close}} was ${plural(left[close]!.squares, 'square')} short.`,
      playerIds: [close],
      tone: 'bad',
    });
  times.forEach((byId, n) => {
    const [a, b] = Object.entries(byId).sort((x, y) => x[1] - y[1]);
    if (a && b && b[1] - a[1] <= 10_000)
      facts.push({
        label: 'Neck and neck',
        text: `{${a[0]}} beat {${b[0]}} by ${plural(Math.max(1, Math.round((b[1] - a[1]) / 1000)), 'second')}${s.run.count > 1 ? ` on puzzle ${n + 1}` : ''}.`,
        playerIds: [a[0], b[0]],
        tone: 'good',
      });
  });
  const seen = Math.max(1, ...s.run.players.map((id) => boardOf(s.run, id)));
  return runResult(s.run, {
    unit: 'puzzle',
    early,
    reveal: {
      boards: s.puzzles
        .slice(0, early ? seen : undefined)
        .map((puzzle, n) => ({ puzzle, times: times[n]! })),
      left,
    } satisfies SudokuReveal,
    facts,
  });
}

/** How long a bot takes over one empty square, on average. */
const PACE: Record<BotLevel, number> = { easy: 11_000, normal: 7000, hard: 4200 };

export const sudoku: GameModule<
  SudokuState,
  SudokuAction,
  SudokuPlayerView,
  SudokuTableView,
  SudokuOptions
> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: () => ({ size: 'full', level: 'easy', boards: 1 }),

  setup({ playerIds, options, rng, now }) {
    const level: Level = options.level;
    const bank = rng.shuffle(BANK[options.size === 'quick' ? 6 : 9][level]);
    const puzzles = bank.slice(0, options.boards).map((p) => dress(p, rng));
    return {
      run: startRun(playerIds, puzzles.length, now, CLOSE_MS),
      puzzles,
      grids: Object.fromEntries(playerIds.map((id) => [id, puzzles[0]!.clues])),
      hints: Object.fromEntries(playerIds.map((id) => [id, puzzles.map(() => [])])),
    };
  },

  getPlayerView(s, me) {
    const n = current(s, me);
    return {
      ...tableView(s),
      me,
      board: boardOf(s.run, me),
      since: sinceOf(s.run, me),
      clues: s.puzzles[n]!.clues,
      grid: s.grids[me]!,
      hinted: s.hints[me]![n]!,
    };
  },
  getTableView: tableView,

  applyAction(s, id, action, rng, now) {
    checkTurn(s.run, id, action.board);
    const n = action.board;
    const { clues, answer } = s.puzzles[n]!;
    let grid = action.grid;
    if (grid.length !== clues.length || [...clues].some((d, i) => d !== EMPTY && d !== grid[i]))
      throw new GameError('CLUE', "The printed numbers can't change.");
    let hints = s.hints;
    if (action.type === 'hint') {
      if (s.run.players.length > 1) throw new GameError('NO_HINTS', 'Hints are for playing alone.');
      const open = [...answer].flatMap((d, i) => (grid[i] === d ? [] : [i]));
      // A wrong digit is put right before an empty square is filled.
      const wrong = open.filter((i) => grid[i] !== EMPTY);
      if (!open.length) throw new GameError('SOLVED', 'Every square is right.');
      const cell = rng.pick(wrong.length ? wrong : open);
      grid = put(grid, cell, answer[cell]!);
      hints = {
        ...hints,
        [id]: hints[id]!.map((h, i) => (i === n ? [...h.filter((c) => c !== cell), cell] : h)),
      };
    }
    if (grid === s.grids[id]) return s;
    const grids = { ...s.grids, [id]: grid };
    if (grid !== answer) return { ...s, grids, hints };
    const helped = hints[id]![n]!.length;
    const took = clock(now - sinceOf(s.run, id));
    const run = finishBoard(
      s.run,
      id,
      { won: true, points: 1, note: helped ? plural(helped, 'hint') : took },
      now,
      {
        unit: 'puzzle',
        text: `{${id}} solved ${s.run.count > 1 ? `puzzle ${n + 1}` : 'the grid'} in ${took}${helped ? ` with ${plural(helped, 'hint')}` : ''}`,
        tag: took,
        tone: 'good',
      },
    );
    if (!finished(run, id)) grids[id] = s.puzzles[n + 1]!.clues;
    return { ...s, grids, hints, run };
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
      next.run.count > 1 ? `${next.run.count} grids to cross.` : 'One grid. Same for everyone.',
    ),
  getResult: (s) => (s.run.over ? result(s, false) : null),
  partialResult: (s) => result(s, !s.run.over),

  // Everyone races on their own board, so each computer player keeps its own clock.
  realTime: true,
  botDelayMs: 4000,
  bot({ view, playerId, now, level }) {
    if (view.run.over || finished(view.run, view.me)) return null;
    const open = [...view.clues].flatMap((d, i) => (d === EMPTY ? [i] : []));
    const fate = botFate(`${playerId}:${view.run.startedAt}:${view.board}`);
    const total = open.length * PACE[level] * (0.8 + fate.next() * 0.45);
    // Slow to start, quicker as the grid closes in.
    const share = Math.min(1, Math.max(0, now - view.since) / total) ** 1.25;
    const want = Math.floor(open.length * share);
    if (want <= open.length - countEmpty(view.grid)) return null;
    const answer = solve(view.clues);
    if (!answer) return null;
    let grid = view.clues;
    for (const cell of fate.shuffle(open).slice(0, want)) grid = put(grid, cell, answer[cell]!);
    return { type: 'grid', board: view.board, grid };
  },
};

export { clashes };
