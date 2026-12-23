import {
  GameError,
  buildStory,
  casinoTable,
  raceStory,
  type GameStory,
  type StoryFact,
  type BotLevel,
  type GameModule,
  type GameResult,
  type RecapEvent,
  type Rng,
} from '@jackdaw/engine';
import { z } from 'zod';
import { FULL_DECK, bestHand, cardText, compareScore, type Card } from './cards';
import { meta } from './meta';
import { equity } from './strength';

/**
 * No-limit Texas Hold'em for 2–10 players. Everyone starts with the same stack; the button moves
 * one seat each hand and the blinds can double every few hands. Each hand: two private cards,
 * then betting before the flop, after the flop (3 cards), the turn and the river. The best five
 * of your two and the five shared cards wins the pot; side pots are split by who could win them.
 * A player with no chips left is out. The game ends when one player has every chip, or after the
 * agreed number of hands (most chips wins).
 *
 * Betting follows the usual no-limit rules: a raise must be at least the size of the last full
 * raise (the big blind at first), an all-in for less doesn't reopen the betting for players who
 * have already acted, and a bet nobody called goes back to whoever made it.
 */

const STACKS = ['500', '1000', '2000'] as const;
const BLINDS = ['5/10', '10/20', '25/50'] as const;
const LENGTHS = ['15 hands', '30 hands', 'Last one standing'] as const;
const RISES = ['Never', 'Every 5 hands', 'Every 10 hands'] as const;
const CLOCKS = ['Off', '30 seconds', '60 seconds'] as const;
const BUY_BACKS = ['No', 'Once each', 'Any time'] as const;

/** Seconds between a hand ending and the next deal, time enough to see the cards. */
export const DEAL_AFTER_MS = 7_000;

export const optionsSchema = z.object({
  stack: z.enum(STACKS).describe('Starting chips'),
  blinds: z.enum(BLINDS).describe('Blinds'),
  blindsDouble: z.enum(RISES).describe('Blinds double'),
  length: z.enum(LENGTHS).describe('Game length'),
  turnTimer: z.enum(CLOCKS).describe('Turn timer'),
  buyBack: z.enum(BUY_BACKS).describe('Buy back in'),
});
export type PokerOptions = z.infer<typeof optionsSchema>;

export const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('fold') }),
  z.object({ type: z.literal('check') }),
  z.object({ type: z.literal('call') }),
  /** Raise (or bet) so your total bet this round is `to`. */
  z.object({ type: z.literal('raise'), to: z.number().int().positive() }),
  z.object({ type: z.literal('allIn') }),
  /**
   * After a hand: deal the next one now ("Deal now"; the server deals by itself after
   * DEAL_AFTER_MS). Older phones sent it themselves a few seconds after a hand
   * ends, naming the hand just played, so only the first of them deals and the rest do nothing.
   */
  z.object({ type: z.literal('deal'), after: z.number().int().nonnegative().optional() }),
  /** Out of chips, between hands: buy back in for a fresh starting stack (if the table allows). */
  z.object({ type: z.literal('buyBack') }),
]);
export type PokerAction = z.infer<typeof actionSchema>;

export type Street = 'preflop' | 'flop' | 'turn' | 'river';
export type Phase = Street | 'done' | 'over';

/** One public line of the hand: "Rook raises to 60". */
export interface ActionLine {
  player: string;
  /** fold, check, call, bet, raise, allIn, blind */
  kind: string;
  /** The player's total bet this round after the action, or the blind posted. */
  amount?: number;
  street: Street;
}

export interface PotResult {
  amount: number;
  winners: string[];
  /** What won it: "Flush, ace high", or "Everyone else folded". */
  hand: string;
}

/** How the last hand ended, public once it's over. */
export interface HandResult {
  hand: number;
  pots: PotResult[];
  /** Chips each player took from the pots this hand (an uncalled bet goes straight back to the stack, not here). */
  won: Record<string, number>;
  /** Each player's stack change over the hand. */
  net: Record<string, number>;
  /** Hole cards shown at the showdown (none when everyone else folded). */
  shown: Record<string, Card[]>;
  /** Each shown player's best hand in words. */
  hands: Record<string, string>;
  /** The five cards behind each shown hand, to highlight. */
  best: Record<string, Card[]>;
  board: Card[];
  showdown: boolean;
}

export interface PokerState {
  players: string[];
  stacks: Record<string, number>;
  /** Small and big blind now. */
  sb: number;
  bb: number;
  /** Hands between doublings, 0 for never. */
  doubleEvery: number;
  /** Hands to play, 0 for until one player is left. */
  handLimit: number;
  /** Hands dealt so far (the current one included). */
  hand: number;
  phase: Phase;
  dealer: string;
  sbSeat: string | null;
  bbSeat: string;
  /** Secret: the rest of the shuffled deck. */
  deck: Card[];
  /** Secret: each player's two cards. */
  hole: Record<string, Card[]>;
  board: Card[];
  /** Dealt into this hand. */
  inHand: string[];
  folded: string[];
  allIn: string[];
  /** Bets this betting round. */
  bets: Record<string, number>;
  /** Chips put in this hand, earlier rounds and this one. */
  committed: Record<string, number>;
  currentBet: number;
  /** The size of the last full raise. */
  minRaise: number;
  /** Who has acted since the last full raise (they can't raise again over a short all-in). */
  acted: string[];
  toAct: string | null;
  log: ActionLine[];
  last: HandResult | null;
  recap: RecapEvent[];
  /** When the next hand deals itself (server time), between hands. Older games don't have it. */
  dealAt?: number | null;
  /** Seconds each player gets to act, 0 for no limit. */
  turnSecs?: number;
  /** When the player to act runs out of time (server time), if there's a turn timer. */
  actBy?: number | null;
  /** The starting stack, for buying back in. */
  startStack?: number;
  /** Buy-backs allowed per player (0 for none), and until which hand. */
  buyBackLimit?: number;
  buyBackUntil?: number;
  /** Buy-backs each player has made. */
  buyIns?: Record<string, number>;
  /** Casino mode: the chips each player sat down with, and any handed out since. */
  brought?: Record<string, number>;
  /** Casino mode: chips the host gave everyone in mid-hand, added when the next hand is dealt. */
  gift?: number;
  /** The most anyone has won in one hand, for the night's awards. */
  biggest?: { player: string; amount: number; hand: number; with?: string };
  /** Hands won (a split counts for each) and the biggest single win, per player, for the recap. Older games don't have them. */
  handsWon?: Record<string, number>;
  bestPot?: Record<string, number>;
  /** Everyone's chips before the first hand and after each one, for the stats page. Older games don't have it. */
  trail?: Record<string, number[]>;
  /** Per player: hands dealt in, folded, gone all in, and pots taken with no showdown. */
  tally?: Record<string, { dealt: number; folds: number; allIns: number; steals: number }>;
  /** The best hand shown down all game. */
  topHand?: { player: string; name: string; score: number[]; hand: number };
}

