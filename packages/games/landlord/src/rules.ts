import {
  GameError,
  raceStory,
  type GameModule,
  type GameResult,
  type RecapEvent,
  type Rng,
  type StoryFact,
} from '@jackdaw/engine';
import { z } from 'zod';
import { chooseMove } from './bot';
import { fullDeck, shuffleDeck, sortHand, type CardCode } from './cards';
import { comboBeats, describeCombo, matchCombo, type Combo } from './combos';
import { meta } from './meta';

/**
 * Landlord (Dou Dizhu): 3-player climbing card game.
 * - 54 cards (3..2 + Small Joker + Big Joker); 17 dealt each, 3 in the kitty.
 * - Bidding: 1 / 2 / 3 or pass. Highest bidder becomes Landlord, reveals & takes the kitty, leads.
 * - All pass redeals (after 2 redeals the first bidder must bid at least 1).
 * - Bombs and the rocket double the stake; a spring (landlord wins with 0 farmer plays, or
 *   farmers win with only 1 landlord play) doubles it too.
 * - Strict hidden info: hands stay on the server except your own; kitty stays hidden until bid ends.
 */
const ALL_CARDS = new Set<string>(fullDeck());

export const optionsSchema = z.object({
  hands: z.enum(['3', '6', '9']).describe('Hands'),
});
export type LandlordOptions = z.infer<typeof optionsSchema>;

export const actionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('bid'),
    seq: z.number().int().min(0),
    amount: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  }),
  z.object({
    type: z.literal('play'),
    seq: z.number().int().min(0),
    cards: z.array(z.string().min(2).max(2)).min(1).max(20),
  }),
  z.object({
    type: z.literal('pass'),
    seq: z.number().int().min(0),
  }),
]);
export type LandlordAction = z.infer<typeof actionSchema>;

export interface PlayRecord {
  by: string;
  cards: CardCode[];
  combo: Combo;
}

export interface HandSummary {
  handNumber: number;
  landlord: string;
  landlordWon: boolean;
  bid: 1 | 2 | 3;
  bombs: number;
  rocket: boolean;
  spring: boolean;
  stake: number;
  deltas: Record<string, number>;
  scoresAfter: Record<string, number>;
  remaining: Record<string, number>;
}

export interface BidEntry {
  by: string;
  amount: 0 | 1 | 2 | 3;
}

export interface LandlordState {
  ids: string[];
  options: LandlordOptions;
  /** 1-based current hand number. */
  handNumber: number;
  totalHands: number;
  phase: 'bid' | 'play' | 'over';
  /** Index into `ids` of the first bidder for this hand. */
  firstBidder: number;
  /** Number of all-pass redeals on the current hand (at 2, first bidder must bid 1+). */
  redeals: number;
  turn: string;
  /** Monotonic action counter to reject duplicate/stale submissions. */
  seq: number;
  /** Private: only each player ever sees their own hand. */
  hands: Record<string, CardCode[]>;
  /** Private during bidding; revealed to all once the landlord is chosen. */
  kitty: CardCode[];
  bids: BidEntry[];
  highBid: 0 | 1 | 2 | 3;
  highBidder: string | null;
  landlord: string | null;
  /** Last non-pass play currently to beat (null at start of a fresh lead). */
  lastPlay: PlayRecord | null;
  /** Recent table actions shown at each seat (cleared when a fresh trick starts). */
  trickActions: Record<
    string,
    { kind: 'play'; cards: CardCode[]; combo: Combo } | { kind: 'pass' }
  >;
  /** Consecutive passes since `lastPlay`. Two passes clears the table. */
  passes: number;
  /** Number of times bombs/rocket were played in the current hand. */
  bombsThisHand: number;
  rocketThisHand: boolean;
  /** Play counts per player in the current hand (used for spring detection). */
  playCounts: Record<string, number>;
  /** Cumulative scores carried across hands. */
  scores: Record<string, number>;
  /** Completed hand summaries. */
  history: HandSummary[];
}

export interface LandlordTableView {
  ids: string[];
  handNumber: number;
  totalHands: number;
  phase: 'bid' | 'play' | 'over';
  firstBidder: number;
  redeals: number;
  turn: string;
  seq: number;
  counts: Record<string, number>;
  /** Empty while bidding; the 3 revealed kitty cards during play. */
  kitty: CardCode[];
  bids: BidEntry[];
  highBid: 0 | 1 | 2 | 3;
  highBidder: string | null;
  landlord: string | null;
  lastPlay: PlayRecord | null;
  trickActions: Record<
    string,
    { kind: 'play'; cards: CardCode[]; combo: Combo } | { kind: 'pass' }
  >;
  passes: number;
  bombsThisHand: number;
  rocketThisHand: boolean;
  stake: number;
  scores: Record<string, number>;
  history: HandSummary[];
  lastHand: HandSummary | null;
}

