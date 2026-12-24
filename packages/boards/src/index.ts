import {
  GameError,
  type BotLevel,
  type GameModule,
  type GameMeta,
  type GameResult,
  type Rng,
} from '@jackdaw/engine';
import { z } from 'zod';

export const actionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('move'),
    to: z.int().min(0).max(360),
    from: z.int().min(0).max(63).optional(),
    promotion: z.int().min(2).max(5).optional(),
  }),
  z.object({
    type: z.enum(['undo', 'draw', 'accept', 'decline', 'resign', 'pass', 'agree', 'resume']),
  }),
]);
export type Action = z.infer<typeof actionSchema>;
// Cells run from the top left in reading order. Side +1 is seat zero, -1 is seat one.
export interface Board {
  cells: number[];
  turn: number;
  last?: { to: number; from?: number };
}
export interface Decision {
  winner: number;
  reason: string;
}
interface Entry {
  side: number;
  text: string;
  values: number[];
  round: number;
}
export interface View<P extends Board> {
  p: P;
  ids: string[];
  ply: number;
  log: string[];
  canUndo: boolean;
  offer?: { side: number; type: 'undo' | 'draw' };
  time: number[];
  since: number;
  rounds: Decision[];
  bestOf: number;
  pauseUntil?: number;
}
export interface State<P extends Board, O> extends Omit<View<P>, 'log' | 'canUndo' | 'ply'> {
  options: O;
  inc: number;
  initial: number[];
  completed?: View<P>;
  keys: string[];
  events: Entry[];
  done?: boolean;
  undo?: { p: P; keyCount: number };
}
interface Rules<P extends Board, O> {
  meta: GameMeta;
  schema: z.ZodType<O>;
  defaults: O;
  start: (options: O, round: number, rng: Rng) => P;
  clock?: (options: O) => [number, number];
  series?: (options: O) => number;
  play: (
    p: P,
    a: Action,
    keys: string[],
  ) => { p: P; text: string; end?: Decision; key?: string; recordUndo?: boolean };
  key?: (p: P) => string;
  flag?: (p: P) => Decision;
  choose: (p: P, level: BotLevel, rng: Rng) => Action;
  moveList?: boolean;
  measure: string;
  values: (p: P) => number[];
}

export function requireMove(ok: unknown): asserts ok {
  if (!ok) throw new GameError('ILLEGAL_MOVE', 'Choose a legal move.');
}
export function coord(i: number, w: number, h = w, letters = 'abcdefghijklmnopqrstuvwxyz') {
  return letters[i % w]! + (h - Math.floor(i / w));
}
export function seat(side: number) {
  return side === 1 ? 0 : 1;
}
export const wins = (rounds: Decision[], side: number) =>
  rounds.filter((r) => r.winner === side).length;