/** Everything public: the TV and every phone render this. */
export interface PokerTableView {
  players: string[];
  stacks: Record<string, number>;
  sb: number;
  bb: number;
  doubleEvery: number;
  handLimit: number;
  hand: number;
  phase: Phase;
  dealer: string;
  sbSeat: string | null;
  bbSeat: string;
  board: Card[];
  inHand: string[];
  folded: string[];
  allIn: string[];
  bets: Record<string, number>;
  /** Everything in the middle: earlier rounds plus this round's bets. */
  pot: number;
  currentBet: number;
  minRaise: number;
  toAct: string | null;
  /** Players who could still raise if it came to them. */
  canRaise: string[];
  log: ActionLine[];
  last: HandResult | null;
  /** When the next hand deals itself (server time), between hands. */
  dealAt: number | null;
  /** When the player to act runs out of time (server time), with a turn timer. */
  actBy: number | null;
  /** Busted players who may still buy back in. */
  canBuyBack: string[];
  buyIns: Record<string, number>;
  /** Playing for chips kept between games. */
  casino?: true;
}

export interface PokerPlayerView extends PokerTableView {
  me: string;
  /** Your two cards this hand (none if you weren't dealt in). */
  hole: Card[];
}

export interface PokerReveal {
  players: string[];
  stacks: Record<string, number>;
  hands: number;
  last: HandResult | null;
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const STREETS: Street[] = ['preflop', 'flop', 'turn', 'river'];

function parseOptions(o: PokerOptions) {
  const [sb, bb] = o.blinds.split('/').map(Number) as [number, number];
  const handLimit = o.length === 'Last one standing' ? 0 : Number(o.length.split(' ')[0]);
  return {
    turnSecs: o.turnTimer === 'Off' ? 0 : Number(o.turnTimer.split(' ')[0]),
    buyBackLimit: o.buyBack === 'No' ? 0 : o.buyBack === 'Once each' ? 1 : 99,
    // Buying back in is for the first half of the game (the first 10 hands, to the last one).
    buyBackUntil: handLimit > 0 ? Math.floor(handLimit / 2) : 10,
    stack: Number(o.stack),
    sb,
    bb,
    doubleEvery: o.blindsDouble === 'Never' ? 0 : Number(o.blindsDouble.split(' ')[1]),
    handLimit,
  };
}

/** Busted players who may buy back in now: between hands, early enough, with buy-backs left. */
function buyBackers(s: PokerState): string[] {
  if (s.phase !== 'done' || !s.buyBackLimit || s.hand > (s.buyBackUntil ?? 0)) return [];
  return s.players.filter(
    (id) => (s.stacks[id] ?? 0) === 0 && (s.buyIns?.[id] ?? 0) < s.buyBackLimit!,
  );
}

/**
 * Sets the clocks after a change: when a hand has just ended, the next deals itself in a few
 * seconds; when someone new is to act (or acted and it's them again), their turn timer starts.
 */
function stamp(prev: PokerState | null, s: PokerState, now: number): PokerState {
  if (s === prev) return s;
  const ended = s.phase === 'done' && (prev?.phase !== 'done' || prev.hand !== s.hand);
  const dealAt = s.phase === 'done' ? (ended ? now + DEAL_AFTER_MS : (s.dealAt ?? null)) : null;
  const moved = !prev || s.toAct !== prev.toAct || s.log.length !== prev.log.length;
  const actBy =
    s.toAct && s.turnSecs ? (moved ? now + s.turnSecs * 1000 : (s.actBy ?? null)) : null;
  return { ...s, dealAt, actBy };
}

/** Seats from `after` (exclusive) going round, filtered. */
function around(s: { players: string[] }, after: string, keep: (id: string) => boolean): string[] {
  const i = s.players.indexOf(after);
  const n = s.players.length;
  const out: string[] = [];
  for (let k = 1; k <= n; k++) {
    const id = s.players[(i + k) % n]!;
    if (keep(id)) out.push(id);
  }
  return out;
}

const live = (s: PokerState) => s.inHand.filter((id) => !s.folded.includes(id));
const canAct = (s: PokerState) => live(s).filter((id) => !s.allIn.includes(id));
function needsToAct(s: PokerState, id: string): boolean {
  const able = canAct(s);
  if (!able.includes(id)) return false;
  const bet = s.bets[id] ?? 0;
  // Last one able to bet with everyone else all in for no more: nothing to decide (a big blind
  // all in for less than a full blind leaves the current bet above anything to call).
  const most = Math.max(0, ...live(s).map((p) => (p === id ? 0 : (s.bets[p] ?? 0))));
  if (able.length === 1 && bet >= most) return false;
  return !s.acted.includes(id) || bet < s.currentBet;
}

const plus = (from: Record<string, number>, n: number) =>
  Object.fromEntries(Object.entries(from).map(([id, chips]) => [id, chips + n]));

/** Put chips in for a player, capped at their stack. */
function put(s: PokerState, id: string, amount: number): PokerState {
  const chips = Math.min(amount, s.stacks[id] ?? 0);
  const stack = (s.stacks[id] ?? 0) - chips;
  return {
    ...s,
    stacks: { ...s.stacks, [id]: stack },
    bets: { ...s.bets, [id]: (s.bets[id] ?? 0) + chips },
    committed: { ...s.committed, [id]: (s.committed[id] ?? 0) + chips },
    allIn: stack === 0 && !s.allIn.includes(id) ? [...s.allIn, id] : s.allIn,
  };
}

/** Deal a new hand, or end the game if it's over. */
function startHand(before: PokerState, rng: { shuffle<T>(xs: readonly T[]): T[] }): PokerState {
  const s = before.gift ? { ...before, stacks: plus(before.stacks, before.gift), gift: 0 } : before;
  const seated = s.players.filter((id) => (s.stacks[id] ?? 0) > 0);
  if (seated.length < 2 || (s.handLimit > 0 && s.hand >= s.handLimit)) {
    return { ...s, phase: 'over', toAct: null };
  }
  const hand = s.hand + 1;
  const doubled = s.doubleEvery > 0 && s.hand > 0 && s.hand % s.doubleEvery === 0;
  const sb = doubled ? s.sb * 2 : s.sb;
  const bb = doubled ? s.bb * 2 : s.bb;
  const inSeat = (id: string) => seated.includes(id);
  const dealer = s.hand === 0 ? s.dealer : around(s, s.dealer, inSeat)[0]!;
  // Heads-up the button posts the small blind and acts first before the flop.
  const headsUp = seated.length === 2;
  const after = around(s, dealer, inSeat);
  const sbSeat = headsUp ? dealer : after[0]!;
  const bbSeat = headsUp ? after[0]! : after[1]!;
  let deck = rng.shuffle(FULL_DECK);
  const hole: Record<string, Card[]> = {};
  for (const id of seated) {
    hole[id] = deck.slice(0, 2);
    deck = deck.slice(2);
  }
  let next: PokerState = {
    ...s,
    hand,
    sb,
    bb,
    phase: 'preflop',
    dealer,
    sbSeat,
    bbSeat,
    deck,
    hole,
    board: [],
    inHand: s.players.filter(inSeat),
    folded: [],
    allIn: [],
    bets: {},
    committed: {},
    currentBet: bb,
    minRaise: bb,
    acted: [],
    toAct: null,
    log: [],
  };
  next = put(next, sbSeat, sb);
  next = put(next, bbSeat, bb);
  next = {
    ...next,
    log: [
      { player: sbSeat, kind: 'blind', amount: next.bets[sbSeat], street: 'preflop' },
      { player: bbSeat, kind: 'blind', amount: next.bets[bbSeat], street: 'preflop' },
    ],
  };
  const first = around(next, bbSeat, (id) => needsToAct(next, id))[0] ?? null;
  return advanceIfDone({ ...next, toAct: first });
}

/** After an action: the next player to act, or the end of the round or the hand. */
function afterAction(s: PokerState, actor: string): PokerState {
  if (live(s).length === 1) return finishHand(endRound(s));
  const next = around(s, actor, (id) => needsToAct(s, id))[0];
  if (next) return { ...s, toAct: next };
  return advanceIfDone(s);
}

/** If nobody needs to act, close the round and deal on (or show down). */
function advanceIfDone(s: PokerState): PokerState {
  let cur = s;
  for (;;) {
    if (cur.toAct && needsToAct(cur, cur.toAct)) return cur;
    const anyone = cur.inHand.find((id) => needsToAct(cur, id));
    if (anyone) {
      return {
        ...cur,
        toAct: around(cur, cur.toAct ?? cur.dealer, (id) => needsToAct(cur, id))[0]!,
      };
    }
    cur = endRound(cur);
    if (cur.phase === 'river' || live(cur).length < 2) return finishHand(cur);
    cur = nextStreet(cur);
    // With one player or none able to bet, the rest of the board is dealt straight out.
    if (canAct(cur).length < 2) cur = { ...cur, acted: canAct(cur), toAct: null };
  }
}

/** Gather the round's bets into the pot, giving back any bet nobody called. */
function endRound(s: PokerState): PokerState {
  const bets = s.inHand.map((id) => s.bets[id] ?? 0).sort((a, b) => b - a);
  const [top = 0, second = 0] = bets;
  if (top > second) {
    const id = s.inHand.find((p) => (s.bets[p] ?? 0) === top)!;
    const back = top - second;
    return {
      ...s,
      stacks: { ...s.stacks, [id]: (s.stacks[id] ?? 0) + back },
      committed: { ...s.committed, [id]: (s.committed[id] ?? 0) - back },
      allIn: s.allIn.filter((p) => p !== id),
      bets: {},
      toAct: null,
    };
  }
  return { ...s, bets: {}, toAct: null };
}

function nextStreet(s: PokerState): PokerState {
  const street = STREETS[STREETS.indexOf(s.phase as Street) + 1]!;
  const count = street === 'flop' ? 3 : 1;
  const next: PokerState = {
    ...s,
    phase: street,
    board: [...s.board, ...s.deck.slice(0, count)],
    deck: s.deck.slice(count),
    bets: {},
    currentBet: 0,
    minRaise: s.bb,
    acted: [],
  };
  return { ...next, toAct: around(next, next.dealer, (id) => needsToAct(next, id))[0] ?? null };
}

/** Deal out the board if needed, split the pots and record the hand. */
function finishHand(s: PokerState): PokerState {
  const contenders = live(s);
  const showdown = contenders.length > 1;
  let board = s.board;
  let deck = s.deck;
  if (showdown && board.length < 5) {
    const need = 5 - board.length;
    board = [...board, ...deck.slice(0, need)];
    deck = deck.slice(need);
  }
  const best = showdown
    ? Object.fromEntries(contenders.map((id) => [id, bestHand([...(s.hole[id] ?? []), ...board])]))
    : {};
  // Pots by contribution level: each level is shared by everyone who put in at least that much.
  const levels = [...new Set(s.inHand.map((id) => s.committed[id] ?? 0))]
    .filter((x) => x > 0)
    .sort((a, b) => a - b);
  const pots: PotResult[] = [];
  let prev = 0;
  for (const level of levels) {
    const amount = sum(
      s.inHand.map(
        (id) => Math.min(s.committed[id] ?? 0, level) - Math.min(s.committed[id] ?? 0, prev),
      ),
    );
    const eligible = contenders.filter((id) => (s.committed[id] ?? 0) >= level);
    prev = level;
    if (amount === 0 || eligible.length === 0) continue;
    let winners = eligible;
    let hand = 'Everyone else folded';
    if (showdown) {
      const top = eligible.reduce((a, b) =>
        compareScore(best[b]!.score, best[a]!.score) > 0 ? b : a,
      );
      winners = eligible.filter((id) => compareScore(best[id]!.score, best[top]!.score) === 0);
      hand = best[top]!.name;
    }
    // Merge with the pot below when the same players share it the same way.
    const below = pots[pots.length - 1];
    if (below && below.winners.join() === winners.join() && below.hand === hand)
      below.amount += amount;
    else pots.push({ amount, winners, hand });
  }
  const won: Record<string, number> = {};
  const stacks = { ...s.stacks };
  for (const pot of pots) {
    // Odd chips go to the winners nearest the button's left.
    const order = around(s, s.dealer, (id) => pot.winners.includes(id));
    const share = Math.floor(pot.amount / order.length);
    let odd = pot.amount - share * order.length;
    for (const id of order) {
      const chips = share + (odd > 0 ? 1 : 0);
      if (odd > 0) odd--;
      stacks[id] = (stacks[id] ?? 0) + chips;
      won[id] = (won[id] ?? 0) + chips;
    }
  }
  const net = Object.fromEntries(
    s.inHand.map((id) => [id, (won[id] ?? 0) - (s.committed[id] ?? 0)]),
  );
  const shown = showdown ? Object.fromEntries(contenders.map((id) => [id, s.hole[id] ?? []])) : {};
  const last: HandResult = {
    hand: s.hand,
    pots,
    won,
    net,
    shown,
    hands: showdown ? Object.fromEntries(contenders.map((id) => [id, best[id]!.name])) : {},
    best: showdown ? Object.fromEntries(contenders.map((id) => [id, best[id]!.cards])) : {},
    board,
    showdown,
  };
  const text = pots
    .map(
      (p) =>
        `${p.winners.map((id) => `{${id}}`).join(' and ')} won ${p.amount}${showdown ? ` with ${p.hand.toLowerCase()}` : ''}`,
    )
    .join('; ');
  const folded = s.folded.filter((id) => s.hole[id]);
  const cards = (id: string) => (s.hole[id] ?? []).map(cardText).join(' ');
  const events: RecapEvent[] = [];
  // Everyone's chips are in play, so a pot is big relative to the whole table.
  const inPlay = sum(Object.values(stacks));
  const potTotal = sum(pots.map((p) => p.amount));
  const topId = Object.keys(won).sort((x, y) => (net[y] ?? 0) - (net[x] ?? 0))[0];
  if (showdown && s.allIn.length > 0) {
    events.push({
      round: s.hand,
      text: `${contenders.map((id) => `{${id}}`).join(' and ')} showed down with chips all in.`,
      secret: contenders.map((id) => `{${id}} had ${cards(id)} (${best[id]!.name})`).join('; '),
      tag: 'All in',
      key: potTotal >= inPlay * 0.3,
    });
  }
  events.push({
    round: s.hand,
    actor: topId,
    text: `Hand ${s.hand}: ${text}.`,
    secret:
      [
        // An uncontested winner's cards stay hidden at the table.
        !showdown && topId && s.hole[topId] ? `{${topId}} held ${cards(topId)}` : '',
        ...folded.map((id) => `{${id}} folded ${cards(id)}`),
      ]
        .filter(Boolean)
        .join('; ') || undefined,
    tag: topId ? `+${net[topId]}` : undefined,
    key: potTotal >= inPlay * 0.3,
    data: { board, shown, pot: true },
  });
  for (const id of s.inHand) {
    if ((stacks[id] ?? 0) > 0) continue;
    events.push({
      round: s.hand,
      actor: id,
      text: `{${id}} was knocked out on hand ${s.hand}.`,
      tag: 'Busted',
      tone: 'bad',
      key: true,
    });
  }
  const handsWon = { ...s.handsWon };
  const bestPot = { ...s.bestPot };
  for (const [id, amount] of Object.entries(won)) {
    handsWon[id] = (handsWon[id] ?? 0) + 1;
    bestPot[id] = Math.max(bestPot[id] ?? 0, amount);
  }
  // The biggest single win so far, for the night's awards.
  let biggest = s.biggest;
  for (const [id, amount] of Object.entries(won)) {
    if (amount > (biggest?.amount ?? 0))
      biggest = {
        player: id,
        amount,
        hand: s.hand,
        with: showdown ? best[id]?.name.toLowerCase() : undefined,
      };
  }
  // The stats page's record: chips after every hand, and how each player played.
  const trail = { ...s.trail };
  for (const id of s.players) {
    const before = (s.stacks[id] ?? 0) + (s.committed[id] ?? 0);
    trail[id] = [...(trail[id] ?? [before]), stacks[id] ?? 0];
  }
  const tally = { ...s.tally };
  for (const id of s.inHand) {
    const t = tally[id] ?? { dealt: 0, folds: 0, allIns: 0, steals: 0 };
    tally[id] = {
      dealt: t.dealt + 1,
      folds: t.folds + (s.folded.includes(id) ? 1 : 0),
      allIns: t.allIns + (s.allIn.includes(id) ? 1 : 0),
      steals: t.steals + (!showdown && won[id] ? 1 : 0),
    };
  }
  let topHand = s.topHand;
  for (const id of contenders) {
    const b = best[id];
    if (b && (!topHand || compareScore(b.score, topHand.score) > 0))
      topHand = { player: id, name: b.name, score: b.score, hand: s.hand };
  }
  return {
    ...s,
    biggest,
    trail,
    tally,
    ...(topHand ? { topHand } : {}),
    phase: 'done',
    board,
    deck,
    stacks,
    bets: {},
    toAct: null,
    last,
    handsWon,
    bestPot,
    recap: [...s.recap, ...events],
  };
}

function view(s: PokerState): PokerTableView {
  return {
    players: s.players,
    stacks: s.stacks,
    sb: s.sb,
    bb: s.bb,
    doubleEvery: s.doubleEvery,
    handLimit: s.handLimit,
    hand: s.hand,
    phase: s.phase,
    dealer: s.dealer,
    sbSeat: s.sbSeat,
    bbSeat: s.bbSeat,
    board: s.board,
    inHand: s.inHand,
    folded: s.folded,
    allIn: s.allIn,
    bets: s.bets,
    pot: sum(Object.values(s.committed)),
    currentBet: s.currentBet,
    minRaise: s.minRaise,
    toAct: s.toAct,
    canRaise: canAct(s).filter((id) => !s.acted.includes(id)),
    log: s.log,
    last: s.last,
    dealAt: s.dealAt ?? null,
    actBy: s.actBy ?? null,
    canBuyBack: buyBackers(s),
    buyIns: s.buyIns ?? {},
    ...(s.brought ? { casino: true as const } : {}),
  };
}

/** True once the hand just played was the last: one player has every chip, or the hands ran out. */
export function lastHandPlayed(
  t: Pick<PokerTableView, 'players' | 'stacks' | 'hand' | 'handLimit'>,
) {
  const left = t.players.filter((id) => (t.stacks[id] ?? 0) > 0).length;
  return left < 2 || (t.handLimit > 0 && t.hand >= t.handLimit);
}

/** What a player must add to call, and the smallest and largest totals they can raise to. */
export function choices(t: PokerTableView, id: string) {
  const bet = t.bets[id] ?? 0;
  const stack = t.stacks[id] ?? 0;
  const owe = Math.min(t.currentBet - bet, stack);
  const max = bet + stack;
  const minTo = Math.min(t.currentBet + t.minRaise, max);
  const canRaise = t.canRaise.includes(id) && max > t.currentBet;
  return { bet, stack, owe, max, minTo, canRaise, canCheck: owe === 0 };
}

/** How far off a bot's read of its share of the pot can be, by level. */
const MISREAD: Record<BotLevel, number> = { easy: 0.3, normal: 0.16, hard: 0.08 };

/**
 * A computer player's move (2026-10-24: "play against bots"), from its own view only: its
 * two cards, the board, the pot and the bets. It estimates its share of the pot against the
 * players still in (`equity`), then:
 *
 * - between hands it buys back in when it's out and the table allows it, and otherwise waits
 *   (the next hand deals itself, so people get to see the cards);
 * - with nothing to call it bets strong hands (now and then it checks one to trap), bluffs
 *   once in a while, more from late position and against few players, and otherwise checks;
 * - facing a bet it raises strong hands, calls when its share beats the pot odds, and folds
 *   the rest, with the odd bluff raise;
 * - short of chips (under 10 big blinds) it moves all in with a good hand or folds;
 * - in a long last-one-standing game with blinds that never rise, it plays looser hand by hand,
 *   so the game still ends.
 *
 * Every move it makes is legal from its view: raises are clamped to the smallest and largest
 * allowed, and a raise it can't make becomes a call or a check. Randomness only from `rng`.
 */
export function botMove(
  v: PokerPlayerView,
  rng: Rng,
  level: BotLevel = 'hard',
): PokerAction | null {
  const me = v.me;
  if (v.phase === 'done') return v.canBuyBack.includes(me) ? { type: 'buyBack' } : null;
  if (v.phase === 'over' || v.toAct !== me || v.hole.length < 2) return null;
  const c = choices(v, me);
  const others = v.inHand.filter((id) => id !== me && !v.folded.includes(id));
  const n = others.length;
  const samples = Math.max(48, Math.min(160, Math.round(800 / (n + 1))));
  const fair = 1 / (n + 1);
  // Looser in a long game that only ends when one player has everything and the blinds stay put.
  const loose = v.handLimit === 0 && v.doubleEvery === 0 ? Math.min(0.3, v.hand / 200) : 0;
  // Position: 0 first to act after the button, 1 on the button.
  const order = around(v, v.dealer, (id) => id === me || others.includes(id));
  const pos = order.length > 1 ? order.indexOf(me) / (order.length - 1) : 1;
  const e = equity(v.hole, v.board, n, rng, samples);
  // A little noise so it isn't predictable (more the lower its level: an Easy bot misreads its
  // hand often), plus position and looseness.
  const score = e + (rng.next() - 0.5) * MISREAD[level] + pos * 0.03 + loose * fair * 2;
  // Strong against this many players, or simply a favorite; a monster wins most of the time.
  const strong = score > 0.62 || (n > 1 && score > fair * 1.8);
  const monster = score > 0.78 || (n > 1 && score > fair * 2.6);
  const pot = v.pot;
  const preflop = v.phase === 'preflop';
  const short = c.stack + c.bet < v.bb * 10;

  const fold: PokerAction = { type: 'fold' };
  const pass: PokerAction = c.canCheck ? { type: 'check' } : { type: 'call' };
  /** Raise to about `to`, kept within what's allowed; all in when it's most of the stack. */
  const raise = (to: number): PokerAction => {
    if (!c.canRaise) return pass;
    const step = Math.max(1, v.sb);
    const want = Math.max(c.minTo, Math.round(to / step) * step);
    if (want >= c.max * 0.7 || c.minTo >= c.max) return { type: 'allIn' };
    return { type: 'raise', to: want };
  };

  if (short) {
    if (score > Math.max(fair * 1.3, 0.38) || (c.canCheck && score > fair)) {
      return c.canRaise ? { type: 'allIn' } : pass;
    }
    if (c.canCheck) return pass;
    return score > c.owe / (pot + c.owe) + 0.05 ? { type: 'call' } : fold;
  }

  if (c.canCheck) {
    if (strong && rng.next() > (monster ? 0.2 : 0.1)) {
      return raise(
        preflop ? v.currentBet + v.bb * (2 + rng.int(2)) : c.bet + pot * (0.5 + rng.next() * 0.3),
      );
    }
    // A bluff now and then, more often late and against fewer players.
    const bluff = (0.04 + pos * 0.06 + loose * 0.2) / Math.max(1, n - 1);
    if (!preflop && rng.next() < bluff) return raise(c.bet + pot * 0.5);
    return pass;
  }

  const odds = c.owe / (pot + c.owe);
  if (monster || (strong && rng.next() < 0.5)) {
    const to = preflop
      ? Math.max(v.currentBet * 3, v.currentBet + v.bb * 3)
      : v.currentBet + Math.max(v.minRaise, (pot + c.owe) * 0.75);
    return raise(to);
  }
  if (score >= odds + (preflop ? 0.02 : 0.05) - loose * 0.1) return pass;
  if (!preflop && c.owe <= pot * 0.5 && rng.next() < 0.03 + pos * 0.03) {
    return raise(v.currentBet + Math.max(v.minRaise, pot));
  }
  return fold;
}

/** One player's move, before the clocks are set (see `stamp`). */
function move(s: PokerState, playerId: string, action: PokerAction, rng: Rng): PokerState {
  if (!s.players.includes(playerId))
    throw new GameError('not_playing', 'You’re not at this table.');
  if (action.type === 'deal') {
    if (action.after !== undefined && (action.after !== s.hand || s.phase !== 'done')) return s;
    if (s.phase !== 'done') throw new GameError('not_yet', 'This hand isn’t over yet.');
    return startHand(s, rng);
  }
  if (action.type === 'buyBack') {
    if (!buyBackers(s).includes(playerId))
      throw new GameError('no_buy_back', 'You can’t buy back in now.');
    return {
      ...s,
      stacks: { ...s.stacks, [playerId]: s.startStack ?? 1000 },
      buyIns: { ...s.buyIns, [playerId]: (s.buyIns?.[playerId] ?? 0) + 1 },
      recap: [
        ...s.recap,
        {
          round: s.hand,
          actor: playerId,
          text: `{${playerId}} bought back in.`,
          tag: 'Bought back in',
        },
      ],
    };
  }
  if (s.phase === 'done' || s.phase === 'over')
    throw new GameError('no_hand', 'There’s no hand being played.');
  if (s.toAct !== playerId) throw new GameError('not_your_turn', 'It’s not your turn.');
  const street = s.phase as Street;
  const c = choices(view(s), playerId);
  const line = (kind: string, amount?: number): ActionLine => ({
    player: playerId,
    kind,
    amount,
    street,
  });
  let next: PokerState;
  switch (action.type) {
    case 'fold':
      next = { ...s, folded: [...s.folded, playerId], log: [...s.log, line('fold')] };
      break;
    case 'check':
      if (!c.canCheck) throw new GameError('must_call', `You need to call ${c.owe} or fold.`);
      next = { ...s, log: [...s.log, line('check')] };
      break;
    case 'call':
      if (c.canCheck)
        throw new GameError('nothing_to_call', 'There’s nothing to call. Check instead.');
      next = put(s, playerId, c.owe);
      next = {
        ...next,
        log: [
          ...next.log,
          line(next.allIn.includes(playerId) ? 'allIn' : 'call', next.bets[playerId]),
        ],
      };
      break;
    case 'raise':
    case 'allIn': {
      const to = action.type === 'allIn' ? c.max : action.to;
      if (action.type === 'allIn' && c.max <= s.currentBet) {
        // All-in for no more than the bet is a call.
        next = put(s, playerId, c.owe);
        next = { ...next, log: [...next.log, line('allIn', next.bets[playerId])] };
        break;
      }
      if (!c.canRaise) throw new GameError('no_raise', 'You can only call or fold now.');
      if (to > c.max) throw new GameError('too_much', `You only have ${c.max} to bet.`);
      if (to <= s.currentBet)
        throw new GameError('too_little', `Raise to more than ${s.currentBet}.`);
      if (to < c.minTo) throw new GameError('too_little', `The smallest raise is to ${c.minTo}.`);
      const full = to - s.currentBet >= s.minRaise;
      next = put(s, playerId, to - c.bet);
      next = {
        ...next,
        currentBet: to,
        minRaise: full ? to - s.currentBet : s.minRaise,
        // A full raise reopens the betting for everyone else.
        acted: full ? [] : next.acted,
        log: [
          ...next.log,
          line(next.allIn.includes(playerId) ? 'allIn' : s.currentBet === 0 ? 'bet' : 'raise', to),
        ],
      };
      break;
    }
    default:
      throw new GameError('bad_action', 'That isn’t a poker move.');
  }
  next = {
    ...next,
    acted: next.acted.includes(playerId) ? next.acted : [...next.acted, playerId],
  };
  return afterAction(next, playerId);
}

const chipText = (n: number) => n.toLocaleString('en-GB');

/** The stats page: the chip race, the biggest pot, the best hand, and how everyone played. */
function pokerStory(s: PokerState, winners: string[]): GameStory | undefined {
  const series = s.players
    .filter((id) => s.trail?.[id])
    .map((id) => ({ playerId: id, points: s.trail![id]! }));
  const race = raceStory({
    series,
    winners,
    step: 'hand',
    title: 'Chips',
    unit: ' chips',
    marks: s.recap
      .filter((e) => e.tag === 'Busted' && e.actor && e.round !== undefined)
      .map((e) => ({ x: e.round!, text: `{${e.actor}} out` })),
  });
  const facts: StoryFact[] = [];
  if (s.topHand) {
    facts.push({
      label: 'Best hand',
      text: `{${s.topHand.player}} showed the best hand of the game on hand ${s.topHand.hand}: ${s.topHand.name.toLowerCase()}.`,
      playerIds: [s.topHand.player],
      tone: 'good',
    });
  }
  const tallies = Object.entries(s.tally ?? {}).filter(([, t]) => t.dealt >= 5);
  const pct = (t: { dealt: number; folds: number }) => Math.round((t.folds / t.dealt) * 100);
  if (tallies.length >= 2) {
    const byFold = [...tallies].sort((a, b) => pct(b[1]) - pct(a[1]));
    const [tight, loose] = [byFold[0]!, byFold[byFold.length - 1]!];
    if (pct(tight[1]) - pct(loose[1]) >= 15) {
      facts.push({
        label: 'The rock',
        text: `{${tight[0]}} folded ${pct(tight[1])}% of hands.`,
        playerIds: [tight[0]],
      });
      facts.push({
        label: 'Always in',
        text: `{${loose[0]}} folded only ${pct(loose[1])}% of hands.`,
        playerIds: [loose[0]],
      });
    }
  }
  const most = (key: 'allIns' | 'steals') =>
    Object.entries(s.tally ?? {}).sort((a, b) => b[1][key] - a[1][key])[0];
  const shover = most('allIns');
  if (shover && shover[1].allIns >= 2) {
    facts.push({
      label: 'Fearless',
      text: `{${shover[0]}} went all in ${shover[1].allIns} times.`,
      playerIds: [shover[0]],
    });
  }
  const thief = most('steals');
  if (thief && thief[1].steals >= 3) {
    facts.push({
      label: 'Pickpocket',
      text: `{${thief[0]}} took ${thief[1].steals} pots without showing a card.`,
      playerIds: [thief[0]],
    });
  }
  return buildStory({
    race,
    headlines: s.biggest
      ? [
          {
            label: 'Biggest pot',
            value: chipText(s.biggest.amount),
            detail: `{${s.biggest.player}}, hand ${s.biggest.hand}`,
            playerId: s.biggest.player,
          },
        ]
      : [],
    facts,
    bars: [
      {
        title: 'Hands won',
        rows: [...s.players]
          .sort((a, b) => (s.handsWon?.[b] ?? 0) - (s.handsWon?.[a] ?? 0))
          .map((id) => ({ playerId: id, value: s.handsWon?.[id] ?? 0 })),
      },
    ],
  });
}

/** The game's result from these stacks: the most chips wins, a tie shares it. */
function resultFrom(s: PokerState, stacks: Record<string, number>, summary: string): GameResult {
  const top = Math.max(...s.players.map((id) => stacks[id] ?? 0));
  const table = s.brought
    ? casinoTable(s.players, (id) => (stacks[id] ?? 0) + (s.gift ?? 0) - (s.brought![id] ?? 0))
    : null;
  const winners = table?.winners ?? s.players.filter((id) => (stacks[id] ?? 0) === top);
  const ranked = [...s.players].sort((a, b) => (stacks[b] ?? 0) - (stacks[a] ?? 0));
  const reveal: PokerReveal = { players: ranked, stacks, hands: s.hand, last: s.last };
  return {
    winners,
    summary: table?.summary ?? summary,
    reveal,
    recap: s.recap.map((e, i) => {
      // Pot events are logged before the winner is known; color them now, and the last is a turning point.
      const isPot = (x: RecapEvent) => (x.data as { pot?: boolean } | undefined)?.pot === true;
      if (!isPot(e) || !e.actor) return e;
      const last = !s.recap.slice(i + 1).some(isPot);
      return { ...e, tone: winners.includes(e.actor) ? 'good' : e.tone, key: e.key || last };
    }),
    roundName: 'Hand',
    story: pokerStory(s, winners),
    stats: {
      columns: ['Chips', 'Hands won', 'Biggest pot'],
      rows: ranked.map((id) => ({
        playerId: id,
        values: [stacks[id] ?? 0, s.handsWon?.[id] ?? 0, s.bestPot?.[id] ?? 0],
      })),
    },
    highlights: s.biggest
      ? [
          {
            award: 'Biggest pot',
            playerIds: [s.biggest.player],
            text: `${chipText(s.biggest.amount)} chips${s.biggest.with ? ` with ${s.biggest.with}` : ''}`,
            value: s.biggest.amount,
          },
        ]
      : [],
    standings: s.players.map((id) => ({
      playerId: id,
      outcome: table
        ? table.standings.find((x) => x.playerId === id)!.outcome
        : winners.includes(id)
          ? winners.length > 1
            ? 'draw'
            : 'win'
          : 'loss',
      role: `${stacks[id] ?? 0} chips${(s.buyIns?.[id] ?? 0) > 0 ? `, bought back in${s.buyIns![id]! > 1 ? ` ${s.buyIns![id]} times` : ''}` : ''}`,
    })),
  };
}

export const poker: GameModule<
  PokerState,
  PokerAction,
  PokerPlayerView,
  PokerTableView,
  PokerOptions
> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: () => ({
    stack: '1000',
    blinds: '10/20',
    blindsDouble: 'Every 10 hands',
    length: '30 hands',
    turnTimer: 'Off',
    buyBack: 'No',
  }),

