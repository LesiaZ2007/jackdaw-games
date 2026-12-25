import { GameError, type GameModule, type GameResult, type Rng } from '@jackdaw/engine';
import {
  deck,
  follow,
  marks,
  record,
  result,
  seats,
  series,
  short,
  shuffle,
  sort,
  suit,
  winning,
  type Code,
  type Hands,
  type Play,
  type Series,
} from '@jackdaw/cards';
import { z } from 'zod';
import {
  allCalls,
  choose,
  closed,
  declarer,
  isBid,
  legalCalls,
  standing,
  type Call,
  type Made,
} from './bidding';
import { meta } from './meta';
import { think } from './play';
import { dealScore, extras, penalty, trickScore, type Contract, type Strain } from './score';
export type { Call, Made } from './bidding';
export { isBid, legalCalls, levelOf, strainOf, meaning, bids } from './bidding';
export type { Contract, Strain } from './score';

const optionsSchema = z.object({
  match: z.enum(['Four deals', 'Eight deals', 'Rubber']),
  hints: z.boolean(),
});
export type Options = z.infer<typeof optionsSchema>;
const actionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('call'),
    call: z.enum(allCalls as [Call, ...Call[]]),
    bot: z.boolean().optional(),
  }),
  z.object({ type: z.literal('play'), card: z.enum(deck()) }),
]);
export type Action = z.infer<typeof actionSchema>;

/** One finished deal. */
export interface Deal {
  contract: (Contract & { by: string }) | null;
  /** Tricks declarer's side took. */
  tricks: number;
  /** Points to the first pair, or to the second when negative. */
  points: number;
}
export interface Rubber {
  below: [number, number];
  games: [number, number];
}
export interface State extends Series {
  options: Options;
  dealer: number;
  hands: Hands;
  /** Private until the deal is over: the hands as dealt. */
  dealt: Hands;
  calls: Made[];
  bots: string[];
  contract: (Contract & { by: string }) | null;
  /** Who plays declarer's two hands. Usually declarer; a person whose bot partner won the bidding. */
  player: string;
  turn: string;
  trick: Play[];
  tricks: Play[][];
  won: [number, number];
  taker: string;
  rubber: Rubber;
  deals: Deal[];
  until: number | null;
  /** The deal is over and its hands are laid out. */
  scored: boolean;
  passedOut: number;
  event: string;
  done: boolean;
}
export const seatOf = (s: { ids: string[] }, id: string) => s.ids.indexOf(id);
const side = (s: { ids: string[] }, id: string) => (seatOf(s, id) % 2) as 0 | 1;
const partner = (s: { ids: string[] }, id: string) => s.ids[(seatOf(s, id) + 2) % 4]!;
export const dummyOf = (s: { ids: string[]; contract: State['contract'] }) =>
  s.contract ? partner(s, s.contract.by) : '';
export const strainMark = (s: Strain) => (s === 'n' ? 'NT' : marks[s]);
export const contractText = (c: Contract) =>
  c.level + strainMark(c.strain) + (c.times === 2 ? ' doubled' : c.times === 4 ? ' redoubled' : '');

/** Who is vulnerable: by the deal in a set match, by games won in a rubber. */
export function vulnerable(
  s: Pick<State, 'options' | 'history' | 'dealer' | 'rubber' | 'scored'>,
): [boolean, boolean] {
  if (s.options.match === 'Rubber') return [s.rubber.games[0] > 0, s.rubber.games[1] > 0];
  // A finished deal is still on the table, scored as it was played.
  const n = (s.history.length - Number(s.scored)) % 4;
  if (n === 0) return [false, false];
  if (n === 3) return [true, true];
  return [s.dealer % 2 === 0, s.dealer % 2 === 1];
}
const length = (o: Options) => (o.match === 'Four deals' ? 4 : o.match === 'Eight deals' ? 8 : 0);

