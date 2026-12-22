import {
  GameError,
  type Announcement,
  type GameResult,
  type GameStory,
  type RecapEvent,
  type Standing,
} from '@jackdaw/engine';

/**
 * A run: everyone gets the same boards in the same order and plays them on their own phone.
 * Alone it's a puzzle book, with friends it's a race. Each finished board earns points; most
 * points wins and the quicker run breaks a tie. Once somebody has finished them all, everyone
 * else gets `closeMs` to finish, then the run ends.
 *
 * A game keeps its boards and rules to itself and embeds one `Run` in its state. Everything in
 * a `Run` is public: never put an answer in an entry's `note` that others may still be solving.
 */
export interface RunEntry {
  /** Server time the board was finished. */
  at: number;
  /** Solved, or given up / out of tries. */
  won: boolean;
  points: number;
  /** A short public note: "4 guesses", "2 left". Never the answer. */
  note?: string;
}

export interface Run {
  players: string[];
  count: number;
  startedAt: number;
  done: Record<string, RunEntry[]>;
  closeMs: number;
  /** Set once someone has finished and others are still going. */
  closesAt: number | null;
  over: boolean;
  recap: RecapEvent[];
}

export const CLOSE_MS = 120_000;

export function startRun(players: string[], count: number, now: number, closeMs = CLOSE_MS): Run {
  return {
    players,
    count,
    startedAt: now,
    done: Object.fromEntries(players.map((id) => [id, []])),
    closeMs,
    closesAt: null,
    over: false,
    recap: [],
  };
}

export const boardOf = (run: Run, id: string): number => run.done[id]?.length ?? 0;
export const finished = (run: Run, id: string): boolean => boardOf(run, id) >= run.count;
export const pointsOf = (run: Run, id: string): number =>
  (run.done[id] ?? []).reduce((sum, e) => sum + e.points, 0);
/** When this player started the board they're on. */
export const sinceOf = (run: Run, id: string): number => run.done[id]?.at(-1)?.at ?? run.startedAt;
/** Time from the start to this player's last finished board. */
export const tookOf = (run: Run, id: string): number => sinceOf(run, id) - run.startedAt;

/** Best first: most points, then the quicker run; players with nothing yet keep seat order. */
export function ranking(run: Run): string[] {
  const time = (id: string) => (run.done[id]?.length ? tookOf(run, id) : Infinity);
  return [...run.players].sort((a, b) => {
    const d = pointsOf(run, b) - pointsOf(run, a);
    if (d) return d;
    const ta = time(a);
    const tb = time(b);
    return ta === tb ? 0 : ta - tb;
  });
}

/** Throws unless this player may still act on this board. */
export function checkTurn(run: Run, id: string, board: number): void {
  if (run.over) throw new GameError('GAME_OVER', 'This game is over.');
  if (!run.players.includes(id)) throw new GameError('NOT_A_PLAYER', "You're not in this game.");
  if (finished(run, id)) throw new GameError('DONE', "You've finished them all.");
  if (board !== boardOf(run, id)) throw new GameError('STALE', 'That board was already counted.');
}

