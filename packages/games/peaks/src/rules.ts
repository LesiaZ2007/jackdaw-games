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
  bestRun,
  cleared,
  isOver,
  makeDeal,
  playable,
  replay,
  step,
  summits,
  TURN,
  type Day,
  type Deal,
} from './day';
import { meta } from './meta';

/**
 * TriPeaks with every card face up. Take cards one higher or one lower than the last;
 * the longer the run, the more each is worth. The pack is the daylight, one card to the hour. Moves
 * are made on the phone and sent in a bunch whenever an hour is turned.
 */
export const MAX_DAYS = 5;
export const HOURS = { summer: 24, autumn: 20, winter: 17 } as const;
export type Season = keyof typeof HOURS;
/** Hours of the pack a phone is told ahead of time, so turning one never waits for the server. */
export const AHEAD = 2;

export const optionsSchema = z.object({
  days: z.number().int().min(1).max(MAX_DAYS).describe('Days'),
  season: z.enum(['summer', 'autumn', 'winter']).describe('Season'),
});
export type PeaksOptions = z.infer<typeof optionsSchema>;

export const actionSchema = z.object({
  type: z.literal('moves'),
  /** Which day (0-based), so a late resend can't touch the next one. */
  board: z.number().int().min(0).max(MAX_DAYS),
  /** How many moves the phone had already sent, so a resend never counts twice. */
  from: z.number().int().min(0).max(60),
  /** Cards by their place on the mountains, or -1 to turn an hour. */
  moves: z.array(z.number().int().min(TURN).max(27)).min(1).max(60),
});
export type PeaksAction = z.infer<typeof actionSchema>;

export interface PeaksState {
  run: Run;
  season: Season;
  /** Secret: the hours to come. */
  deals: Deal[];
  moves: Record<string, number[][]>;
}

export interface DayView {
  cards: number[];
  /** The hours so far and the next few. */
  pack: number[];
  hours: number;
  moves: number[];
}
/** What everyone can see of a player's day. */
export interface Progress {
  gone: number;
  hour: number;
  points: number;
}
export interface PeaksTableView {
  run: Run;
  hours: number;
  progress: Record<string, Progress>;
}
export interface PeaksPlayerView extends PeaksTableView {
  me: string;
  board: number;
  since: number;
  day: DayView | null;
  /** The day just finished. */
  last: DayView | null;
}
export interface PeaksReveal {
  hours: number;
  days: Record<string, Progress>[];
}

const dayOf = (s: PeaksState, id: string, n: number): Day =>
  replay(s.deals[n]!, s.moves[id]![n] ?? [], HOURS[s.season]);

function dayView(s: PeaksState, id: string, n: number): DayView {
  const moves = s.moves[id]![n] ?? [];
  const hour = moves.filter((m) => m === TURN).length;
  return {
    cards: s.deals[n]!.cards,
    pack: s.deals[n]!.pack.slice(0, hour + 1 + AHEAD),
    hours: HOURS[s.season],
    moves,
  };
}

const progressOf = ({ gone, hour, points }: Day): Progress => ({ gone, hour, points });

function tableView(s: PeaksState): PeaksTableView {
  return {
    run: s.run,
    hours: HOURS[s.season],
    progress: Object.fromEntries(
      s.run.players.map((id) => [
        id,
        progressOf(dayOf(s, id, Math.min(boardOf(s.run, id), s.run.count - 1))),
      ]),
    ),
  };
}

function result(s: PeaksState, early: boolean) {
  const hours = HOURS[s.season];
  const seen = Math.max(1, ...s.run.players.map((id) => boardOf(s.run, id)));
  const days = Array.from({ length: early ? seen : s.run.count }, (_, n) =>
    Object.fromEntries(
      s.run.players.flatMap((id) =>
        s.run.done[id]![n] ? [[id, progressOf(dayOf(s, id, n))] as const] : [],
      ),
    ),
  );
  const facts: { label: string; text: string; playerIds?: string[]; tone?: 'good' | 'bad' }[] = [];
  const all = s.run.players.flatMap((id) =>
    s.run.done[id]!.map((_, n) => ({ id, day: dayOf(s, id, n) })),
  );
  const long = all.reduce<(typeof all)[number] | null>(
    (a, b) => (b.day.best > (a?.day.best ?? 2) ? b : a),
    null,
  );
  if (long)
    facts.push({
      label: 'Longest run',
      text: `{${long.id}} took ${plural(long.day.best, 'card')} in one go.`,
      playerIds: [long.id],
      tone: 'good',
    });
  const early1 = all
    .filter((a) => cleared(a.day))
    .reduce<(typeof all)[number] | null>((a, b) => (!a || b.day.hour < a.day.hour ? b : a), null);
  if (early1)
    facts.push({
      label: 'Home before dark',
      text: `{${early1.id}} cleared all three peaks with ${plural(hours - 1 - early1.day.hour, 'hour')} of light left.`,
      playerIds: [early1.id],
      tone: 'good',
    });
  const close = all
    .filter((a) => !cleared(a.day))
    .reduce<(typeof all)[number] | null>((a, b) => (left(b.day) < left(a?.day) ? b : a), null);
  if (close && left(close.day) <= 3)
    facts.push({
      label: 'So close',
      text: `{${close.id}} ran out of light with ${plural(left(close.day), 'card')} standing.`,
      playerIds: [close.id],
      tone: 'bad',
    });
  return runResult(s.run, {
    unit: 'day',
    early,
    reveal: { hours, days } satisfies PeaksReveal,
    facts,
    ...(s.run.players.length > 1
      ? {
          bars: [
            {
              title: 'Peaks reached',
              rows: s.run.players.map((playerId) => ({
                playerId,
                value: s.run.done[playerId]!.reduce(
                  (n, _, i) => n + summits(dayOf(s, playerId, i).gone),
                  0,
                ),
              })),
            },
          ],
        }
      : {}),
  });
}
/** Cards still standing. */
export const left = (d: Pick<Day, 'gone'> | undefined): number => {
  let n = 28;
  for (let b = d?.gone ?? 0; b; b &= b - 1) n--;
  return n;
};