function deal(s: State, rng: Rng): State {
  const cards = shuffle(rng);
  const hands = seats(s.ids, (_, i) => sort(cards.slice(i * 13, i * 13 + 13)));
  return {
    ...s,
    hands,
    dealt: hands,
    calls: [],
    contract: null,
    player: '',
    turn: s.ids[s.dealer]!,
    trick: [],
    tricks: [],
    won: [0, 0],
    until: null,
    scored: false,
  };
}

/** The hands one player moves: their own, and dummy's when they're playing the contract. */
export function moves(s: State, id: string): Code[] {
  if (s.done || s.scored || s.until !== null || !s.contract) return [];
  const mover = side(s, s.turn) === side(s, s.contract.by) ? s.player : s.turn;
  if (mover !== id) return [];
  const hand = s.hands[s.turn]!;
  return s.trick.length ? follow(hand, s.trick[0]!.card) : hand;
}
function waiting(s: State) {
  if (s.done || s.until !== null) return [];
  if (!s.contract) return [s.turn];
  return [side(s, s.turn) === side(s, s.contract.by) ? s.player : s.turn];
}
/** Dummy goes down once the first card is led. */
const down = (s: State) => !!s.contract && (s.trick.length > 0 || s.tricks.length > 0);

function table(s: State) {
  const dummy = dummyOf(s);
  return {
    ids: s.ids,
    options: s.options,
    dealer: s.dealer,
    calls: s.calls,
    contract: s.contract,
    player: s.player,
    turn: s.scored ? '' : s.turn,
    trick: s.trick,
    tricks: s.tricks,
    won: s.won,
    taker: s.taker,
    dummy: down(s) ? { id: dummy, hand: s.hands[dummy]! } : null,
    counts: s.ids.map((id) => s.hands[id]!.length),
    vulnerable: vulnerable(s),
    waiting: waiting(s),
    scores: s.scores,
    rubber: s.options.match === 'Rubber' ? s.rubber : null,
    deals: s.deals,
    /** Every hand as it was dealt, once the deal is over. */
    laid: s.scored ? s.dealt : null,
    collecting: s.until !== null,
    passedOut: s.passedOut,
    event: s.event,
    done: s.done,
    length: length(s.options),
  };
}
export type Table = ReturnType<typeof table>;
export interface View {
  hand: Code[];
  legal: Code[];
  calls: Call[];
  /** Declarer's hand, for a person playing it from dummy's seat. Nobody else ever gets it. */
  partner: Code[] | null;
}

function finishDeal(s: State, now: number) {
  const c = s.contract!;
  const us = side(s, c.by);
  const tricks = s.won[us];
  const vul = vulnerable(s)[us];
  let points = dealScore(c, tricks, vul);
  let over = false;
  const short = 6 + c.level - tricks;
  if (s.options.match === 'Rubber') {
    if (short > 0) points = -penalty(short, c.times, vul);
    else {
      const bid = trickScore(c);
      points = bid + extras(c, tricks, vul);
      s.rubber.below[us] += bid;
      if (s.rubber.below[us] >= 100) {
        s.rubber.games[us]++;
        s.rubber.below = [0, 0];
        if (s.rubber.games[us] === 2) {
          points += s.rubber.games[1 - us]! ? 500 : 700;
          over = true;
        }
      }
    }
  }
  const first = us ? -points : points;
  s.deals.push({ contract: c, tricks, points: first });
  const text =
    `${contractText(c)} by {${c.by}} ` +
    (short > 0 ? `went ${short} down` : short === 0 ? 'made' : `made with ${-short} over`);
  record(
    s,
    // Each deal is one pair's plus: the other's points stay where they are.
    seats(s.ids, (_, i) => Math.max(0, i % 2 ? -first : first)),
    {
      text,
      tag: short > 0 ? 'Down' : c.level > 5 ? 'Slam' : 'Made',
      key: c.level > 5 || c.times > 1,
    },
  );
  s.event = text;
  s.scored = true;
  s.done = over || s.history.length === length(s.options);
  s.until = now + 11000;
}

