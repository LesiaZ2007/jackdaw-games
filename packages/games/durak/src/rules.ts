import { GameError, type GameModule, type GameResult, type RecapEvent } from '@jackdaw/engine';
import {
  deck,
  rank,
  suit,
  sort,
  shuffle,
  beats,
  seats,
  short,
  type Code,
  type Hands,
  type Scores,
} from '@jackdaw/cards';
import { z } from 'zod';
import { meta } from './meta';

const optionsSchema = z.object({
  deck: z.enum(['36', '52']),
  throwers: z.enum(['Everyone', 'Neighbors']),
  transfer: z.boolean(),
});
type Options = z.infer<typeof optionsSchema>;
const revision = z.number().int().nonnegative();
const card = z.enum(deck());
const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('play'), revision, card }),
  z.object({ type: z.literal('cover'), revision, card, under: card }),
  z.object({ type: z.literal('transfer'), revision, card }),
  z.object({ type: z.literal('take'), revision }),
  z.object({ type: z.literal('pass'), revision }),
]);
export type Action = z.infer<typeof actionSchema>;
interface Pair {
  attack: Code;
  by: string;
  cover?: Code;
}
interface Public {
  ids: string[];
  active: string[];
  options: Options;
  trump: Code;
  attacker: string;
  defender: string;
  limit: number;
  pairs: Pair[];
  taking: boolean;
  passed: string[];
  revision: number;
  rounds: number;
  last: { defender: string; took: boolean; size: number } | null;
  event: string;
  endAt: number | null;
}
export interface State {
  board: Public;
  hands: Hands;
  stock: Code[];
  recap: RecapEvent[];
  counts: Scores[];
  pickups: Scores;
}
const next = (p: Public, id: string, step = 1) =>
  p.active[(p.active.indexOf(id) + step + p.active.length) % p.active.length]!;
const cardsOn = (p: Public) =>
  p.pairs.flatMap((pair) => (pair.cover ? [pair.attack, pair.cover] : [pair.attack]));
