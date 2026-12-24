import { deck, type Code } from '@jackdaw/cards';
import {
  casinoTable,
  GameError,
  raceStory,
  type GameModule,
  type GameResult,
  type RecapEvent,
  type Rng,
  type StoryFact,
} from '@jackdaw/engine';
import { z } from 'zod';
import { book, count, isNatural, pointsOf } from './hand';
import { meta } from './meta';

/**
 * Blackjack for play counters. Everyone bets, then plays against the dealer at the same time.
 * Cards come off an endless shoe and each is drawn only when it's dealt, the dealer's second card
 * included, so there is nothing hidden to give away.
 */
export const START = 100;
export const LOAN = 40;
export const LEAST = 5;

export const optionsSchema = z.object({
  rounds: z.enum(['5', '10', '15']).describe('Hands'),
});
export type BlackjackOptions = z.infer<typeof optionsSchema>;

const round = z.number().int().min(0).max(15);
export const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('bet'), round, amount: z.number().int().min(LEAST).max(1_000_000) }),
  z.object({
    type: z.enum(['hit', 'stand', 'double', 'split']),
    round,
    hand: z.number().int().min(0).max(1),
    /** Cards in that hand now, so a resend can't take two. */
    cards: z.number().int().min(1).max(22),
  }),
]);
export type BlackjackAction = z.infer<typeof actionSchema>;

export type Outcome = 'blackjack' | 'win' | 'push' | 'lose' | 'bust';
export interface Hand {
  cards: Code[];
  bet: number;
  done: boolean;
  doubled?: boolean;
  outcome?: Outcome;
  /** Counters won or lost on this hand. */
  net?: number;
}
export interface Entry {
  id: string;
  round: number;
  net: number;
  bet: number;
  outcomes: Outcome[];
  /** Best total standing, or the total that went over. */
  total: number;
  dealer: number;
  /** Counters less loans, after the hand. */
  worth: number;
  /** The house lent them counters after it. */
  lent?: true;
}
export interface BlackjackState {
  ids: string[];
  options: BlackjackOptions;
  round: number;
  /** While betting, the last hand stays on the table. */
  phase: 'bet' | 'play' | 'over';
  chips: Record<string, number>;
  owed: Record<string, number>;
  bets: Record<string, number>;
  hands: Record<string, Hand[]>;
  dealer: Code[];
  log: Entry[];
  /** Casino mode: the chips each player sat down with. Nothing is lent. */
  brought?: Record<string, number>;
}
export type BlackjackView = BlackjackState;

export const worth = (s: BlackjackState, id: string): number => s.chips[id]! - s.owed[id]!;
/** Still to place a bet. In the casino, someone who can't cover the least bet sits the hand out. */
export const owesBet = (s: BlackjackState, id: string): boolean =>
  s.phase === 'bet' && s.bets[id] === undefined && (!s.brought || s.chips[id]! >= LEAST);
export const active = (s: BlackjackState, id: string): number =>
  (s.hands[id] ?? []).findIndex((h) => !h.done);
export const canDouble = (s: BlackjackState, id: string, h: Hand): boolean =>
  h.cards.length === 2 && s.chips[id]! >= h.bet;
export const canSplit = (s: BlackjackState, id: string, h: Hand): boolean =>
  s.hands[id]!.length === 1 &&
  h.cards.length === 2 &&
  pointsOf(h.cards[0]!) === pointsOf(h.cards[1]!) &&
  s.chips[id]! >= h.bet;

const PACK = deck();
const draw = (rng: Rng): Code => PACK[rng.int(PACK.length)]!;