function outcome(s: State): GameResult | null {
  const base = result(s);
  if (!base) return null;
  const [a, b] = [s.scores[s.ids[0]!]!, s.scores[s.ids[1]!]!];
  const pair = (i: number) => `{${s.ids[i]}} and {${s.ids[i + 2]}}`;
  const made = s.deals.filter((d) => d.contract && d.tricks >= 6 + d.contract.level);
  const best = [...s.deals].sort((x, y) => Math.abs(y.points) - Math.abs(x.points))[0]!;
  return {
    ...base,
    summary:
      a === b
        ? `Tied at ${a}`
        : `${pair(a > b ? 0 : 1)} won ${Math.max(a, b)} to ${Math.min(a, b)}`,
    roundName: 'Deal',
    reveal: { ids: s.ids, scores: s.scores, deals: s.deals },
    standings: s.ids.map((playerId, i) => ({
      playerId,
      team: i % 2 ? 'East and West' : 'North and South',
      outcome: a === b ? 'draw' : a > b === (i % 2 === 0) ? 'win' : 'loss',
    })),
    stats: {
      columns: ['Points', 'Contracts played', 'Made'],
      rows: s.ids.map((playerId) => ({
        playerId,
        values: [
          s.scores[playerId]!,
          s.deals.filter((d) => d.contract?.by === playerId).length,
          made.filter((d) => d.contract!.by === playerId).length,
        ],
      })),
    },
    story: {
      headlines: [
        { label: 'Deals', value: String(s.deals.length) },
        { label: 'Contracts made', value: `${made.length} of ${s.deals.length}` },
        { label: 'Winning margin', value: String(Math.abs(a - b)) },
      ],
      charts: base.story?.charts ?? [],
      facts: [
        {
          label: 'Biggest deal',
          text: `${contractText(best.contract!)} by {${best.contract!.by}} was worth ${Math.abs(best.points)}.`,
          playerIds: [best.contract!.by],
        },
      ],
    },
  };
}