  setup({ playerIds, options, rng, now, purse }) {
    const o = parseOptions(options);
    const stacks = Object.fromEntries(
      playerIds.map((id) => [id, purse ? (purse[id] ?? 0) : o.stack]),
    );
    const base: PokerState = {
      startStack: o.stack,
      turnSecs: o.turnSecs,
      buyBackLimit: purse ? 0 : o.buyBackLimit,
      ...(purse ? { brought: stacks } : {}),
      buyBackUntil: o.buyBackUntil,
      buyIns: {},
      players: playerIds,
      stacks,
      sb: o.sb,
      bb: o.bb,
      doubleEvery: o.doubleEvery,
      handLimit: o.handLimit,
      hand: 0,
      phase: 'done',
      dealer: rng.pick(playerIds.filter((id) => stacks[id]! > 0)),
      sbSeat: null,
      bbSeat: playerIds[0]!,
      deck: [],
      hole: {},
      board: [],
      inHand: [],
      folded: [],
      allIn: [],
      bets: {},
      committed: {},
      currentBet: 0,
      minRaise: o.bb,
      acted: [],
      toAct: null,
      log: [],
      last: null,
      recap: [],
    };
    return stamp(null, startHand(base, rng), now);
  },

  casino: {
    least: (o) => parseOptions(o).bb,
    hides: ['stack', 'buyBack'],
    purse: (s) => {
      const inPlay = s.phase !== 'done' && s.phase !== 'over';
      return Object.fromEntries(
        s.players.map((id) => [
          id,
          (s.stacks[id] ?? 0) + (inPlay ? (s.committed[id] ?? 0) : 0) + (s.gift ?? 0),
        ]),
      );
    },
    // Chips can't join a hand that's being played, so they wait for the next deal.
    give: (s, amount) => ({
      ...s,
      brought: plus(s.brought ?? {}, amount),
      ...(s.phase === 'done' || s.phase === 'over'
        ? { stacks: plus(s.stacks, amount) }
        : { gift: (s.gift ?? 0) + amount }),
    }),
  },