/** The dealer plays, and every hand is paid. */
function settle(s: BlackjackState, rng: Rng): BlackjackState {
  const all = s.ids.flatMap((id) => s.hands[id]!);
  const natural = (id: string, h: Hand) => s.hands[id]!.length === 1 && isNatural(h.cards);
  const dealer = [...s.dealer];
  const live = all.filter((h) => count(h.cards).total <= 21);
  const wait = s.ids.some((id) =>
    s.hands[id]!.some((h) => count(h.cards).total <= 21 && !natural(id, h)),
  );
  if (live.length) dealer.push(draw(rng));
  if (wait) while (count(dealer).total < 17) dealer.push(draw(rng));
  const house = count(dealer).total;
  const theirs = isNatural(dealer);

  const chips = { ...s.chips };
  const owed = { ...s.owed };
  const hands: Record<string, Hand[]> = {};
  const log = [...s.log];
  for (const id of s.ids) {
    if (!s.hands[id]!.length) {
      hands[id] = [];
      continue;
    }
    const first = s.hands[id]![0]!;
    const base = first.doubled ? first.bet / 2 : first.bet;
    hands[id] = s.hands[id]!.map((h, i) => {
      const { total } = count(h.cards);
      let outcome: Outcome;
      let net: number;
      if (natural(id, h))
        [outcome, net] = theirs ? ['push', 0] : ['blackjack', Math.floor(h.bet * 1.5)];
      // A dealer's blackjack takes only the first bet, not what was added by a double or a split,
      // even from a hand that went over.
      else if (theirs) [outcome, net] = [total > 21 ? 'bust' : 'lose', i ? 0 : -base];
      else if (total > 21) [outcome, net] = ['bust', -h.bet];
      else if (house > 21 || total > house) [outcome, net] = ['win', h.bet];
      else if (total === house) [outcome, net] = ['push', 0];
      else [outcome, net] = ['lose', -h.bet];
      chips[id]! += h.bet + net;
      return { ...h, done: true, outcome, net };
    });
    if (!s.brought && chips[id]! < LEAST && s.round + 1 < Number(s.options.rounds)) {
      chips[id]! += LOAN;
      owed[id]! += LOAN;
    }
    const totals = hands[id].map((h) => count(h.cards).total);
    const standing = totals.filter((t) => t <= 21);
    log.push({
      id,
      round: s.round,
      bet: hands[id].reduce((n, h) => n + h.bet, 0),
      net: hands[id].reduce((n, h) => n + h.net!, 0),
      outcomes: hands[id].map((h) => h.outcome!),
      total: standing.length ? Math.max(...standing) : Math.min(...totals),
      dealer: house,
      worth: chips[id]! - owed[id]!,
      ...(owed[id]! > s.owed[id]! ? { lent: true as const } : {}),
    });
  }
  const next = s.round + 1;
  return {
    ...s,
    chips,
    owed,
    hands,
    dealer,
    log,
    bets: {},
    round: next,
    phase:
      next >= Number(s.options.rounds) || s.ids.every((id) => chips[id]! < LEAST) ? 'over' : 'bet',
  };
}

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