export function clock(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
export const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

export interface FinishText {
  /** "word", "board": what one board is called. */
  unit: string;
  /** Recap line; `{id}` is the player. */
  text: string;
  tag: string;
  tone?: 'good' | 'bad';
}

/** Records a finished board, and starts or ends the last call. */
export function finishBoard(
  run: Run,
  id: string,
  entry: Omit<RunEntry, 'at'>,
  now: number,
  say: FinishText,
): Run {
  const done = { ...run.done, [id]: [...run.done[id]!, { ...entry, at: now }] };
  const through = run.players.filter((p) => done[p]!.length >= run.count);
  const over = through.length === run.players.length;
  const first = !over && through.length === 1 && through[0] === id;
  const recap: RecapEvent[] = [
    ...run.recap,
    {
      round: done[id]!.length,
      actor: id,
      text: say.text,
      tag: say.tag,
      ...(say.tone ? { tone: say.tone } : {}),
      ...(done[id]!.length >= run.count ? { key: true } : {}),
    },
  ];
  if (first)
    recap.push({
      actor: id,
      text: `{${id}} finished first; everyone else has ${clock(run.closeMs)}`,
      tag: 'Last call',
      key: true,
    });
  return {
    ...run,
    done,
    over,
    closesAt: over ? null : (run.closesAt ?? (first ? now + run.closeMs : null)),
    recap,
  };
}

export const runTimer = (run: Run) =>
  run.closesAt !== null && !run.over ? { id: 'close', at: run.closesAt } : null;

/** Ends the run when the last call is up; the same object when there's nothing to do. */
export function closeRun(run: Run, timerId: string, now: number): Run {
  if (timerId !== 'close' || run.over || run.closesAt === null || now < run.closesAt) return run;
  const late = run.players.filter((id) => !finished(run, id));
  return {
    ...run,
    over: true,
    closesAt: null,
    recap: [
      ...run.recap,
      {
        text: `Time called: ${late.map((id) => `{${id}} (${boardOf(run, id)}/${run.count})`).join(', ')} didn't finish`,
        tag: "Time's up",
        tone: 'bad',
        key: true,
      },
    ],
  };
}

export const runWaiting = (run: Run): string[] =>
  run.over ? [] : run.players.filter((id) => !finished(run, id));

export function announceRun(prev: Run | null, next: Run, opening: string): Announcement[] {
  if (!prev) return [opening];
  const lines: Announcement[] = [];
  if (next.players.length > 1)
    for (const id of next.players)
      if (finished(next, id) && !finished(prev, id))
        lines.push(`{${id}} finished in ${clock(tookOf(next, id))}.`);
  if (next.closesAt !== null && prev.closesAt === null)
    lines.push(`${clock(next.closeMs)} left for everyone else.`);
  return lines;
}

/** The part of a result every run shares. Null while nobody has finished a board. */
export function runResult(
  run: Run,
  o: {
    unit: string;
    reveal: unknown;
    /** Ended early by the host. */
    early: boolean;
    facts?: NonNullable<GameStory['facts']>;
    bars?: NonNullable<GameStory['bars']>;
  },
): GameResult | null {
  const order = ranking(run);
  const best = order[0]!;
  if (!run.players.some((id) => boardOf(run, id) > 0)) {
    if (o.early || !run.over) return null;
  }
  const solo = run.players.length === 1;
  const top = pointsOf(run, best);
  const winners = solo
    ? run.done[best]!.length >= run.count && run.done[best]!.some((e) => e.won)
      ? [best]
      : []
    : top === 0
      ? []
      : order.filter((id) => pointsOf(run, id) === top && tookOf(run, id) === tookOf(run, best));
  const won = (id: string) => run.done[id]!.filter((e) => e.won).length;
  const splits = (id: string) =>
    run.done[id]!.map((e, i, all) => e.at - (i === 0 ? run.startedAt : all[i - 1]!.at));
  const standings: Standing[] = run.players.map((playerId) => ({
    playerId,
    outcome: winners.includes(playerId)
      ? winners.length === run.players.length && !solo
        ? 'draw'
        : 'win'
      : winners.length === 0 && !solo
        ? 'draw'
        : 'loss',
  }));
  let quick: { id: string; ms: number; n: number } | null = null;
  for (const id of run.players)
    splits(id).forEach((ms, i) => {
      if (run.done[id]![i]!.won && (!quick || ms < quick.ms)) quick = { id, ms, n: i + 1 };
    });
  const fast = quick as { id: string; ms: number; n: number } | null;
  const story: GameStory = {
    headlines: [
      { label: 'Best score', value: String(top), playerId: best },
      { label: 'Solved', value: `${won(best)}/${run.count}`, playerId: best },
      ...(fast
        ? [
            {
              label: `Quickest ${o.unit}`,
              value: clock(fast.ms),
              detail: `{${fast.id}}, ${o.unit} ${fast.n}`,
              playerId: fast.id,
            },
          ]
        : []),
    ],
    ...(run.count > 1
      ? {
          charts: [
            {
              title: 'Points',
              xLabel: o.unit[0]!.toUpperCase() + o.unit.slice(1),
              series: run.players.map((playerId) => ({
                playerId,
                points: run.done[playerId]!.reduce<number[]>(
                  (acc, e) => [...acc, acc.at(-1)! + e.points],
                  [0],
                ),
              })),
            },
          ],
        }
      : {}),
    ...(o.bars ? { bars: o.bars } : {}),
    ...(o.facts?.length ? { facts: o.facts } : {}),
  };
  return {
    winners,
    summary: solo
      ? `${won(best)} of ${plural(run.count, o.unit)} solved in ${clock(tookOf(run, best))}`
      : winners.length === 0
        ? `Nobody scored`
        : `${plural(top, 'point')} in ${clock(tookOf(run, best))}${winners.length > 1 ? ', a tie' : ''}`,
    reveal: o.reveal,
    recap: run.recap,
    roundName: o.unit[0]!.toUpperCase() + o.unit.slice(1),
    story,
    standings,
    stats: {
      columns: ['Points', 'Solved', 'Time'],
      rows: order.map((playerId) => ({
        playerId,
        values: [
          String(pointsOf(run, playerId)),
          `${won(playerId)}/${run.count}`,
          run.done[playerId]!.length ? clock(tookOf(run, playerId)) : '-',
        ],
      })),
    },
    ...(fast
      ? {
          highlights: [
            {
              award: `Fastest ${o.unit}`,
              playerIds: [fast.id],
              text: `in ${clock(fast.ms)}`,
              value: -fast.ms,
            },
          ],
        }
      : {}),
  };
}