export const bridge: GameModule<State, Action, View, Table, Options> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: () => ({ match: 'Four deals', hints: true }),
  setup: ({ playerIds, options, rng }) =>
    deal(
      {
        ...series(playerIds),
        options,
        dealer: 0,
        bots: [],
        taker: '',
        rubber: { below: [0, 0], games: [0, 0] },
        deals: [],
        passedOut: 0,
        event: `{${playerIds[0]}} dealt`,
        done: false,
      } as unknown as State,
      rng,
    ),
  getTableView: table,
  getPlayerView(s, id) {
    const calls =
      !s.contract && s.turn === id && s.until === null ? legalCalls(s.calls, seatOf(s, id)) : [];
    return {
      hand: s.hands[id] ?? [],
      legal: moves(s, id),
      calls,
      partner:
        s.contract && !s.scored && s.player === id && id !== s.contract.by && down(s)
          ? s.hands[s.contract.by]!
          : null,
    };
  },
  waitingOn: waiting,
  applyAction(state, id, a, _rng, now) {
    const s = structuredClone(state);
    if (a.type === 'call') {
      if (
        s.contract ||
        s.turn !== id ||
        s.until !== null ||
        !legalCalls(s.calls, seatOf(s, id)).includes(a.call)
      )
        throw new GameError('CALL', 'Choose a call that’s higher than the last bid.');
      s.bots = s.bots.filter((b) => b !== id);
      if (a.bot) s.bots.push(id);
      s.calls.push({ seat: seatOf(s, id), call: a.call });
      s.turn = s.ids[(seatOf(s, id) + 1) % 4]!;
      s.event =
        `{${id}} ` +
        (a.call === 'pass'
          ? 'passed'
          : a.call === 'x'
            ? 'doubled'
            : a.call === 'xx'
              ? 'redoubled'
              : `bid ${callText(a.call)}`);
      if (!closed(s.calls)) return s;
      const top = standing(s.calls);
      if (!top) {
        s.passedOut++;
        s.event = 'Everyone passed. New cards';
        s.until = now + 2600;
        return s;
      }
      const by = s.ids[declarer(s.calls)]!;
      s.contract = {
        level: Number(top.call[0]),
        strain: top.call[1] as Strain,
        times: top.times,
        by,
      };
      // A person whose bot partner won the bidding plays the hand, rather than only watching it.
      const other = partner(s, by);
      s.player = s.bots.includes(by) && !s.bots.includes(other) ? other : by;
      s.turn = s.ids[(seatOf(s, by) + 1) % 4]!;
      s.event = `${contractText(s.contract)} by {${by}}. {${s.turn}} leads`;
      return s;
    }
    if (!moves(s, id).includes(a.card))
      throw new GameError('PLAY', 'Choose a legal card on your turn.');
    const by = s.turn;
    s.hands[by] = s.hands[by]!.filter((c) => c !== a.card);
    s.trick.push({ by, card: a.card });
    s.event = `{${by}} played ${short(a.card)}`;
    s.turn = s.ids[(seatOf(s, by) + 1) % 4]!;
    if (s.trick.length === 4) {
      const trump = s.contract!.strain;
      s.turn = s.taker = winning(s.trick, trump === 'n' ? undefined : trump).by;
      s.won[side(s, s.taker)]++;
      s.event = `{${s.taker}} takes the trick`;
      s.until = now + 1550;
    }
    return s;
  },
  nextTimer: (s) => (s.until === null ? null : { id: 'next', at: s.until }),
  onTimer(state, t, rng, now) {
    if (t !== 'next' || state.until === null || now < state.until) return state;
    const s = structuredClone(state);
    s.until = null;
    if (s.done) return s;
    if (s.scored) {
      s.dealer = (s.dealer + 1) % 4;
      s.event = `{${s.ids[s.dealer]}} dealt`;
      return deal(s, rng);
    }
    if (!s.contract) return deal(s, rng);
    s.tricks.push(s.trick);
    s.trick = [];
    if (!s.hands[s.turn]!.length) finishDeal(s, now);
    return s;
  },
  getResult: (s) => (s.done && s.until === null ? outcome(s) : null),
  partialResult: outcome,
  announce: (prev, s) =>
    prev && prev.history.length < s.history.length ? [s.recap.at(-1)!.text] : [],
  botDelayMs: 1500,
  bot({ view, tableView: t, playerId, rng, level }) {
    const seat = seatOf(t, playerId);
    if (view.calls.length) {
      let call = choose(view.hand, t.calls, seat);
      // An easy bot misjudges its hand now and then.
      if (level === 'easy' && isBid(call) && t.calls.length > 3 && rng.next() < 0.3) call = 'pass';
      return { type: 'call', call: view.calls.includes(call) ? call : 'pass', bot: true };
    }
    if (!view.legal.length || !t.contract) return null;
    if (level === 'easy' && rng.next() < 0.35) return { type: 'play', card: rng.pick(view.legal) };
    const hands = t.ids.map((id) =>
      id === playerId
        ? view.hand
        : id === t.dummy?.id
          ? t.dummy.hand
          : id === t.contract!.by
            ? view.partner
            : null,
    );
    const card = think(
      {
        seat: seatOf(t, t.turn),
        legal: view.legal,
        hands,
        counts: t.counts,
        tricks: t.tricks,
        trick: t.trick,
        seatOf: (id) => seatOf(t, id),
        strain: t.contract.strain,
      },
      rng,
      level === 'hard' ? 160 : level === 'easy' ? 6 : 50,
    );
    return { type: 'play', card };
  },
};
export const callText = (c: Call) =>
  c === 'pass'
    ? 'Pass'
    : c === 'x'
      ? 'Double'
      : c === 'xx'
        ? 'Redouble'
        : c[0] + strainMark(c[1] as Strain);
export const isTrump = (c: Code, strain: Strain) => suit(c) === strain;
