import { GameError, type GameModule, type Rng } from '@jackdaw/engine';
import {
  deck,
  rank,
  suit,
  sort,
  shuffle,
  follow,
  winning,
  seats,
  series,
  result,
  record,
  short,
  type Code,
  type Hands,
  type Scores,
  type Series,
  type Play,
} from '@jackdaw/cards';
import { z } from 'zod';
import { meta } from './meta';

const optionsSchema = z.object({
  target: z.enum(['50', '100']),
  moon: z.enum(['Add to others', 'Subtract']),
});
type Options = z.infer<typeof optionsSchema>;
const card = z.enum(deck());
const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('pass'), cards: z.array(card).length(3) }),
  z.object({ type: z.literal('play'), card }),
]);
export type Action = z.infer<typeof actionSchema>;
export interface State extends Series {
  options: Options;
  hands: Hands;
  passes: Hands;
  trick: Play[];
  seen: Code[];
  taken: Scores;
  broken: boolean;
  turn: string;
  /** Who took the last trick, so its cards fly to them even as the next hand is dealt. */
  taker: string;
  collect: number | null;
  event: string;
  done: boolean;
}
const directions = ['left', 'right', 'across', 'hold'] as const;
function direction(s: State) {
  return directions[s.history.length % 4]!;
}
export function pack(n: number) {
  const omit = ['2d', '2s', '3d', '3s'].slice(0, 52 % n);
  return deck().filter((c) => !omit.includes(c));
}
function deal(s: Series, options: Options, rng: Rng): State {
  const cards = shuffle(rng, pack(s.ids.length));
  const hands = seats(s.ids, (_, i) => sort(cards.filter((_, j) => j % s.ids.length === i)));
  const state: State = {
    ...s,
    hands,
    options,
    passes: {},
    trick: [],
    seen: [],
    taken: seats(s.ids, () => 0),
    broken: false,
    turn: '',
    taker: (s as Partial<State>).taker ?? '',
    collect: null,
    event: '',
    done: false,
  };
  if (direction(state) === 'hold') state.turn = opener(state);
  state.event = state.turn ? 'Hold · 2♣ leads' : 'Pass three ' + direction(state);
  return state;
}
const opener = (s: State) => s.ids.find((id) => s.hands[id]!.includes('2c'))!;
const cost = (c: Code) => (c === 'Qs' ? 13 : Number(suit(c) === 'h'));
export function playable(s: State, id: string) {
  const hand = s.hands[id] ?? [];
  if (s.done || s.collect !== null) return [];
  if (!s.turn) return s.passes[id] ? [] : hand;
  if (s.turn !== id) return [];
  if (!s.trick.length && !s.seen.length) return ['2c' as Code];
  const pool = s.trick.length ? follow(hand, s.trick[0]!.card) : hand;
  const allowed = pool.filter((c) =>
    !s.seen.length ? !cost(c) : s.trick.length || s.broken || suit(c) !== 'h',
  );
  return allowed.length ? allowed : pool;
}
export function penalties(taken: Scores, moon: Options['moon']) {
  const shooter = Object.keys(taken).find((id) => taken[id] === 26);
  return shooter
    ? seats(Object.keys(taken), (id) =>
        moon === 'Subtract' ? (id === shooter ? -26 : 0) : id === shooter ? 0 : 26,
      )
    : taken;
}
function waiting(s: State) {
  return s.done || s.collect !== null
    ? []
    : s.turn
      ? [s.turn]
      : s.ids.filter((id) => !s.passes[id]);
}
function table(s: State) {
  return {
    ids: s.ids,
    turn: s.turn,
    taker: s.taker,
    waiting: waiting(s),
    trick: s.trick,
    seen: s.seen,
    broken: s.broken,
    taken: s.taken,
    scores: s.scores,
    event: s.event,
    completed: s.history.length,
    last: s.history.at(-1),
    direction: direction(s),
    target: s.options.target,
    collecting: s.collect !== null,
    done: s.done,
  };
}
export type Table = ReturnType<typeof table>;
export interface View {
  hand: Code[];
  legal: Code[];
  sent: Code[];
}
export const hearts: GameModule<State, Action, View, Table, Options> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: () => ({ target: '100', moon: 'Add to others' }),
  setup: ({ playerIds, options, rng }) => deal(series(playerIds), options, rng),
  getTableView: table,
  getPlayerView: (s, id) => ({
    hand: s.hands[id] ?? [],
    legal: playable(s, id),
    sent: s.passes[id] ?? [],
  }),
  waitingOn: waiting,
  applyAction(state, id, a, _rng, now) {
    const legal = playable(state, id);
    const s = structuredClone(state);
    if (a.type === 'pass') {
      if (
        s.turn ||
        a.cards.length !== 3 ||
        new Set(a.cards).size !== 3 ||
        !a.cards.every((c) => legal.includes(c))
      )
        throw new GameError('PASS', 'Pick three different cards.');
      s.passes[id] = a.cards;
      if (!waiting(s).length) {
        const n = s.ids.length;
        const step = [1, n - 1, Math.floor(n / 2)][s.history.length % 4]!;
        s.hands = seats(s.ids, (p, i) =>
          sort([
            ...s.hands[p]!.filter((c) => !s.passes[p]!.includes(c)),
            ...s.passes[s.ids[(i + n - step) % n]!]!,
          ]),
        );
        s.passes = {};
        s.turn = opener(s);
        s.event = 'Cards passed · 2♣ leads';
      }
      return s;
    }
    if (!s.turn || !legal.includes(a.card))
      throw new GameError('PLAY', 'Choose a legal card on your turn.');
    s.hands[id] = s.hands[id]!.filter((c) => c !== a.card);
    s.trick.push({ by: id, card: a.card });
    s.broken ||= suit(a.card) === 'h';
    s.event = '{' + id + '} played ' + short(a.card);
    s.turn = s.ids[(s.ids.indexOf(id) + 1) % s.ids.length]!;
    if (s.trick.length === s.ids.length) {
      s.turn = s.taker = winning(s.trick).by;
      s.collect = now + 1550;
      s.event =
        '{' + s.turn + '} takes the trick · +' + s.trick.reduce((n, p) => n + cost(p.card), 0);
    }
    return s;
  },
  nextTimer: (s) => (s.collect === null ? null : { id: 'collect', at: s.collect }),
  onTimer(state, t, rng, now) {
    if (t !== 'collect' || state.collect === null || now < state.collect) return state;
    const s = structuredClone(state);
    s.collect = null;
    if (s.done) return s;
    for (const { card } of s.trick) {
      s.seen.push(card);
      s.taken[s.turn]! += cost(card);
    }
    s.trick = [];
    if (s.hands[s.turn]!.length) return s;
    const points = penalties(s.taken, s.options.moon);
    const shooter = s.ids.find((p) => s.taken[p] === 26);
    record(s, points, {
      text: shooter
        ? '{' + shooter + '} shot the moon'
        : s.ids.map((id) => '{' + id + '} +' + points[id]).join(' · '),
      tag: shooter ? 'Moon' : 'Penalties',
      key: !!shooter,
    });
    if (Math.max(...Object.values(s.scores)) >= Number(s.options.target)) {
      s.done = true;
      s.collect = now + 3500;
      return s;
    }
    return deal(s, s.options, rng);
  },
  getResult: (s) => (s.done && s.collect === null ? result(s, true) : null),
  partialResult: (s) => result(s, true),
  announce: (prev, s) =>
    prev && prev.history.length < s.history.length && s.recap.at(-1)?.key
      ? [s.recap.at(-1)!.text]
      : [],
  botDelayMs: 1600,
  bot({ view, tableView: t, rng, level }) {
    const { hand, legal } = view;
    if (!legal.length) return null;
    const easy = level === 'easy' || (level === 'normal' && rng.next() < 0.25);
    const danger = (c: Code) =>
      rank(c) + (c === 'Qs' ? 40 : suit(c) === 's' && rank(c) > 12 ? 20 : cost(c) * 4);
    if (!t.turn) {
      const list = easy ? rng.shuffle(legal) : [...legal].sort((a, b) => danger(b) - danger(a));
      return { type: 'pass', cards: list.slice(0, 3) };
    }
    if (easy) return { type: 'play', card: rng.pick(legal) };
    const unseen = pack(t.ids.length).filter(
      (c) => !t.seen.includes(c) && !hand.includes(c) && !t.trick.some((p) => p.card === c),
    );
    const high = t.trick.length ? winning(t.trick).card : null;
    const safeLast = t.trick.length === t.ids.length - 1 && !t.trick.some((p) => cost(p.card));
    function value(c: Code) {
      if (high) {
        if (suit(c) !== suit(high) || rank(c) < rank(high)) return 100 + danger(c);
        if (cost(c)) return -100 - cost(c) - rank(c) / 20;
        return safeLast || !t.seen.length ? rank(c) : -rank(c);
      }
      const missing = unseen.filter((u) => suit(u) === suit(c));
      const lower = missing.filter((u) => rank(u) < rank(c)).length;
      const risk = level === 'hard' ? (lower + 1) / (missing.length + 1) : rank(c) / 14;
      return (
        -risk * 30 -
        (c === 'Qs' ? 60 : 0) +
        (suit(c) === 's' && unseen.includes('Qs') ? (rank(c) < 12 ? 9 : -50) : 0)
      );
    }
    return { type: 'play', card: [...legal].sort((a, b) => value(b) - value(a))[0]! };
  },
};