function defending(p: Public) {
  return !p.taking && p.pairs.some((pair) => !pair.cover);
}
function waiting({ board: p, hands }: State) {
  if (p.active.length < 2) return [];
  if (!p.pairs.length) return [p.attacker];
  if (defending(p)) return [p.defender];
  if (p.pairs.length >= p.limit) return [];
  return p.active.filter(
    (id) =>
      id !== p.defender &&
      hands[id]!.length &&
      !p.passed.includes(id) &&
      (p.options.throwers === 'Everyone' ||
        id === next(p, p.defender, -1) ||
        id === next(p, p.defender)),
  );
}
function table(s: State) {
  return {
    ...s.board,
    stock: s.stock.length,
    counts: seats(s.board.ids, (id) => s.hands[id]!.length),
    waiting: waiting(s),
    defending: defending(s.board),
  };
}
export type Table = ReturnType<typeof table>;
function view(s: State, id: string) {
  const p = s.board;
  const hand = s.hands[id] ?? [];
  const moves: Action[] = [];
  const revision = p.revision;
  if (waiting(s).includes(id)) {
    if (defending(p)) {
      moves.push({ type: 'take', revision });
      const canTransfer =
        p.options.transfer &&
        p.pairs.every((pair) => !pair.cover) &&
        p.pairs.length < 6 &&
        s.hands[next(p, id)]!.length > p.pairs.length;
      for (const card of hand) {
        if (canTransfer && card[0] === p.pairs[0]!.attack[0])
          moves.push({ type: 'transfer', revision, card });
        for (const pair of p.pairs)
          if (!pair.cover && beats(card, pair.attack, suit(p.trump)))
            moves.push({ type: 'cover', revision, card, under: pair.attack });
      }
    } else {
      if (p.pairs.length) moves.push({ type: 'pass', revision });
      const ranks = cardsOn(p).map((c) => c[0]);
      for (const card of hand)
        if (!p.pairs.length || ranks.includes(card[0]))
          moves.push({ type: 'play', revision, card });
    }
  }
  return { hand, moves };
}
export type View = ReturnType<typeof view>;
function settle(s: State, now: number) {
  const p = s.board;
  const { attacker, defender, taking } = p;
  const pile = cardsOn(p);
  if (taking) {
    s.hands[defender]!.push(...pile);
    s.pickups[defender]!++;
  }
  const order = p.active.map((_, i) => next(p, attacker, i));
  for (const id of [...order.filter((id) => id !== defender), defender]) {
    const hand = s.hands[id]!;
    while (s.stock.length && hand.length < 6) hand.push(s.stock.shift()!);
    s.hands[id] = sort(hand, suit(p.trump));
  }
  p.rounds++;
  p.last = { defender, took: taking, size: pile.length };
  p.event = '{' + defender + '} ' + (taking ? 'took ' : 'beat ') + pile.length + ' cards';
  s.recap.push({
    round: p.rounds,
    text: p.event,
    actor: defender,
    tag: taking ? 'Pickup' : 'Beaten',
    tone: taking ? 'bad' : 'good',
    key: pile.length >= 6,
  });
  s.recap = s.recap.slice(-60);
  s.counts.push(seats(p.ids, (id) => s.hands[id]!.length));
  s.counts = s.counts.slice(-80);
  const lead = p.active
    .map((_, i) => next(p, defender, i + Number(taking)))
    .find((id) => s.hands[id]!.length);
  p.active = p.active.filter((id) => s.hands[id]!.length);
  p.pairs = [];
  p.taking = false;
  p.passed = [];
  if (p.active.length < 2) {
    p.endAt = now + 3500;
    p.event = lead ? '{' + lead + '} is the durak' : 'Everyone went out';
    return;
  }
  p.attacker = lead!;
  p.defender = next(p, lead!);
  p.limit = Math.min(6, s.hands[p.defender]!.length);
}
function result(s: State): GameResult {
  const p = s.board;
  const loser = p.active[0];
  const winners = p.ids.filter((id) => id !== loser);
  const most = [...p.ids].sort((a, b) => s.pickups[b]! - s.pickups[a]!)[0]!;
  return {
    winners,
    summary: loser
      ? 'One player left with ' + s.hands[loser]!.length + ' cards'
      : 'Everyone went out together',
    reveal: { loser },
    roundName: 'Bout',
    recap: s.recap,
    standings: p.ids.map((playerId) => ({
      playerId,
      outcome: !loser ? 'draw' : playerId === loser ? 'loss' : 'win',
      role: playerId === loser ? 'Durak' : undefined,
    })),
    stats: {
      columns: ['Cards left', 'Pickups'],
      rows: [...winners, ...p.active].map((playerId) => ({
        playerId,
        values: [s.hands[playerId]!.length, s.pickups[playerId]!],
      })),
    },
    story: {
      headlines: [
        { label: 'Bouts', value: String(p.rounds) },
        { label: 'Trump', value: short(p.trump) },
      ],
      charts: [
        {
          title: 'Cards in hand',
          xLabel: 'Bout',
          series: p.ids.map((playerId) => ({
            playerId,
            points: s.counts.map((row) => row[playerId]!),
          })),
        },
      ],
      facts: [
        {
          label: 'Most pickups',
          text: '{' + most + '} picked up ' + s.pickups[most] + ' times.',
          playerIds: [most],
        },
      ],
    },
  };
}
export const durak: GameModule<State, Action, View, Table, Options> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: () => ({ deck: '36', throwers: 'Everyone', transfer: false }),
  setup({ playerIds: ids, options, rng }) {
    const stock = shuffle(rng, deck(options.deck === '36' ? 36 : 52));
    const trump = stock.at(-1)!;
    const hands = seats(ids, (): Code[] => []);
    for (let i = 0; i < 6; i++) for (const id of ids) hands[id]!.push(stock.shift()!);
    const low = sort(
      Object.values(hands)
        .flat()
        .filter((c) => suit(c) === suit(trump)),
    )[0];
    const attacker = ids.find((id) => low && hands[id]!.includes(low)) ?? ids[0]!;
    const defender = ids[(ids.indexOf(attacker) + 1) % ids.length]!;
    return {
      hands: seats(ids, (id) => sort(hands[id]!, suit(trump))),
      stock,
      recap: [],
      counts: [seats(ids, () => 6)],
      pickups: seats(ids, () => 0),
      board: {
        ids,
        active: ids,
        options,
        trump,
        attacker,
        defender,
        limit: 6,
        pairs: [],
        taking: false,
        passed: [],
        revision: 0,
        rounds: 0,
        last: null,
        event: '{' + attacker + '} opens',
        endAt: null,
      },
    };
  },
  getTableView: table,
  getPlayerView: view,
  waitingOn: waiting,
  applyAction(state, id, a, _rng, now) {
    if (
      a.revision !== state.board.revision ||
      !view(state, id).moves.some(
        (m) =>
          m.type === a.type &&
          (!('card' in m) || ('card' in a && a.card === m.card)) &&
          (m.type !== 'cover' || (a.type === 'cover' && m.under === a.under)),
      )
    )
      throw new GameError('STALE', 'The table changed. Check your move.');
    const s = structuredClone(state);
    const p = s.board;
    // Passes commute within a window. Every card invalidates earlier offers, including stale passes.
    if (a.type === 'pass') p.passed.push(id);
    else {
      p.revision++;
      p.passed = [];
      if (a.type === 'take') {
        p.taking = true;
        p.event = '{' + id + '} will pick up';
      } else {
        s.hands[id] = s.hands[id]!.filter((c) => c !== a.card);
        if (a.type === 'cover') p.pairs.find((x) => x.attack === a.under)!.cover = a.card;
        else p.pairs.push({ attack: a.card, by: id });
        if (a.type === 'transfer') {
          p.attacker = id;
          p.defender = next(p, id);
          p.limit = Math.min(6, s.hands[p.defender]!.length);
        }
        p.event =
          '{' +
          id +
          '} ' +
          (a.type === 'transfer'
            ? 'transferred with '
            : a.type === 'cover'
              ? 'covered with '
              : 'played ') +
          short(a.card);
      }
    }
    if (!waiting(s).length) {
      p.revision++;
      settle(s, now);
    }
    return s;
  },
  nextTimer: (s) => (s.board.endAt === null ? null : { id: 'finish', at: s.board.endAt }),
  onTimer: (s, id, _rng, now) =>
    id === 'finish' && s.board.endAt !== null && now >= s.board.endAt
      ? { ...s, board: { ...s.board, endAt: null } }
      : s,
  getResult: (s) => (s.board.active.length < 2 && s.board.endAt === null ? result(s) : null),
  botDelayMs: (s) => (s.board.pairs.length && !defending(s.board) ? 1200 : 1800),
  bot({ view: { hand, moves }, tableView: t, rng, level }) {
    if (!moves.length) return null;
    if (level === 'easy' || (level === 'normal' && rng.next() < 0.2)) return rng.pick(moves);
    // Reserve trumps for later. In a multi-card defense, avoid spending a card
    // which is the only remaining answer to a different attack.
    const covers = moves.filter((a) => a.type === 'cover');
    const unique = covers.filter((a) => covers.filter((b) => b.under === a.under).length === 1);
    const value = (a: Action) => {
      if (!('card' in a))
        return a.type === 'take' ? 100 : level === 'hard' && t.stock && hand.length > 2 ? 25 : 80;
      const c = a.card;
      const price = rank(c) + (suit(c) === suit(t.trump) ? 24 : 0);
      if (a.type === 'cover') {
        const reserved =
          level === 'hard' && unique.some((m) => m.card === c && m.under !== a.under);
        return price - rank(a.under) * 0.3 + (reserved ? 45 : 0);
      }
      if (a.type === 'transfer') return price - (level === 'hard' ? 18 : 5);
      const twins = hand.filter((v) => v[0] === c[0]).length - 1;
      return price - (level === 'hard' ? twins * 5 : 0) - (t.taking ? 4 : 0);
    };
    return [...moves].sort((a, b) => value(a) - value(b))[0]!;
  },
};