export interface LandlordPlayerView extends LandlordTableView {
  me: string;
  hand: CardCode[];
}

export interface LandlordReveal {
  ids: string[];
  scores: Record<string, number>;
  history: HandSummary[];
}

function currentStake(
  s: Pick<LandlordState, 'highBid' | 'bombsThisHand' | 'rocketThisHand'>,
): number {
  const base = Math.max(1, s.highBid);
  const doubles = s.bombsThisHand + (s.rocketThisHand ? 1 : 0);
  return base * 2 ** doubles;
}

function dealHand(
  ids: string[],
  firstBidder: number,
  redeals: number,
  rng: Rng,
): { hands: Record<string, CardCode[]>; kitty: CardCode[]; turn: string } {
  const cards = shuffleDeck(rng);
  const hands: Record<string, CardCode[]> = {};
  ids.forEach((id, i) => {
    hands[id] = sortHand(cards.slice(i * 17, (i + 1) * 17));
  });
  const kitty = sortHand(cards.slice(51, 54));
  return { hands, kitty, turn: ids[firstBidder]! };
}

function tableView(s: LandlordState): LandlordTableView {
  return {
    ids: s.ids,
    handNumber: s.handNumber,
    totalHands: s.totalHands,
    phase: s.phase,
    firstBidder: s.firstBidder,
    redeals: s.redeals,
    turn: s.turn,
    seq: s.seq,
    counts: Object.fromEntries(s.ids.map((id) => [id, s.hands[id]!.length])),
    kitty: s.phase === 'bid' ? [] : [...s.kitty],
    bids: [...s.bids],
    highBid: s.highBid,
    highBidder: s.highBidder,
    landlord: s.landlord,
    lastPlay: s.lastPlay ? { ...s.lastPlay, cards: [...s.lastPlay.cards] } : null,
    trickActions: Object.fromEntries(
      Object.entries(s.trickActions).map(([k, v]) =>
        v.kind === 'play' ? [k, { kind: 'play', cards: [...v.cards], combo: v.combo }] : [k, v],
      ),
    ),
    passes: s.passes,
    bombsThisHand: s.bombsThisHand,
    rocketThisHand: s.rocketThisHand,
    stake: currentStake(s),
    scores: { ...s.scores },
    history: [...s.history],
    lastHand: s.history.at(-1) ?? null,
  };
}

function playerView(s: LandlordState, me: string): LandlordPlayerView {
  return {
    ...tableView(s),
    me,
    hand: sortHand(s.hands[me] ?? []),
  };
}

function assignLandlord(s: LandlordState, landlordId: string, bid: 1 | 2 | 3): LandlordState {
  const hands = Object.fromEntries(s.ids.map((id) => [id, [...s.hands[id]!]]));
  hands[landlordId] = sortHand([...hands[landlordId]!, ...s.kitty]);
  return {
    ...s,
    phase: 'play',
    landlord: landlordId,
    highBid: bid,
    highBidder: landlordId,
    turn: landlordId,
    hands,
    lastPlay: null,
    trickActions: {},
    passes: 0,
    bombsThisHand: 0,
    rocketThisHand: false,
    playCounts: Object.fromEntries(s.ids.map((id) => [id, 0])),
    seq: s.seq + 1,
  };
}

function nextId(ids: string[], id: string): string {
  return ids[(ids.indexOf(id) + 1) % ids.length]!;
}

function signed(n: number): string {
  return n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0';
}