/** Milliseconds a bot takes over one card or one hour. */
function botWait(level: BotLevel, key: string): number {
  const base: Record<BotLevel, number> = { easy: 3400, normal: 2600, hard: 1900 };
  return base[level] * (0.5 + botFate(key).next());
}

export const peaks: GameModule<
  PeaksState,
  PeaksAction,
  PeaksPlayerView,
  PeaksTableView,
  PeaksOptions
> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: (n) => ({ days: n === 1 ? 1 : 3, season: 'summer' }),

  setup({ playerIds, options, rng, now }) {
    return {
      season: options.season,
      deals: Array.from({ length: options.days }, () =>
        makeDeal(HOURS[options.season], (p) => rng.shuffle(p)),
      ),
      run: startRun(playerIds, options.days, now),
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
      day: finished(s.run, me) ? null : dayView(s, me, board),
      last: board > 0 ? dayView(s, me, board - 1) : null,
    };
  },
  getTableView: tableView,

  applyAction(s, id, action, _rng, now) {
    checkTurn(s.run, id, action.board);
    const n = action.board;
    const hours = HOURS[s.season];
    const deal = s.deals[n]!;
    const had = s.moves[id]![n]!;
    if (action.from > had.length) throw new GameError('GAP', 'Some moves went missing.');
    const known = had.length - action.from;
    if (action.moves.slice(0, known).some((m, i) => m !== had[action.from + i]))
      throw new GameError('STALE', 'This day went on somewhere else.');
    const fresh = action.moves.slice(known);
    // Sent twice, because the phone never heard that it arrived.
    if (!fresh.length) return s;
    let day = replay(deal, had, hours);
    for (const m of fresh) {
      const to = step(deal, day, m, hours);
      if (!to)
        throw new GameError(
          'NO_FIT',
          m === TURN ? "There's no more light." : "That card doesn't fit.",
        );
      day = to;
    }
    const moves = {
      ...s.moves,
      [id]: [...s.moves[id]!.slice(0, n), [...had, ...fresh]],
    };
    if (!isOver(deal, day, hours)) return { ...s, moves };
    const won = cleared(day);
    const still = left(day);
    const spare = hours - 1 - day.hour;
    const run = finishBoard(
      s.run,
      id,
      {
        won,
        points: day.points,
        note: won ? 'All down' : `${still} left`,
      },
      now,
      {
        unit: 'day',
        text: won
          ? `{${id}} took all three peaks${s.run.count > 1 ? ` on day ${n + 1}` : ''} with ${spare ? plural(spare, 'hour') : 'no light'} to spare (${clock(now - sinceOf(s.run, id))})`
          : `{${id}} ran out of light${s.run.count > 1 ? ` on day ${n + 1}` : ''} with ${plural(still, 'card')} standing`,
        tag: `${day.points}`,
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
      `${plural(next.run.count, 'day')} on the mountains. Be down before dark.`,
    ),
  getResult: (s) => (s.run.over ? result(s, false) : null),
  partialResult: (s) => result(s, !s.run.over),

  // Everyone races on their own board, so each computer player keeps its own clock.
  realTime: true,
  botDelayMs: 1500,
  bot({ view, playerId, now, level, rng }) {
    const d = view.day;
    if (view.run.over || !d) return null;
    let due = view.since + 1500;
    for (let i = 0; i <= d.moves.length; i++)
      due += botWait(level, `${playerId}:${view.run.startedAt}:${view.board}:${i}`);
    if (now < due) return null;
    const deal = { cards: d.cards, pack: d.pack };
    const day = replay(deal, d.moves, d.hours);
    const fits = playable(deal, day);
    // The easy ones take whatever fits first; the rest look for the longest run they can see.
    const moves = !fits.length
      ? [TURN]
      : level === 'easy'
        ? [rng.pick(fits)]
        : bestRun(deal, day, level === 'hard' ? 4000 : 40);
    return { type: 'moves', board: view.board, from: d.moves.length, moves };
  },
};
