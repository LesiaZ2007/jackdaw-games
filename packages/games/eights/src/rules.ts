import { GameError, type GameModule, type Rng } from '@jackdaw/engine';
import {
  deck,
  suits,
  rank,
  suit,
  sort,
  shuffle,
  seats,
  series,
  result,
  record,
  short,
  leaders,
  type Suit,
  type Code,
  type Hands,
  type Series,
} from '@jackdaw/cards';
import { z } from 'zod';
import { meta } from './meta';
const optionsSchema = z.object({
  draw: z.enum(['One', 'Until playable']),
  twos: z.boolean(),
  queens: z.boolean(),
  aces: z.boolean(),
  match: z.enum(['Single hand', '100 points']),
});
type Options = z.infer<typeof optionsSchema>;
const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('draw') }),
  z.object({ type: z.literal('play'), card: z.enum(deck()), call: z.enum(suits).optional() }),
]);
export type Action = z.infer<typeof actionSchema>;
export interface State extends Series {
  options: Options;
  hands: Hands;
  stock: Code[];
  pile: Code[];
  called: Suit;
  turn: string;
  step: number;
  debt: number;
  stuck: number;
  event: string;
  by: string | null;
  restart: number | null;
  done: boolean;
}
function deal(base: Series, options: Options, rng: Rng): State {
  const stock = shuffle(rng);
  const hands = seats(base.ids, () => sort(stock.splice(0, base.ids.length === 2 ? 7 : 5)));
  const top = stock.splice(
    stock.findIndex((c) => c[0] !== '8'),
    1,
  )[0]!;
  return {
    ...base,
    options,
    hands,
    stock,
    pile: [top],
    called: suit(top),
    turn: base.ids[base.history.length % base.ids.length]!,
    step: 1,
    debt: 0,
    stuck: 0,
    event: short(top) + ' opens',
    by: null,
    restart: null,
    done: false,
  };
}
export const points = (c: Code) => (c[0] === '8' ? 50 : c[0] === 'A' ? 1 : Math.min(10, rank(c)));
function playable(s: State, id: string) {
  if (s.turn !== id || s.restart !== null || s.done) return [];
  return s.hands[id]!.filter((c) =>
    s.debt ? c[0] === '2' : c[0] === '8' || suit(c) === s.called || c[0] === s.pile.at(-1)![0],
  );
}
function table(s: State) {
  return {
    ids: s.ids,
    scores: s.scores,
    completed: s.history.length,
    last: s.history.at(-1),
    turn: s.turn,
    stock: s.stock.length,
    counts: seats(s.ids, (id) => s.hands[id]!.length),
    called: s.called,
    top: s.pile.at(-1)!,
    step: s.step,
    debt: s.debt,
    event: s.event,
    by: s.by,
    options: s.options,
    paused: s.restart !== null || s.done,
  };
}
export type Table = ReturnType<typeof table>;
function view(s: State, id: string) {
  const legal = playable(s, id);
  return {
    hand: s.hands[id] ?? [],
    legal,
    draw: s.turn === id && !legal.length && s.restart === null && !s.done,
  };
}
export type View = ReturnType<typeof view>;
function score(s: State, now: number) {
  s.debt = 0;
  const costs = seats(s.ids, (id) => s.hands[id]!.reduce((n, c) => n + points(c), 0));
  const winners = leaders(costs, true);
  const total = s.ids.reduce((sum, id) => sum + (winners.includes(id) ? 0 : costs[id]!), 0);
  const share = Math.floor(total / winners.length);
  s.event = winners.length === 1 ? '{' + winners[0] + '} won the hand' : 'Hand tied';
  record(
    s,
    seats(s.ids, (id) => (winners.includes(id) ? share : 0)),
    {
      text: s.event + ' · ' + s.ids.map((id) => '{' + id + '} held ' + costs[id]).join(', '),
      tag: '+' + share,
      key: share >= 50,
    },
  );
  s.restart = now + 3600;
}
export const eights: GameModule<State, Action, View, Table, Options> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: () => ({
    draw: 'One',
    twos: false,
    queens: false,
    aces: false,
    match: 'Single hand',
  }),
  setup: ({ playerIds, options, rng }) => deal(series(playerIds), options, rng),
  getTableView: table,
  getPlayerView: view,
  waitingOn: (s) => (s.restart === null && !s.done ? [s.turn] : []),
  applyAction(state, id, a, rng, now) {
    const v = view(state, id);
    const s = structuredClone(state);
    const hand = s.hands[id]!;
    let steps = 1;
    if (a.type === 'draw') {
      if (!v.draw) throw new GameError('DRAW', 'Play a matching card.');
      let count = 0;
      const debt = s.debt;
      do {
        if (!s.stock.length && s.pile.length > 1) {
          const top = s.pile.pop()!;
          s.stock = shuffle(rng, s.pile);
          s.pile = [top];
        }
        if (!s.stock.length) break;
        hand.push(s.stock.pop()!);
        count++;
      } while (
        debt ? count < debt : s.options.draw === 'Until playable' && !playable(s, id).length
      );
      s.hands[id] = sort(hand);
      s.debt = 0;
      s.stuck = count ? 0 : s.stuck + 1;
      s.event = '{' + id + '} ' + (count ? 'drew ' + count : 'passed');
      if (s.stuck === s.ids.length) {
        score(s, now);
        return s;
      }
      if (!debt && playable(s, id).length) return s;
    } else {
      const c = a.card;
      if (!v.legal.includes(c) || (c[0] === '8') !== (a.call !== undefined))
        throw new GameError('PLAY', 'Match the pile and call a suit only on an eight.');
      s.by = id;
      s.stuck = 0;
      s.hands[id] = hand.filter((x) => x !== c);
      s.pile.push(c);
      s.called = a.call ?? suit(c);
      s.event = '{' + id + '} played ' + short(c);
      if (!s.hands[id]!.length) {
        score(s, now);
        return s;
      }
      if (s.options.twos && c[0] === '2') s.debt += 2;
      if (s.options.queens && c[0] === 'Q') {
        steps = 2;
        s.event += ' · Skip';
      }
      if (s.options.aces && c[0] === 'A') {
        // With two at the table there is nobody else to turn to, so a reverse is another go.
        if (s.ids.length === 2) steps = 2;
        else s.step *= -1;
        s.event += s.ids.length === 2 ? ' · Again' : ' · Reverse';
      }
    }
    const n = s.ids.length;
    s.turn = s.ids[(s.ids.indexOf(id) + n + steps * s.step) % n]!;
    return s;
  },
  nextTimer: (s) => (s.restart === null ? null : { id: 'hand', at: s.restart }),
  onTimer(s, id, rng, now) {
    if (id !== 'hand' || s.restart === null || now < s.restart) return s;
    return s.options.match === 'Single hand' || Math.max(...Object.values(s.scores)) >= 100
      ? { ...s, restart: null, done: true }
      : deal(s, s.options, rng);
  },
  getResult: (s) => (s.done ? result(s) : null),
  partialResult: (s) => result(s),
  botDelayMs: 1900,
  bot({ view: v, tableView: t, rng, level }) {
    if (v.draw) return { type: 'draw' };
    if (!v.legal.length) return null;
    const easy = level === 'easy' || (level === 'normal' && rng.next() < 0.25);
    const count = (s: Suit) => v.hand.filter((c) => suit(c) === s && c[0] !== '8').length;
    const n = t.ids.length;
    const next = t.ids[(t.ids.indexOf(t.turn) + n + t.step) % n]!;
    const threat = t.counts[next]! <= 2;
    const value = (c: Code) => {
      const disrupt =
        (t.options.twos && c[0] === '2') ||
        (t.options.queens && c[0] === 'Q') ||
        (t.options.aces && c[0] === 'A');
      return (
        (c[0] === '8' ? -18 : points(c)) + count(suit(c)) * 3 + (disrupt ? (threat ? 60 : 8) : 0)
      );
    };
    const card = easy ? rng.pick(v.legal) : [...v.legal].sort((a, b) => value(b) - value(a))[0]!;
    const call = easy ? rng.pick(suits) : [...suits].sort((a, b) => count(b) - count(a))[0]!;
    return card[0] === '8' ? { type: 'play', card, call } : { type: 'play', card };
  },
};
