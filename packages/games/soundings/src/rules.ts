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
  around,
  deduce,
  depths,
  makeField,
  SIZES,
  spread,
  type Field,
  type SizeName,
} from './field';
import { meta } from './meta';

/**
 * Minesweeper: open every square of water without touching a mine. A number counts the mines around
 * it. Everyone gets the same charts in the same order, and each has one square open to begin with
 * and never needs a guess. The third mine sinks you. The mines stay on the server; marks are the
 * player's own business and never leave their phone.
 */
export const HULLS = 3;
export const MAX_CHARTS = 5;
/** The most squares one action may open: enough for everything around a number, and quick taps. */
export const MAX_OPEN = 12;
/** How long the last board stays up: long enough for its flags to go in, or its mines to go off. */
export const SETTLE = { won: 2200, lost: 3000 };

export const optionsSchema = z.object({
  charts: z.number().int().min(1).max(MAX_CHARTS).describe('Boards'),
  size: z.enum(['cove', 'bay', 'strait']).describe('Water'),
});
export type SoundingsOptions = z.infer<typeof optionsSchema>;

export const actionSchema = z.object({
  type: z.literal('open'),
  /** Which chart (0-based), so a late resend can't open squares on the next one. */
  board: z.number().int().min(0).max(MAX_CHARTS),
  cells: z.array(z.number().int().min(0).max(200)).min(1).max(MAX_OPEN),
});
export type SoundingsAction = z.infer<typeof actionSchema>;

/** One player's work on one chart. */
export interface Log {
  open: number[];
  hits: number[];
  /** Actions taken, for pacing the bots. */
  moves: number;
}
export interface SoundingsState {
  run: Run;
  size: SizeName;
  /** Secret: where the mines are. */
  fields: Field[];
  /** Which squares each player has opened. Secret from the others, who have the same chart. */
  logs: Record<string, Log[]>;
  /** The last board stays up until this time, for its flags or its blasts, before the results. */
  settle?: number | null;
}

export interface ChartView {
  cols: number;
  rows: number;
  mines: number;
  start: number;
  /** A number for open water, -1 for a mine (hit, or shown at the end), null while covered. */
  cells: (number | null)[];
  hits: number[];
  moves: number;
  won?: boolean;
}
/** How far along a player is, never where. */
export interface Progress {
  open: number;
  of: number;
  hits: number;
}
export interface SoundingsTableView {
  run: Run;
  progress: Record<string, Progress>;
}
export interface SoundingsPlayerView extends SoundingsTableView {
  me: string;
  board: number;
  since: number;
  chart: ChartView | null;
  /** The chart just finished, with every mine showing. */
  last: ChartView | null;
}
export interface SoundingsReveal {
  charts: { chart: ChartView; hits: Record<string, number | null> }[];
}

export const pointsFor = (hits: number): number => (hits >= HULLS ? 0 : 5 - 2 * hits);

const water = (s: SoundingsState) => {
  const z = SIZES[s.size];
  return z.cols * z.rows - z.mines;
};

function firstLog(s: Pick<SoundingsState, 'size' | 'fields'>, n: number): Log {
  const size = SIZES[s.size];
  const f = s.fields[n]!;
  return { open: spread(size, depths(size, f), new Set(), f.start), hits: [], moves: 0 };
}

function chartView(s: SoundingsState, n: number, log: Log, over: boolean): ChartView {
  const { cols, rows, mines } = SIZES[s.size];
  const depth = depths(SIZES[s.size], s.fields[n]!);
  const open = new Set(log.open);
  return {
    cols,
    rows,
    mines,
    start: s.fields[n]!.start,
    cells: depth.map((d, i) => (open.has(i) || log.hits.includes(i) || (over && d < 0) ? d : null)),
    hits: log.hits,
    moves: log.moves,
    ...(over ? { won: log.hits.length < HULLS } : {}),
  };
}

function tableView(s: SoundingsState): SoundingsTableView {
  return {
    run: s.run,
    progress: Object.fromEntries(
      s.run.players.map((id) => {
        const log = s.logs[id]![Math.min(boardOf(s.run, id), s.run.count - 1)]!;
        return [id, { open: log.open.length, of: water(s), hits: log.hits.length }];
      }),
    ),
  };
}

