import { GameError, type GameModule, type GameResult, type Rng } from '@jackdaw/engine';
import { z } from 'zod';
import { meta } from './meta';
import { center, edge, neighbors, paths, scatter } from './garden';
import { block, step } from './bot';

export const optionsSchema = z.object({
  mode: z.enum(['together', 'someone is the cat']).describe('Mode'),
  difficulty: z.enum(['easy', 'normal', 'hard']).describe('Garden cat'),
});
export type TrapOptions = z.infer<typeof optionsSchema>;
export const actionSchema = z.object({
  type: z.enum(['place', 'move']),
  at: z.number().int().min(0).max(120),
  ply: z.number().int().nonnegative(),
});
export type TrapAction = z.infer<typeof actionSchema>;
interface Round {
  keeper: string | null;
  escaped: boolean;
  by: string;
  moves: number;
  winners: string[];
  cat: number;
  walls: number[];
  trail: number[];
}
export interface TrapState {
  ids: string[];
  options: TrapOptions;
  keeper: string | null;
  turn: string;
  builder: string;
  cat: number;
  walls: number[];
  trail: number[];
  ply: number;
  log: Round[];
  until: number | null;
  done: boolean;
}
export const moves = (s: TrapState) => s.walls.length - 24;
export const score = (s: TrapState, id: string) =>
  s.log.filter((r) => r.winners.includes(id)).length;