function result(s: BlackjackState): GameResult | null {
  if (!s.log.length) return null;
  // A hand still being played when the host stops is handed back.
  const at = (id: string) =>
    s.log.filter((e) => e.id === id).at(-1)?.worth ?? s.brought?.[id] ?? START;
  const order = [...s.ids].sort((a, b) => at(b) - at(a));
  const top = at(order[0]!);
  const solo = s.ids.length === 1;
  const won = (id: string) => s.log.reduce((n, e) => n + (e.id === id ? e.net : 0), 0);
  const table = s.brought ? casinoTable(s.ids, won) : null;
  const winners = table
    ? table.winners
    : solo
      ? top > START
        ? s.ids
        : []
      : s.ids.filter((id) => at(id) === top);
  const race = raceStory({
    series: s.ids.map((playerId) => ({
      playerId,
      points: [
        s.brought?.[playerId] ?? START,
        ...s.log.filter((e) => e.id === playerId).map((e) => e.worth),
      ],
    })),
    winners,
    step: 'hand',
    title: 'Counters',
    unit: ' counters',
  });
  const facts: StoryFact[] = [];
  const big = s.log.reduce((a, b) => (b.net > a.net ? b : a));
  const sore = s.log.reduce((a, b) => (b.net < a.net ? b : a));
  if (big.net > 0)
    facts.push({
      label: 'Best hand',
      text: `{${big.id}} won ${big.net} on hand ${big.round + 1}.`,
      playerIds: [big.id],
      tone: 'good',
    });
  if (sore.net < 0)
    facts.push({
      label: 'Costliest hand',
      text: `{${sore.id}} lost ${-sore.net} on hand ${sore.round + 1}.`,
      playerIds: [sore.id],
      tone: 'bad',
    });
  const tally = (o: Outcome, id?: string) =>
    s.log
      .filter((e) => !id || e.id === id)
      .reduce((n, e) => n + e.outcomes.filter((x) => x === o).length, 0);
  const lucky = s.ids.filter((id) => tally('blackjack', id) > 0);
  if (lucky.length)
    facts.push({
      label: 'Blackjacks',
      text: lucky.map((id) => `{${id}} ${tally('blackjack', id)}`).join(', '),
      playerIds: lucky,
      tone: 'good',
    });
  const houseBusts = new Set(s.log.filter((e) => e.dealer > 21).map((e) => e.round)).size;
  if (houseBusts)
    facts.push({
      label: 'The dealer',
      text: `went over 21 in ${houseBusts} of ${new Set(s.log.map((e) => e.round)).size} hands.`,
    });
  const said: Record<Outcome, string> = {
    blackjack: 'was dealt a blackjack',
    win: 'beat the dealer',
    push: 'tied the dealer',
    lose: 'lost to the dealer',
    bust: 'went over 21',
  };
  return {
    winners,
    summary: table
      ? table.summary
      : solo
        ? `${top} counters, ${top > START ? `up ${top - START}` : top < START ? `down ${START - top}` : 'even'}`
        : `${top} counters${winners.length > 1 ? ', a tie' : ` to ${at(order[1]!)}`}`,
    reveal: s,
    roundName: 'Hand',
    recap: s.log.map((e): RecapEvent => ({
      round: e.round + 1,
      actor: e.id,
      text:
        e.outcomes.length > 1
          ? `{${e.id}} split and ${e.net > 0 ? 'came out ahead' : e.net < 0 ? 'came out behind' : 'broke even'}`
          : `{${e.id}} ${said[e.outcomes[0]!]}`,
      tag: signed(e.net),
      ...(e.net > 0 ? { tone: 'good' as const } : e.net < 0 ? { tone: 'bad' as const } : {}),
      ...(e.outcomes[0] === 'blackjack' ? { key: true } : {}),
    })),
    standings:
      table?.standings ??
      s.ids.map((playerId) => ({
        playerId,
        outcome:
          solo && top === START
            ? 'draw'
            : !solo && winners.length === s.ids.length
              ? 'draw'
              : winners.includes(playerId)
                ? 'win'
                : 'loss',
      })),
    stats: {
      columns: ['Counters', 'Won', 'Tied', 'Over 21'],
      rows: order.map((id) => ({
        playerId: id,
        values: [
          at(id),
          tally('win', id) + tally('blackjack', id),
          tally('push', id),
          tally('bust', id),
        ],
      })),
    },
    story: {
      headlines: race.headlines.slice(0, 4),
      charts: [race.chart],
      facts: [...facts, ...race.facts].slice(0, 6),
    },
    highlights:
      big.net > 0
        ? [
            {
              award: 'High roller',
              playerIds: [big.id],
              text: `won ${big.net} counters on one hand`,
              value: big.net,
            },
          ]
        : [],
  };
}

export const blackjack: GameModule<
  BlackjackState,
  BlackjackAction,
  BlackjackView,
  BlackjackView,
  BlackjackOptions
> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: () => ({ rounds: '10' }),

  setup: ({ playerIds, options, purse }) => ({
    ids: playerIds,
    options,
    round: 0,
    phase: 'bet',
    chips: Object.fromEntries(playerIds.map((id) => [id, purse ? (purse[id] ?? 0) : START])),
    owed: Object.fromEntries(playerIds.map((id) => [id, 0])),
    bets: {},
    hands: {},
    dealer: [],
    log: [],
    ...(purse ? { brought: Object.fromEntries(playerIds.map((id) => [id, purse[id] ?? 0])) } : {}),
  }),

  casino: {
    least: () => LEAST,
    purse: (s) =>
      Object.fromEntries(
        s.ids.map((id) => [
          id,
          s.chips[id]! +
            (s.phase === 'play' ? s.hands[id]!.reduce((n, h) => n + h.bet, 0) : (s.bets[id] ?? 0)),
        ]),
      ),
    give: (s, amount) => ({
      ...s,
      chips: Object.fromEntries(s.ids.map((id) => [id, s.chips[id]! + amount])),
    }),
  },

  getPlayerView: (s) => s,
  getTableView: (s) => s,

  applyAction(s, id, a, rng) {
    if (s.phase === 'over') throw new GameError('GAME_OVER', 'This game is over.');
    if (!s.ids.includes(id)) throw new GameError('NOT_PLAYING', "You aren't in this game.");
    if (a.round !== s.round) throw new GameError('STALE', 'That hand is over.');
    if (a.type === 'bet') {
      if (s.phase !== 'bet' || s.bets[id] !== undefined)
        throw new GameError('BET_PLACED', 'Your bet is down.');
      if (a.amount > s.chips[id]!) throw new GameError('TOO_MUCH', "You don't have that many.");
      const bets = { ...s.bets, [id]: a.amount };
      const chips = { ...s.chips, [id]: s.chips[id]! - a.amount };
      const placed = { ...s, bets, chips };
      if (s.ids.some((x) => owesBet(placed, x))) return placed;
      const hands = Object.fromEntries(
        s.ids.map((x) => {
          if (bets[x] === undefined) return [x, []];
          const cards = [draw(rng), draw(rng)];
          return [x, [{ cards, bet: bets[x]!, done: isNatural(cards) }]];
        }),
      );
      const dealt: BlackjackState = {
        ...s,
        bets,
        chips,
        hands,
        dealer: [draw(rng)],
        phase: 'play',
      };
      return s.ids.every((x) => active(dealt, x) < 0) ? settle(dealt, rng) : dealt;
    }

    const i = active(s, id);
    if (s.phase !== 'play' || i < 0) throw new GameError('NOT_YOUR_TURN', "You're done this hand.");
    const h = s.hands[id]![i]!;
    if (a.hand !== i || a.cards !== h.cards.length)
      throw new GameError('STALE', 'That card is down.');
    let mine = [...s.hands[id]!];
    let chips = s.chips;
    if (a.type === 'split') {
      if (!canSplit(s, id, h)) throw new GameError('NO_SPLIT', "You can't split that.");
      // Split aces get one card each.
      const aces = pointsOf(h.cards[0]!) === 1;
      chips = { ...chips, [id]: chips[id]! - h.bet };
      mine = h.cards.map((c) => {
        const cards = [c, draw(rng)];
        return { cards, bet: h.bet, done: aces || count(cards).total === 21 };
      });
    } else if (a.type === 'stand') mine[i] = { ...h, done: true };
    else {
      if (a.type === 'double') {
        if (!canDouble(s, id, h)) throw new GameError('NO_DOUBLE', "You can't double that.");
        chips = { ...chips, [id]: chips[id]! - h.bet };
      }
      const cards = [...h.cards, draw(rng)];
      mine[i] = {
        cards,
        bet: a.type === 'double' ? h.bet * 2 : h.bet,
        done: a.type === 'double' || count(cards).total >= 21,
        ...(a.type === 'double' ? { doubled: true } : {}),
      };
    }
    const next = { ...s, chips, hands: { ...s.hands, [id]: mine } };
    return s.ids.every((x) => active(next, x) < 0) ? settle(next, rng) : next;
  },

  waitingOn: (s) =>
    s.phase === 'bet'
      ? s.ids.filter((id) => owesBet(s, id))
      : s.phase === 'play'
        ? s.ids.filter((id) => active(s, id) >= 0)
        : [],
  announce(prev, next) {
    if (!prev || next.log.length === prev.log.length) return [];
    return next.log
      .slice(prev.log.length)
      .filter((e) => e.outcomes[0] === 'blackjack')
      .map((e) => `{${e.id}} was dealt a blackjack!`);
  },
  getResult: (s) => (s.phase === 'over' ? result(s) : null),
  partialResult: result,

  botDelayMs: 1600,
  bot({ view: s, playerId: id, level, rng }) {
    if (s.phase === 'bet') {
      if (!owesBet(s, id)) return null;
      const have = s.chips[id]!;
      const last = s.round + 1 === Number(s.options.rounds);
      const lead = Math.max(...s.ids.filter((x) => x !== id).map((x) => worth(s, x)), 0);
      let amount = 5 + 5 * rng.int(level === 'easy' ? 6 : 3);
      // With a casino purse, a bet is a like share of it.
      if (s.brought) amount *= Math.max(1, Math.round(have / 200));
      // Behind on the last hand, a sharp player bets enough to win.
      if (last && !s.brought && level !== 'easy' && lead >= worth(s, id))
        amount = lead - worth(s, id) + 1;
      return {
        type: 'bet',
        round: s.round,
        amount: Math.min(have, Math.max(LEAST, amount)),
      };
    }
    const i = s.phase === 'play' ? active(s, id) : -1;
    if (i < 0) return null;
    const h = s.hands[id]![i]!;
    const can = { double: canDouble(s, id, h), split: canSplit(s, id, h) };
    let type = book(h.cards, pointsOf(s.dealer[0]!), can);
    const { total } = count(h.cards);
    if (level === 'easy' && rng.int(3) === 0) type = total < 15 ? 'hit' : 'stand';
    if (level === 'normal' && rng.int(8) === 0) type = total < 17 ? 'hit' : 'stand';
    return { type, round: s.round, hand: i, cards: h.cards.length };
  },
};