export function duel<P extends Board, O>(
  r: Rules<P, O>,
): GameModule<State<P, O>, Action, View<P>, View<P>, O> {
  type S = State<P, O>;
  const view = (s: S): View<P> => ({
    p: s.p,
    ids: s.ids,
    ply: s.events.length,
    log: (r.moveList ? s.events : s.events.slice(-1)).map((e) => e.text),
    canUndo: !s.time.length && !!s.undo,
    offer: s.offer,
    time: s.time,
    since: s.since,
    rounds: s.rounds,
    bestOf: s.bestOf,
    pauseUntil: s.pauseUntil,
  });
  // Leave the final board on screen through the verdict. The next timer advances or settles it.
  function finish(s: S, d: Decision, now: number): S {
    const time = s.time.slice();
    if (running(s)) time[seat(s.p.turn)] = Math.max(0, deadline(s) - now);
    return {
      ...s,
      time,
      rounds: [...s.rounds, d],
      pauseUntil: now + 5200,
      offer: undefined,
      undo: undefined,
    };
  }
  // Each opening move earns its increment before either clock can run.
  const running = (s: S) => s.time.length > 0 && s.events.length >= 2;
  const deadline = (s: S) => s.since + s.time[seat(s.p.turn)]!;
  const flag = (s: S, now: number) =>
    finish(s, r.flag?.(s.p) ?? { winner: -s.p.turn, reason: 'Time ran out' }, now);
  function result(s: S): GameResult {
    const [a, b] = [wins(s.rounds, 1), wins(s.rounds, -1)];
    const events = s.events.filter((e) => e.round <= s.rounds.length);
    const winner = Math.sign(a - b),
      summary =
        s.bestOf === 1
          ? s.rounds[0]!.reason
          : a + '–' + b + ' after ' + s.rounds.length + ' boards';

    const initial = s.initial ?? r.values(s.p);
    let bestIndex = -1,
      largest = 0;
    for (const [j, e] of events.entries()) {
      const i = seat(e.side),
        prev = events[j - 1],
        before = prev?.round === e.round ? prev.values : initial;
      const gain = e.values[i]! - before[i]! + before[1 - i]! - e.values[1 - i]!;
      if (gain > largest) {
        largest = gain;
        bestIndex = j;
      }
    }
    const best = events[bestIndex];
    const charts =
      s.bestOf > 1
        ? [
            {
              title: 'Wins',
              xLabel: 'Board',
              series: s.ids.map((playerId, i) => ({
                playerId,
                points: [0, ...s.rounds.map((_, j) => wins(s.rounds.slice(0, j + 1), i ? -1 : 1))],
              })),
            },
          ]
        : [
            {
              title: r.measure,
              xLabel: 'Turn',
              series: s.ids.map((playerId, i) => ({
                playerId,
                points: [initial[i]!, ...events.map((e) => e.values[i]!)],
              })),
            },
          ];

    return {
      summary,
      winners: winner ? [s.ids[seat(winner)]!] : s.ids,
      standings: s.ids.map((playerId, i) => ({
        playerId,
        outcome: !winner ? 'draw' : i === seat(winner) ? 'win' : 'loss',
      })),
      reveal: { rounds: s.rounds, board: s.pauseUntil ? view(s) : s.completed },
      recap: s.rounds.flatMap((d, i) => [
        ...events
          .filter((e) => e.round === i + 1)
          .map((e) => ({
            actor: s.ids[seat(e.side)],
            text: '{' + s.ids[seat(e.side)] + '} · ' + e.text,
            round: i + 1,
          })),
        { text: d.reason, round: i + 1, tag: d.winner ? 'Win' : 'Draw', key: true },
      ]),
      story: {
        headlines: [
          { label: 'Turns', value: String(events.length) },
          { label: 'Boards', value: String(s.rounds.length) },
        ],
        charts,
        facts: best
          ? [
              {
                label: largest > 1 ? 'Biggest swing' : 'First gain',
                text:
                  '{' +
                  s.ids[seat(best.side)] +
                  '} · ' +
                  best.text +
                  ' on turn ' +
                  (bestIndex + 1) +
                  '.',
              },
            ]
          : [{ label: 'Finish', text: summary }],
      },
    };
  }
  return {
    meta: r.meta,
    optionsSchema: r.schema,
    defaultOptions: () => r.defaults,
    actionSchema,
    setup({ playerIds, options, now, rng }) {
      const p = r.start(options, 0, rng),
        [base, inc] = r.clock?.(options) ?? [0, 0];
      return {
        ids: playerIds.slice(0, 2),
        p,
        options,
        keys: r.key ? [r.key(p)] : [],
        initial: r.values(p),
        events: [],
        time: base ? [base, base] : [],
        since: now,
        inc,
        rounds: [],
        bestOf: r.series?.(options) ?? 1,
      };
    },
    getPlayerView: view,
    getTableView: view,
    applyAction(s, id, a, _rng, now) {
      const side = s.ids[0] === id ? 1 : s.ids[1] === id ? -1 : 0;
      requireMove(side && !s.done && !s.pauseUntil);
      if (running(s) && deadline(s) <= now) return flag(s, now);
      if (a.type === 'resign') return finish(s, { winner: -side, reason: 'Resignation' }, now);
      if (a.type === 'undo' || a.type === 'draw') {
        requireMove(!s.offer && (a.type === 'draw' || (!s.time.length && s.undo)));
        return { ...s, offer: { type: a.type, side } };
      }
      if (a.type === 'decline' || a.type === 'accept') {
        requireMove(s.offer);
        if (a.type === 'decline') return { ...s, offer: undefined };
        requireMove(side !== s.offer.side);
        if (s.offer.type === 'draw') return finish(s, { winner: 0, reason: 'Draw agreed' }, now);
        requireMove(!s.time.length && s.undo);
        return {
          ...s,
          p: s.undo.p,
          since: now,
          events: s.events.slice(0, -1),
          keys: s.keys.slice(0, s.undo.keyCount),
          undo: undefined,
          offer: undefined,
        };
      }
      requireMove(side === s.p.turn);
      const move = r.play(s.p, a, s.keys),
        time = s.time.slice();
      if (time.length) time[seat(side)]! += s.inc - (running(s) ? now - s.since : 0);
      const next: S = {
        ...s,
        p: move.p,
        time,
        since: now,
        offer: undefined,
        undo:
          time.length || move.recordUndo === false
            ? undefined
            : { p: s.p, keyCount: s.keys.length },
        events: [
          ...s.events,
          { side, text: move.text, values: r.values(move.p), round: s.rounds.length + 1 },
        ],
        keys: move.key ? [...s.keys, move.key] : s.keys,
      };
      return move.end ? finish(next, move.end, now) : next;
    },
    nextTimer: (s) =>
      s.done
        ? null
        : s.pauseUntil
          ? { id: 'round', at: s.pauseUntil }
          : running(s)
            ? { id: 'clock', at: deadline(s) }
            : null,
    onTimer(s, id, rng, now) {
      if (s.done) return s;
      if (!s.pauseUntil)
        return id === 'clock' && running(s) && now >= deadline(s) ? flag(s, now) : s;
      if (id !== 'round' || now < s.pauseUntil) return s;
      const n = s.rounds.length;
      if (n >= s.bestOf || Math.abs(wins(s.rounds, 1) - wins(s.rounds, -1)) > s.bestOf - n)
        return { ...s, done: true };
      return {
        ...s,
        completed: view(s),
        p: r.start(s.options, n, rng),
        since: now,
        pauseUntil: undefined,
      };
    },
    waitingOn: (s) => (s.pauseUntil ? [] : [s.ids[seat(s.offer ? -s.offer.side : s.p.turn)]!]),
    announce: (prev, s) =>
      prev && prev.rounds.length < s.rounds.length ? [s.rounds.at(-1)!.reason] : [],
    getResult: (s) => (s.done ? result(s) : null),
    partialResult: (s) => (s.bestOf > 1 && s.rounds.length ? result(s) : null),
    // On a clock the wait shrinks with the time left, so a bot never thinks itself out of time.
    botDelayMs: (s) => {
      if (!s.time.length) return 1800;
      const left = s.time[seat(s.p.turn)]!;
      return left > 30_000 ? Math.min(1800, Math.floor(left / 60)) : Math.floor(left / 300);
    },
    bot({ playerId, view: v, rng, level }) {
      if (v.pauseUntil) return null;
      if (v.offer && v.ids[seat(-v.offer.side)] === playerId)
        return { type: v.offer.type === 'undo' ? 'accept' : 'decline' };
      return v.ids[seat(v.p.turn)] === playerId ? r.choose(v.p, level, rng) : null;
    },
  };
}

// Keep the last completed depth. A node ceiling also bounds work on frozen worker clocks.
export function deepen<T>(
  fallback: T,
  depth: number,
  nodes: number,
  search: (depth: number, tick: () => void, previous: T) => T,
  ms = 31,
) {
  const stop = {},
    until = performance.now() + ms;
  function tick() {
    if (--nodes < 0 || (!(nodes & 15) && performance.now() >= until)) throw stop;
  }
  let best = fallback;
  try {
    for (let d = 1; d <= depth; d++) best = search(d, tick, best);
  } catch (e) {
    if (e !== stop) throw e;
  }
  return best;
}