function finishHand(s: LandlordState, winnerId: string, rng: Rng): LandlordState {
  const landlordId = s.landlord!;
  const landlordWon = winnerId === landlordId;
  const farmers = s.ids.filter((id) => id !== landlordId);
  const farmerPlays = farmers.reduce((sum, id) => sum + (s.playCounts[id] ?? 0), 0);
  const landlordPlays = s.playCounts[landlordId] ?? 0;

  const spring = landlordWon ? farmerPlays === 0 : landlordPlays === 1;
  const bid = Math.max(1, s.highBid) as 1 | 2 | 3;
  const doubles = s.bombsThisHand + (s.rocketThisHand ? 1 : 0) + (spring ? 1 : 0);
  const stake = bid * 2 ** doubles;

  const deltas: Record<string, number> = {};
  const scores: Record<string, number> = {};
  for (const id of s.ids) {
    const d =
      id === landlordId ? (landlordWon ? 2 * stake : -2 * stake) : landlordWon ? -stake : stake;
    deltas[id] = d;
    scores[id] = s.scores[id]! + d;
  }

  const summary: HandSummary = {
    handNumber: s.handNumber,
    landlord: landlordId,
    landlordWon,
    bid,
    bombs: s.bombsThisHand,
    rocket: s.rocketThisHand,
    spring,
    stake,
    deltas,
    scoresAfter: scores,
    remaining: Object.fromEntries(s.ids.map((id) => [id, s.hands[id]!.length])),
  };
  const history = [...s.history, summary];

  if (s.handNumber >= s.totalHands) {
    return {
      ...s,
      scores,
      history,
      phase: 'over',
      seq: s.seq + 1,
    };
  }

  // Rotate starting bidder each hand.
  const firstBidder = (s.firstBidder + 1) % s.ids.length;
  const dealt = dealHand(s.ids, firstBidder, 0, rng);
  return {
    ...s,
    handNumber: s.handNumber + 1,
    phase: 'bid',
    firstBidder,
    redeals: 0,
    turn: dealt.turn,
    seq: s.seq + 1,
    hands: dealt.hands,
    kitty: dealt.kitty,
    bids: [],
    highBid: 0,
    highBidder: null,
    landlord: null,
    lastPlay: null,
    trickActions: {},
    passes: 0,
    bombsThisHand: 0,
    rocketThisHand: false,
    playCounts: Object.fromEntries(s.ids.map((id) => [id, 0])),
    scores,
    history,
  };
}

function buildResult(s: LandlordState): GameResult | null {
  if (!s.history.length) return null;
  const order = [...s.ids].sort((a, b) => s.scores[b]! - s.scores[a]!);
  const top = s.scores[order[0]!]!;
  const winners = s.ids.filter((id) => s.scores[id] === top);

  const series = s.ids.map((playerId) => ({
    playerId,
    points: [0, ...s.history.map((h) => h.scoresAfter[playerId]!)],
  }));
  const race = raceStory({
    series,
    winners,
    step: 'hand',
    title: 'Score',
    unit: ' pts',
  });

  const landlordWins: Record<string, number> = Object.fromEntries(s.ids.map((id) => [id, 0]));
  const landlordPlayed: Record<string, number> = Object.fromEntries(s.ids.map((id) => [id, 0]));
  const bombsTotal = s.history.reduce((sum, h) => sum + h.bombs + (h.rocket ? 1 : 0), 0);
  const springs = s.history.filter((h) => h.spring);

  for (const h of s.history) {
    landlordPlayed[h.landlord] = (landlordPlayed[h.landlord] ?? 0) + 1;
    if (h.landlordWon) landlordWins[h.landlord] = (landlordWins[h.landlord] ?? 0) + 1;
  }

  const facts: StoryFact[] = [];
  const biggest = s.history.reduce((best, h) => (h.stake > best.stake ? h : best), s.history[0]!);
  facts.push({
    label: 'Highest stake',
    text: `Hand ${biggest.handNumber} played for ${biggest.stake} per farmer${biggest.spring ? ' with a spring' : ''}.`,
    playerIds: [biggest.landlord],
    tone: biggest.landlordWon ? 'good' : 'bad',
  });
  if (bombsTotal > 0) {
    facts.push({
      label: 'Bombs and rockets',
      text: `${bombsTotal} played across ${s.history.length} hands.`,
    });
  }
  if (springs.length > 0) {
    facts.push({
      label: 'Springs',
      text: `${springs.length} spring${springs.length === 1 ? '' : 's'} doubled the pot.`,
      playerIds: springs.map((h) => h.landlord),
      tone: 'good',
    });
  }

  const recap: RecapEvent[] = s.history.map((h) => ({
    round: h.handNumber,
    actor: h.landlord,
    text: h.landlordWon
      ? `{${h.landlord}} held the estate as landlord (bid ${h.bid})${h.spring ? ' — spring!' : ''}`
      : `The farmers toppled {${h.landlord}} (bid ${h.bid})${h.spring ? ' — spring!' : ''}`,
    tag: `${signed(h.deltas[h.landlord]!)}`,
    tone: h.landlordWon ? 'good' : 'bad',
    ...(h.spring || h.stake >= 4 ? { key: true } : {}),
  }));

  return {
    // Everybody level is a draw, not a win they all share.
    winners: winners.length === s.ids.length ? [] : winners,
    summary:
      winners.length > 1
        ? `Tied at ${signed(top)}`
        : `${signed(top)} to ${signed(s.scores[order[1]!]!)}`,
    reveal: {
      ids: s.ids,
      scores: { ...s.scores },
      history: [...s.history],
    } satisfies LandlordReveal,
    roundName: 'Hand',
    recap,
    standings: s.ids.map((playerId) => ({
      playerId,
      outcome:
        winners.length === s.ids.length ? 'draw' : winners.includes(playerId) ? 'win' : 'loss',
    })),
    stats: {
      columns: ['Score', 'As landlord', 'Landlord wins'],
      rows: order.map((id) => ({
        playerId: id,
        values: [s.scores[id]!, landlordPlayed[id]!, landlordWins[id]!],
      })),
    },
    story: {
      headlines: race.headlines.slice(0, 4),
      charts: [race.chart],
      facts: [...facts, ...race.facts].slice(0, 6),
    },
    highlights:
      biggest.stake >= 2
        ? [
            {
              award: 'Biggest pot',
              playerIds: [biggest.landlord],
              text: `Hand ${biggest.handNumber} at ×${biggest.stake}`,
              value: biggest.stake,
            },
          ]
        : [],
  };
}