function newRound(
  ids: string[],
  options: TrapOptions,
  log: Round[],
  ply: number,
  rng: Rng,
): TrapState {
  const keeper = options.mode === 'together' ? null : ids[log.length]!;
  const builder = ids[(ids.indexOf(keeper ?? '') + 1) % ids.length]!;
  return {
    ids,
    options,
    keeper,
    builder,
    turn: builder,
    cat: center,
    walls: scatter(rng),
    trail: [center],
    ply,
    log,
    until: null,
    done: false,
  };
}
function finish(s: TrapState, escaped: boolean, now: number): TrapState {
  const { keeper, cat, walls, trail } = s;
  const winners = s.ids.filter((id) => escaped === (keeper === id));
  const log = [
    ...s.log,
    { keeper, escaped, by: s.turn, moves: moves(s), winners, cat, walls, trail },
  ];
  const done = !keeper || log.length === s.ids.length;
  return { ...s, log, done, until: done ? null : now + 5200 };
}
function move(s: TrapState, at: number, now: number): TrapState {
  const next = { ...s, cat: at, trail: [...s.trail, at] };
  if (edge(at)) return finish(next, true, now);
  let i = s.ids.indexOf(s.builder);
  do {
    i = (i + 1) % s.ids.length;
  } while (s.ids[i] === s.keeper);
  return { ...next, turn: s.ids[i]!, builder: s.ids[i]! };
}
function result(s: TrapState): GameResult | null {
  if (!s.log.length) return null;
  const order = [...s.ids].sort((a, b) => score(s, b) - score(s, a));
  const top = score(s, order[0]!);
  const leaders = order.filter((id) => score(s, id) === top);
  const together = s.options.mode === 'together';
  const tie = !together && leaders.length > 1;
  const wins = together && !top ? [] : leaders;
  const traps = s.log.filter((r) => !r.escaped);
  const quick = [...s.log].sort((a, b) => a.moves - b.moves)[0]!;
  const last = s.log.at(-1)!;
  const wallWord = (n: number) => (n === 1 ? '1 stone' : n + ' stones');
  return {
    winners: tie ? [] : wins,
    summary: together
      ? (last.escaped ? 'The cat escaped' : 'Trapped') + ' after ' + wallWord(last.moves)
      : (tie ? 'Tied at ' : '') + top + (top === 1 ? ' point' : ' points'),
    reveal: {
      ...s,
      cat: last.cat,
      walls: last.walls,
      trail: last.trail,
      keeper: last.keeper,
      done: true,
      until: null,
    },
    standings: order.map((playerId) => ({
      playerId,
      outcome: !wins.includes(playerId) ? 'loss' : tie ? 'draw' : 'win',
    })),
    stats: {
      columns: together ? ['Walls', 'Steps'] : ['Points', 'Escapes', 'Traps'],
      rows: order.map((playerId) => ({
        playerId,
        values: together
          ? [last.moves, last.trail.length - 1]
          : [
              score(s, playerId),
              s.log.filter((r) => r.keeper === playerId && r.escaped).length,
              traps.filter((r) => r.winners.includes(playerId)).length,
            ],
      })),
    },
    recap: s.log.map((r, i) => ({
      round: i + 1,
      actor: r.escaped ? (r.keeper ?? undefined) : r.by,
      text: r.escaped
        ? r.keeper
          ? '{' + r.keeper + '} escaped'
          : 'The cat escaped'
        : '{' + r.by + '} closed the last way out',
      tag: wallWord(r.moves),
      key: r === quick,
    })),
    story: {
      headlines: [
        { label: 'Traps', value: String(traps.length) },
        { label: 'Escapes', value: String(s.log.length - traps.length) },
        { label: 'Walls placed', value: String(s.log.reduce((n, r) => n + r.moves, 0)) },
      ],
      facts: [
        {
          label: 'Shortest chase',
          text:
            'The cat ' +
            (quick.escaped ? 'escaped' : 'was trapped') +
            ' after ' +
            quick.moves +
            ' stones in round ' +
            (s.log.indexOf(quick) + 1) +
            '.',
        },
      ],
      charts: together
        ? []
        : [
            {
              title: 'Points',
              xLabel: 'Round',
              series: s.ids.map((playerId) => {
                let n = 0;
                return {
                  playerId,
                  points: [0, ...s.log.map((r) => (r.winners.includes(playerId) ? ++n : n))],
                };
              }),
            },
          ],
    },
  };
}
export const trapcat: GameModule<TrapState, TrapAction, TrapState, TrapState, TrapOptions> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: () => ({ mode: 'together', difficulty: 'normal' }),
  validateOptions: (o, n) =>
    o.mode !== 'together' && n < 2 ? 'Someone is the cat needs at least 2 players.' : null,
  setup: ({ playerIds, options, rng }) => newRound(playerIds, options, [], 0, rng),
  getPlayerView: (s) => s,
  getTableView: (s) => s,
  applyAction(s, id, a, rng, now) {
    if (s.done || s.until !== null || a.ply !== s.ply || s.turn !== id)
      throw new GameError('STALE', 'Wait for your turn.');
    const { at } = a;
    if (at === s.cat || s.walls.includes(at) || !neighbors[at])
      throw new GameError('OCCUPIED', 'Choose an open tile.');
    const next = { ...s, ply: s.ply + 1 };
    if (id === s.keeper) {
      if (a.type !== 'move' || !neighbors[s.cat]!.includes(at))
        throw new GameError('TOO_FAR', 'Move one step.');
      return move(next, at, now);
    }
    if (a.type !== 'place') throw new GameError('PLACE', 'Place a stone.');
    next.walls = [...s.walls, at];
    if (paths(next.walls).distance[s.cat] === Infinity) return finish(next, false, now);
    return s.keeper
      ? { ...next, turn: s.keeper }
      : move(next, step(s.cat, next.walls, s.options.difficulty, rng), now);
  },
  nextTimer: (s) => (s.until === null ? null : { id: 'round-' + s.log.length, at: s.until }),
  onTimer: (s, id, rng, now) =>
    s.until !== null && now >= s.until && id === 'round-' + s.log.length
      ? newRound(s.ids, s.options, s.log, s.ply + 1, rng)
      : s,
  waitingOn: (s) => (s.done || s.until !== null ? [] : [s.turn]),
  getResult: (s) => (s.done ? result(s) : null),
  partialResult: result,
  botDelayMs: 1800,
  bot({ playerId, view: s, level, rng }) {
    if (s.done || s.until !== null || s.turn !== playerId) return null;
    const cat = playerId === s.keeper;
    return {
      type: cat ? 'move' : 'place',
      ply: s.ply,
      at: (cat ? step : block)(s.cat, s.walls, level, rng),
    };
  },
};