function result(s: SoundingsState, early: boolean) {
  const seen = Math.max(1, ...s.run.players.map((id) => boardOf(s.run, id)));
  const charts = s.fields.slice(0, early ? seen : s.run.count).map((f, n) => ({
    chart: chartView(
      s,
      n,
      {
        open: depths(SIZES[s.size], f).flatMap((d, i) => (d >= 0 ? [i] : [])),
        hits: [],
        moves: 0,
      },
      true,
    ),
    // Only those who got to the end of it, one way or the other.
    hits: Object.fromEntries(
      s.run.players.flatMap((id) => {
        const e = s.run.done[id]![n];
        return e ? [[id, e.won ? s.logs[id]![n]!.hits.length : null]] : [];
      }),
    ),
  }));
  const facts: { label: string; text: string; playerIds?: string[]; tone?: 'good' | 'bad' }[] = [];
  for (const id of s.run.players) {
    const clean = s.run.done[id]!.filter((e, n) => e.won && !s.logs[id]![n]!.hits.length).length;
    if (clean)
      facts.push({
        label: 'Clean run',
        text: `{${id}} cleared ${clean === 1 ? 'a board' : plural(clean, 'board')} without touching a mine.`,
        playerIds: [id],
        tone: 'good',
      });
    const sunk = s.run.done[id]!.filter((e) => !e.won).length;
    if (sunk)
      facts.push({
        label: 'Three mines',
        text: `{${id}} found ${plural(sunk * HULLS, 'mine')} the hard way${sunk > 1 ? `, on ${plural(sunk, 'board')}` : ''}.`,
        playerIds: [id],
        tone: 'bad',
      });
  }
  return runResult(s.run, {
    unit: 'board',
    early,
    reveal: { charts } satisfies SoundingsReveal,
    facts: facts.slice(0, 4),
    ...(s.run.players.length > 1
      ? {
          bars: [
            {
              title: 'Mines hit',
              rows: s.run.players.map((playerId) => ({
                playerId,
                value: s.logs[playerId]!.reduce((n, l) => n + l.hits.length, 0),
              })),
            },
          ],
        }
      : {}),
  });
}

/** Milliseconds a bot thinks before each move. */
function botWait(level: BotLevel, key: string): number {
  const base: Record<BotLevel, number> = { easy: 5600, normal: 4000, hard: 2700 };
  return base[level] * (0.5 + botFate(key).next());
}

export const soundings: GameModule<
  SoundingsState,
  SoundingsAction,
  SoundingsPlayerView,
  SoundingsTableView,
  SoundingsOptions
> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: (n) => ({ charts: n === 1 ? 1 : 2, size: 'bay' }),

  setup({ playerIds, options, rng, now }) {
    const fields = Array.from({ length: options.charts }, () =>
      makeField(SIZES[options.size], () => rng.next()),
    );
    const s = { size: options.size, fields };
    return {
      ...s,
      run: startRun(playerIds, options.charts, now),
      logs: Object.fromEntries(playerIds.map((id) => [id, [firstLog(s, 0)]])),
    };
  },

  getPlayerView(s, me) {
    const board = boardOf(s.run, me);
    const logs = s.logs[me] ?? [];
    return {
      ...tableView(s),
      me,
      board,
      since: sinceOf(s.run, me),
      chart: finished(s.run, me) ? null : chartView(s, board, logs[board]!, false),
      last: board > 0 ? chartView(s, board - 1, logs[board - 1]!, true) : null,
    };
  },
  getTableView: tableView,

  applyAction(s, id, action, _rng, now) {
    checkTurn(s.run, id, action.board);
    const size = SIZES[s.size];
    const n = action.board;
    const depth = depths(size, s.fields[n]!);
    const log = s.logs[id]![n]!;
    const open = new Set(log.open);
    const hits = [...log.hits];
    for (const c of action.cells) {
      if (c >= depth.length) throw new GameError('OFF_CHART', "That's off the board.");
      if (open.has(c) || hits.includes(c)) continue;
      if (depth[c]! < 0) {
        // The rest of a handful was tapped before this was known, so it stays covered.
        hits.push(c);
        break;
      }
      for (const j of spread(size, depth, open, c)) open.add(j);
    }
    if (open.size === log.open.length && hits.length === log.hits.length)
      throw new GameError('OPEN', 'That square is already open.');
    const next: Log = { open: [...open], hits, moves: log.moves + 1 };
    const logs = { ...s.logs, [id]: [...s.logs[id]!.slice(0, n), next] };
    const won = open.size === water(s);
    if (!won && hits.length < HULLS) return { ...s, logs };
    const run = finishBoard(
      s.run,
      id,
      {
        won,
        points: won ? pointsFor(hits.length) : 0,
        note: won ? (hits.length ? plural(hits.length, 'mine') : 'Clean') : 'Lost',
      },
      now,
      {
        unit: 'board',
        text: won
          ? `{${id}} cleared ${s.run.count > 1 ? `board ${n + 1}` : 'the board'} ${hits.length ? `and hit ${plural(hits.length, 'mine')}` : 'without a scratch'} (${clock(now - sinceOf(s.run, id))})`
          : `{${id}} hit a third mine with ${plural(water(s) - open.size, 'square')} to go`,
        tag: won ? (hits.length ? plural(hits.length, 'mine') : 'Clean') : 'Lost',
        tone: won ? (hits.length ? undefined : 'good') : 'bad',
      },
    );
    if (!finished(run, id)) logs[id] = [...logs[id]!, firstLog(s, n + 1)];
    return {
      ...s,
      logs,
      run,
      ...(run.over ? { settle: now + (won ? SETTLE.won : SETTLE.lost) } : {}),
    };
  },

  nextTimer: (s) => (s.settle ? { id: 'settle', at: s.settle } : runTimer(s.run)),
  onTimer: (s, timer, _rng, now) => {
    if (timer === 'settle') return s.settle && now >= s.settle ? { ...s, settle: null } : s;
    const run = closeRun(s.run, timer, now);
    return run === s.run ? s : { ...s, run };
  },
  waitingOn: (s) => runWaiting(s.run),
  announce: (prev, next) =>
    announceRun(
      prev?.run ?? null,
      next.run,
      `${plural(next.run.count, 'board')} to fill in. The third mine ends it.`,
    ),
  getResult: (s) => (s.run.over && !s.settle ? result(s, false) : null),
  partialResult: (s) => result(s, !s.run.over),

  // Everyone races on their own board, so each computer player keeps its own clock.
  realTime: true,
  botDelayMs: 1200,
  bot({ view, playerId, now, level, rng }) {
    const c = view.chart;
    if (view.run.over || !c) return null;
    let due = view.since;
    for (let i = 0; i <= c.moves; i++)
      due += botWait(level, `${playerId}:${view.run.startedAt}:${view.board}:${i}`);
    if (now < due) return null;
    const { safe, mines } = deduce(c, c.cells);
    const covered = c.cells.flatMap((v, i) => (v === null ? [i] : []));
    const edge = covered.filter((i) => around(c)[i]!.some((j) => (c.cells[j] ?? -1) >= 0));
    const slip = rng.next() < { easy: 0.07, normal: 0.025, hard: 0.004 }[level];
    let cells: number[];
    if (safe.length && !slip) {
      // Works outward from one spot, a few squares at a time.
      const from = rng.pick(safe);
      const far = (i: number) =>
        Math.max(
          Math.abs((i % c.cols) - (from % c.cols)),
          Math.abs(Math.floor(i / c.cols) - Math.floor(from / c.cols)),
        );
      cells = [...safe].sort((a, b) => far(a) - far(b)).slice(0, level === 'hard' ? 4 : 2);
    } else {
      // A slip can land anywhere along the edge; a real guess keeps off the mines it knows.
      const maybe = (edge.length ? edge : covered).filter((i) => slip || !mines.includes(i));
      const pool = maybe.length ? maybe : covered;
      if (!pool.length) return null;
      cells = [rng.pick(pool)];
    }
    return { type: 'open', board: view.board, cells };
  },
};