export const landlord: GameModule<
  LandlordState,
  LandlordAction,
  LandlordPlayerView,
  LandlordTableView,
  LandlordOptions
> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: () => ({ hands: '3' }),

  setup({ playerIds, options, rng }) {
    if (playerIds.length !== 3) {
      throw new GameError('BAD_PLAYER_COUNT', 'Landlord requires exactly 3 players.');
    }
    const firstBidder = rng.int(3);
    const dealt = dealHand(playerIds, firstBidder, 0, rng);
    return {
      ids: [...playerIds],
      options,
      handNumber: 1,
      totalHands: Number(options.hands),
      phase: 'bid',
      firstBidder,
      redeals: 0,
      turn: dealt.turn,
      seq: 0,
      hands: dealt.hands,
      kitty: dealt.kitty,
      bids: [],
      highBid: 0,
      highBidder: null,
      landlord: null,
      lastPlay: null,
      trickActions: {},
      passes: 0,
      bombsThisHand: 0,
      rocketThisHand: false,
      playCounts: Object.fromEntries(playerIds.map((id) => [id, 0])),
      scores: Object.fromEntries(playerIds.map((id) => [id, 0])),
      history: [],
    };
  },

  getPlayerView: playerView,
  getTableView: tableView,

  applyAction(s, id, action, rng) {
    if (s.phase === 'over') throw new GameError('GAME_OVER', 'This game is over.');
    if (id !== s.turn) throw new GameError('NOT_YOUR_TURN', "It isn't your turn.");
    if (action.seq !== s.seq) throw new GameError('STALE', 'That turn already happened.');

    if (action.type === 'bid') {
      if (s.phase !== 'bid') throw new GameError('WRONG_PHASE', 'Bidding is closed.');
      const forced = s.redeals >= 2 && s.ids[s.firstBidder] === id && s.highBid === 0;
      if (action.amount === 0 && forced) {
        throw new GameError('MUST_BID', 'After two redeals, the first bidder must take it.');
      }
      if (action.amount > 0 && action.amount <= s.highBid) {
        throw new GameError('BID_TOO_LOW', `Bid higher than ${s.highBid}, or pass.`);
      }

      const bids: BidEntry[] = [...s.bids, { by: id, amount: action.amount }];
      const highBid = (action.amount > s.highBid ? action.amount : s.highBid) as 0 | 1 | 2 | 3;
      const highBidder = action.amount > s.highBid ? id : s.highBidder;

      // Bidding 3 wins immediately.
      if (action.amount === 3) {
        return assignLandlord({ ...s, bids, highBid: 3, highBidder: id }, id, 3);
      }

      // All three players have bid.
      if (bids.length >= 3) {
        if (highBid > 0 && highBidder) {
          return assignLandlord(
            { ...s, bids, highBid, highBidder },
            highBidder,
            highBid as 1 | 2 | 3,
          );
        }
        // All passed -> redeal.
        const redeals = s.redeals + 1;
        const dealt = dealHand(s.ids, s.firstBidder, redeals, rng);
        return {
          ...s,
          redeals,
          turn: dealt.turn,
          seq: s.seq + 1,
          hands: dealt.hands,
          kitty: dealt.kitty,
          bids: [],
          highBid: 0,
          highBidder: null,
        };
      }

      return {
        ...s,
        bids,
        highBid,
        highBidder,
        turn: nextId(s.ids, id),
        seq: s.seq + 1,
      };
    }

    if (s.phase !== 'play') throw new GameError('WRONG_PHASE', 'Bidding is still open.');

    if (action.type === 'pass') {
      if (!s.lastPlay) throw new GameError('MUST_LEAD', 'You lead this trick — you cannot pass.');
      const passes = s.passes + 1;
      if (passes >= 2) {
        // Two passes clears the table; whoever played last leads again.
        return {
          ...s,
          turn: s.lastPlay.by,
          lastPlay: null,
          trickActions: {},
          passes: 0,
          seq: s.seq + 1,
        };
      }
      return {
        ...s,
        turn: nextId(s.ids, id),
        trickActions: { ...s.trickActions, [id]: { kind: 'pass' } },
        passes,
        seq: s.seq + 1,
      };
    }

    // Play cards
    const chosen = action.cards as CardCode[];
    if (new Set(chosen).size !== chosen.length) {
      throw new GameError('DUPLICATE_CARD', 'Duplicate cards in play.');
    }
    const owned = new Set(s.hands[id]!);
    for (const c of chosen) {
      if (!ALL_CARDS.has(c) || !owned.has(c)) {
        throw new GameError('CARD_NOT_HELD', 'You do not hold those cards.');
      }
    }

    const combo = matchCombo(chosen, s.lastPlay?.combo ?? null);
    if (!combo) throw new GameError('INVALID_COMBO', 'Those cards are not a valid combination.');
    if (s.lastPlay && !comboBeats(combo, s.lastPlay.combo)) {
      throw new GameError(
        'DOES_NOT_BEAT',
        `That does not beat ${describeCombo(s.lastPlay.combo)}.`,
      );
    }

    const playedSet = new Set(chosen);
    const remaining = s.hands[id]!.filter((c) => !playedSet.has(c));
    const hands = { ...s.hands, [id]: sortHand(remaining) };
    const sortedPlay = sortHand(chosen);
    const playCounts = { ...s.playCounts, [id]: (s.playCounts[id] ?? 0) + 1 };
    const bombsThisHand = s.bombsThisHand + (combo.kind === 'bomb' ? 1 : 0);
    const rocketThisHand = s.rocketThisHand || combo.kind === 'rocket';

    const updated: LandlordState = {
      ...s,
      hands,
      lastPlay: { by: id, cards: sortedPlay, combo },
      trickActions: s.lastPlay
        ? { ...s.trickActions, [id]: { kind: 'play', cards: sortedPlay, combo } }
        : { [id]: { kind: 'play', cards: sortedPlay, combo } },
      passes: 0,
      bombsThisHand,
      rocketThisHand,
      playCounts,
    };

    if (remaining.length === 0) {
      return finishHand(updated, id, rng);
    }

    return {
      ...updated,
      turn: nextId(s.ids, id),
      seq: s.seq + 1,
    };
  },

  waitingOn: (s) => (s.phase === 'over' ? [] : [s.turn]),

  announce(prev, next) {
    if (!prev) return [];
    const lines: string[] = [];
    if (prev.phase === 'bid' && next.phase === 'play' && next.landlord) {
      lines.push(`{${next.landlord}} became the landlord for ${next.highBid}.`);
    } else if (next.history.length > prev.history.length) {
      const h = next.history.at(-1)!;
      lines.push(
        h.landlordWon
          ? `{${h.landlord}} won hand ${h.handNumber}${h.spring ? ' with a spring' : ''}!`
          : `The farmers won hand ${h.handNumber}${h.spring ? ' with a spring' : ''}!`,
      );
    } else if (next.lastPlay && next.lastPlay !== prev.lastPlay) {
      if (next.lastPlay.combo.kind === 'rocket') {
        lines.push(`{${next.lastPlay.by}} played a rocket! Stake doubled.`);
      } else if (next.lastPlay.combo.kind === 'bomb') {
        lines.push(`{${next.lastPlay.by}} dropped a bomb! Stake doubled.`);
      }
    }
    return lines;
  },

  getResult: (s) => (s.phase === 'over' ? buildResult(s) : null),
  partialResult: buildResult,

  botDelayMs: 1100,
  bot: ({ view, playerId, level, rng }) => chooseMove(view, playerId, level, rng),
};
