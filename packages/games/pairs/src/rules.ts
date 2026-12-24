import { GameError, type GameModule, type GameResult } from '@jackdaw/engine';
import { z } from 'zod';
import { choose, Recall, type Memory } from './bot';
import { meta } from './meta';

export const names = [
  'Lion',
  'Elephant',
  'Whale',
  'Hedgehog',
  'Stag',
  'Owl',
  'Unicorn',
  'Crocodile',
  'Swan',
  'Fox',
  'Bear',
  'Tortoise',
  'Peacock',
  'Hare',
  'Mandrake',
  'Oak',
];
const sizes = { small: 6, medium: 10, large: 16 };
export const optionsSchema = z.object({
  size: z.enum(['small', 'medium', 'large']).describe('Table size'),
});
const flip = z.object({
  type: z.literal('flip'),
  at: z.number().int().min(0).max(31),
  ply: z.number().int().nonnegative(),
});
export const actionSchema = z.union([z.instanceof(Recall), flip]);
export type Flip = z.infer<typeof flip>;
export type PairsOptions = z.infer<typeof optionsSchema>;
interface Capture {
  by: string;
  face: number;
  attempt: number;
  run: number;
}
export interface PairsView {
  ids: string[];
  turn: string;
  ply: number;
  cards: ('down' | 'gone' | number)[];
  attempts: Record<string, number>;
  captures: Capture[];
  until: number | null;
  started: number | null;
  last: number;
  done: boolean;
}
export interface PairsState extends PairsView {
  deck: number[];
  memory: Memory;
}
function view({ deck: _deck, memory: _memory, ...v }: PairsState): PairsView {
  return v;
}
export const tries = (v: PairsView) => Math.floor(v.ply / 2);
export const matching = (v: PairsView) =>
  v.until !== null && v.captures.at(-1)?.attempt === tries(v);
export const time = (ms: number) => {
  const sec = Math.max(0, Math.floor(ms / 1000));
  return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
};
function result(s: PairsState): GameResult | null {
  if (!s.captures.length) return null;
  const score = (id: string) => s.captures.filter((c) => c.by === id).length;
  const order = [...s.ids].sort((a, b) => score(b) - score(a));
  const top = score(order[0]!);
  const best = order.filter((id) => score(id) === top);
  const solo = order.length === 1;
  const tied = best.length > 1;
  const elapsed = time(s.last - s.started!);
  const streak = s.captures.reduce((a, b) => (b.run > a.run ? b : a));
  const leaders = solo && !s.done ? [] : best;
  return {
    winners: tied ? [] : leaders,
    summary: solo
      ? tries(s) + ' tries in ' + elapsed
      : (tied ? 'Tied at ' : '') + top + (top === 1 ? ' pair' : ' pairs'),
    reveal: view(s),
    roundName: 'Try',
    standings: order.map((playerId) => ({
      playerId,
      outcome: !leaders.length ? 'draw' : !best.includes(playerId) ? 'loss' : tied ? 'draw' : 'win',
    })),
    stats: {
      columns: ['Pairs', 'Tries', ...(solo ? ['Time'] : [])],
      rows: order.map((playerId) => ({
        playerId,
        values: [score(playerId), s.attempts[playerId]!, ...(solo ? [elapsed] : [])],
      })),
    },
    recap: s.captures.map((c) => ({
      round: c.attempt,
      actor: c.by,
      text: '{' + c.by + '} found the ' + names[c.face]!.toLowerCase() + ' pair',
      tone: 'good',
      key: c === streak,
      tag: c.run > 1 ? c.run + ' in a row' : '+1',
    })),
    story: {
      headlines: [
        { label: 'Tries', value: String(tries(s)) },
        { label: 'Time', value: elapsed },
        { label: 'Best streak', value: String(streak.run), playerId: streak.by },
      ],
      charts: [
        {
          title: 'Pairs collected',
          xLabel: 'Pair',
          series: s.ids.map((playerId) => {
            let n = 0;
            return {
              playerId,
              points: [0, ...s.captures.map((c) => (c.by === playerId ? ++n : n))],
            };
          }),
        },
      ],
      facts: [
        {
          label: 'First find',
          text:
            '{' +
            s.captures[0]!.by +
            '} found the first pair on try ' +
            s.captures[0]!.attempt +
            '.',
          playerIds: [s.captures[0]!.by],
        },
      ],
    },
  };
}
export const pairs: GameModule<PairsState, Flip | Recall, PairsView, PairsView, PairsOptions> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: () => ({ size: 'medium' }),
  setup({ playerIds: ids, options, rng }) {
    const faces = rng.shuffle(names.map((_, i) => i)).slice(0, sizes[options.size]);
    const deck = rng.shuffle([...faces, ...faces]);
    return {
      ids,
      turn: ids[0]!,
      deck,
      memory: [],
      cards: deck.map(() => 'down'),
      attempts: Object.fromEntries(ids.map((id) => [id, 0])),
      captures: [],
      ply: 0,
      until: null,
      started: null,
      last: 0,
      done: false,
    };
  },
  getPlayerView: view,
  getTableView: view,
  applyAction(s, id, a, rng, now) {
    if (s.done || s.until !== null || s.turn !== id || s.ply !== a.ply)
      throw new GameError('STALE', 'Wait for your turn.');
    const at = a instanceof Recall ? choose(view(s), s.memory, a.level, rng) : a.at;
    if (s.cards[at] !== 'down') throw new GameError('TAKEN', 'Pick a face-down card.');
    const face = s.deck[at]!;
    const cards = s.cards.map((c, i) => (i === at ? face : c));
    const memory = [...s.memory.filter((c) => c.at !== at), { at, face }].slice(-18);
    const next = { ...s, ply: s.ply + 1, cards, memory, started: s.started ?? now, last: now };
    if (next.ply % 2) return next;
    const hit = s.cards.includes(face);
    const prev = s.captures.at(-1);
    const attempt = tries(next);
    const run = prev?.by === id && prev.attempt === attempt - 1 ? prev.run + 1 : 1;
    return {
      ...next,
      attempts: { ...s.attempts, [id]: s.attempts[id]! + 1 },
      captures: hit ? [...s.captures, { by: id, face, attempt, run }] : s.captures,
      until: now + (hit ? 1750 : 2300),
    };
  },
  nextTimer: (s) => (s.until === null ? null : { id: 'turn-' + s.ply, at: s.until }),
  onTimer(s, id, _rng, now) {
    if (s.until === null || now < s.until || id !== 'turn-' + s.ply) return s;
    const hit = matching(s);
    return {
      ...s,
      until: null,
      turn: hit ? s.turn : s.ids[(s.ids.indexOf(s.turn) + 1) % s.ids.length]!,
      memory: hit ? s.memory.filter((c) => s.cards[c.at] === 'down') : s.memory,
      cards: s.cards.map((c) => (typeof c === 'number' ? (hit ? 'gone' : 'down') : c)),
      done: s.captures.length * 2 === s.cards.length,
    };
  },
  waitingOn: (s) => (s.done || s.until !== null ? [] : [s.turn]),
  getResult: (s) => (s.done ? result(s) : null),
  partialResult: result,
  botDelayMs: 1700,
  bot: ({ view: v, playerId, level }) =>
    !v.done && v.until === null && v.turn === playerId ? new Recall(v.ply, level) : null,
};