  getPlayerView(s, playerId) {
    return { ...view(s), me: playerId, hole: s.hole[playerId] ?? [] };
  },

  getTableView: view,

  applyAction(s, playerId, action, rng, now) {
    return stamp(s, move(s, playerId, action, rng), now);
  },

  waitingOn: (s) => (s.toAct ? [s.toAct] : []),

  nextTimer(s) {
    if (s.phase === 'done' && s.dealAt) return { id: 'deal', at: s.dealAt };
    if (s.toAct && s.actBy) return { id: 'act', at: s.actBy };
    return null;
  },

  onTimer(s, id, rng, now) {
    if (id === 'deal' && s.phase === 'done') return stamp(s, startHand(s, rng), now);
    if (id === 'act' && s.toAct) {
      // Out of time: check if that's free, otherwise fold.
      const c = choices(view(s), s.toAct);
      return stamp(s, move(s, s.toAct, { type: c.canCheck ? 'check' : 'fold' }, rng), now);
    }
    return s;
  },

  getResult(s): GameResult | null {
    if (s.phase !== 'over') return null;
    const top = Math.max(...s.players.map((id) => s.stacks[id] ?? 0));
    const tied = s.players.filter((id) => (s.stacks[id] ?? 0) === top).length > 1;
    return resultFrom(
      s,
      s.stacks,
      s.players.filter((id) => (s.stacks[id] ?? 0) > 0).length === 1
        ? `Last one standing after ${s.hand} hands`
        : tied
          ? `A tie at ${top} chips after ${s.hand} hands`
          : `Most chips after ${s.hand} hands: ${top}`,
    );
  },

  /**
   * Ended early: the chip leader wins, ties share it. A hand in progress counts each player's
   * stack plus what they've put in the pot this hand, which is exactly their stack when the hand
   * began: a pot nobody has won yet shouldn't decide the game, and nobody's chips vanish into it.
   * Nothing is decided before the first hand is over.
   */
  partialResult(s): GameResult | null {
    if (s.phase === 'over') return poker.getResult(s);
    const inPlay = s.phase !== 'done';
    const played = inPlay ? s.hand - 1 : s.hand;
    if (played < 1) return null;
    const stacks = Object.fromEntries(
      s.players.map((id) => [id, (s.stacks[id] ?? 0) + (inPlay ? (s.committed[id] ?? 0) : 0)]),
    );
    const [top = 0, next = 0] = s.players.map((id) => stacks[id] ?? 0).sort((a, b) => b - a);
    const after = `after ${played} hand${played === 1 ? '' : 's'}`;
    return resultFrom(
      s,
      stacks,
      top === next
        ? `Level at ${chipText(top)} chips ${after}`
        : `Led ${chipText(top)} to ${chipText(next)} chips ${after}`,
    );
  },

  bot: ({ view, rng, level }) => botMove(view, rng, level),
};
