import {
  buildStory,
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
import { isWinningHand, type WinDecomposition } from './coach';
import { computePayout, scoreWinningHand, type ScoreLine, pointsText, wonPoints } from './scoring';
import {
  countsFromTiles,
  NUM_KINDS,
  possibleChows,
  runLabel,
  shuffleWall,
  sortTiles,
  tileKind,
  tileName,
  TOTAL_TILES,
  WIND_NAMES,
  wildKind,
  type MeldData,
  type TileId,
  type TileKind,
  type WindIndex,
} from './tiles';
import { meta } from './meta';

/**
 * Simplified four-player Hong Kong Mahjong.
 * - 136 tiles, no flowers. Counter-clockwise turns (seat 0 -> 1 -> 2 -> 3).
 * - East starts with 14 tiles, others with 13.
 * - Win: 4 sets + 1 pair, seven pairs, or thirteen orphans. No minimum points required.
 * - Claims: win > pung/kong > chow (chow only from the player before you).
 * - Concealed kong, added kong, robbing the kong, replacement tiles, exhausted wall = draw.
 * - Strict hidden info: other hands, concealed kongs' tiles, wall order, and WHO can claim
 *   or has already answered during a claim window are strictly server-only.
 */

export const optionsSchema = z.object({
  length: z.enum(['one', 'east']).describe('Length'),
  claimSeconds: z.enum(['8', '15', '0']).describe('Claim time'),
  wildTile: z.enum(['off', 'on']).default('off').describe('Wild tile'),
  westernNumbers: z.enum(['on', 'off']).describe('Western numbers on tiles'),
});
export type MahjongOptions = z.input<typeof optionsSchema>;

export const actionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('discard'),
    seq: z.number().int().min(0),
    tile: z
      .number()
      .int()
      .min(0)
      .max(TOTAL_TILES - 1),
  }),
  z.object({
    type: z.literal('selfWin'),
    seq: z.number().int().min(0),
  }),
  z.object({
    type: z.literal('concealedKong'),
    seq: z.number().int().min(0),
    kind: z
      .number()
      .int()
      .min(0)
      .max(NUM_KINDS - 1),
  }),
  z.object({
    type: z.literal('addedKong'),
    seq: z.number().int().min(0),
    kind: z
      .number()
      .int()
      .min(0)
      .max(NUM_KINDS - 1),
  }),
  z.object({
    type: z.literal('claim'),
    seq: z.number().int().min(0),
    claim: z.enum(['win', 'kong', 'pung', 'chow']),
    chowKinds: z
      .array(
        z
          .number()
          .int()
          .min(0)
          .max(NUM_KINDS - 1),
      )
      .length(3)
      .optional(),
  }),
  z.object({
    type: z.literal('pass'),
    seq: z.number().int().min(0),
  }),
  z.object({
    type: z.literal('nextHand'),
    seq: z.number().int().min(0),
  }),
]);
export type MahjongAction = z.infer<typeof actionSchema>;

export interface ClaimOption {
  kind: 'win' | 'kong' | 'pung' | 'chow';
  chowKinds?: [TileKind, TileKind, TileKind];
}

interface PendingAnswer {
  action: 'pass' | 'claim';
  claim?: 'win' | 'kong' | 'pung' | 'chow';
  chowKinds?: [TileKind, TileKind, TileKind];
}

interface ServerClaimWindow {
  kind: 'discard' | 'rob';
  tile: TileId;
  from: string;
  fromSeat: number;
  deadline: number | null;
  /** True if this discard was right after the last wall tile was drawn. */
  lastTile: boolean;
  /** Server-only: legal claims keyed by playerId. Only players with >= 1 option are present. */
  eligible: Record<string, ClaimOption[]>;
  /** Server-only: answers received so far. */
  answers: Record<string, PendingAnswer>;
}

export interface HandResultSummary {
  indicator?: TileId;
  handNumber: number;
  roundWind: WindIndex;
  dealer: string;
  draw: boolean;
  winner: string | null;
  from: string | null;
  selfDrawn: boolean;
  robbedKong: boolean;
  winningTile: TileId | null;
  points: number;
  rawPoints: number;
  capped: boolean;
  base: number;
  lines: ScoreLine[];
  decomposition: WinDecomposition | null;
  /** All players' final hands and melds (fully revealed at end of hand). */
  hands: Record<string, TileId[]>;
  melds: Record<string, MeldData[]>;
  deltas: Record<string, number>;
  scoresAfter: Record<string, number>;
  dealerStayed: boolean;
  reason: string;
}

export interface LastDiscardInfo {
  by: string;
  tile: TileId;
}

export interface MahjongState {
  ids: string[];
  options: MahjongOptions;
  indicator?: TileId;
  phase: 'play' | 'claim' | 'handEnd' | 'over';
  handNumber: number;
  dealerSeat: number;
  dealerPasses: number;
  roundWind: WindIndex;
  turnSeat: number;
  seq: number;
  /** Server-only shuffled wall of 136 tiles. */
  wall: TileId[];
  /** Next index to draw from the front of the wall. */
  drawIndex: number;
  /** Next index to draw from the tail of the wall (replacement tiles). */
  tailIndex: number;
  /** Server-only private hands. */
  hands: Record<string, TileId[]>;
  /** Melds per player (concealed kong tiles kept here; masked in public/opponent views). */
  melds: Record<string, MeldData[]>;
  /** Public discards per player in order played. */
  discards: Record<string, TileId[]>;
  lastDiscard: LastDiscardInfo | null;
  /** Tile just drawn by the current player (null after claiming a pung/chow). */
  justDrawn: TileId | null;
  /** True if the current player's just-drawn tile came from the wall tail (kong replacement). */
  drawnFromTail: boolean;
  /** True if the current player's just-drawn tile was the last tile in the wall. */
  drawnLastTile: boolean;
  /** Server-only claim window state. */
  claim: ServerClaimWindow | null;
  /** Deadline for advancing out of `handEnd` in East round mode. */
  handEndDeadline: number | null;
  scores: Record<string, number>;
  scoreHistory: Record<string, number>[];
  history: HandResultSummary[];
  recap: RecapEvent[];
}

export interface PublicClaimWindow {
  open: true;
  kind: 'discard' | 'rob';
  tile: TileId;
  from: string;
  deadline: number | null;
}

export interface MahjongTableView {
  ids: string[];
  options: MahjongOptions;
  indicator?: TileId;
  phase: 'play' | 'claim' | 'handEnd' | 'over';
  handNumber: number;
  dealerSeat: number;
  dealerPasses: number;
  roundWind: WindIndex;
  turn: string;
  seq: number;
  wallLeft: number;
  wallFrontDrawn: number;
  wallTailDrawn: number;
  handCounts: Record<string, number>;
  /** Public melds: concealed kongs have empty `tiles` and `kinds`. */
  melds: Record<string, MeldData[]>;
  discards: Record<string, TileId[]>;
  lastDiscard: LastDiscardInfo | null;
  /** Public claim window: never reveals who can claim or who has answered. */
  claim: PublicClaimWindow | null;
  handEndDeadline: number | null;
  scores: Record<string, number>;
  history: HandResultSummary[];
  lastHand: HandResultSummary | null;
}

export interface MahjongPlayerView extends MahjongTableView {
  me: string;
  hand: TileId[];
  /** Own melds with concealed kong tiles revealed to their owner only. */
  myMelds: MeldData[];
  justDrawn: TileId | null;
  canSelfWin: boolean;
  canConcealedKongs: TileKind[];
  canAddedKongs: TileKind[];
  /** Legal claims `me` can make right now (empty if none or already answered). */
  myClaims: ClaimOption[];
  myClaimAnswered: boolean;
}

export interface MahjongReveal {
  ids: string[];
  options: MahjongOptions;
  scores: Record<string, number>;
  history: HandResultSummary[];
  lastHand: HandResultSummary | null;
}

export function seatWindOf(seat: number, dealerSeat: number): WindIndex {
  return ((seat - dealerSeat + 4) % 4) as WindIndex;
}

function nextSeat(seat: number): number {
  return (seat + 1) % 4;
}

function wallRemaining(s: Pick<MahjongState, 'drawIndex' | 'tailIndex'>): number {
  return Math.max(0, s.tailIndex - s.drawIndex + 1);
}

function maskMelds(melds: readonly MeldData[]): MeldData[] {
  return melds.map((m) =>
    m.kind === 'kong-concealed'
      ? { kind: 'kong-concealed', tiles: [], kinds: [], concealed: true }
      : { ...m, tiles: [...m.tiles], kinds: [...m.kinds] },
  );
}

function signed(n: number): string {
  return n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0';
}

function claimTimeMs(options: MahjongOptions): number | null {
  const sec = Number(options.claimSeconds);
  return sec > 0 ? sec * 1000 : null;
}

function dealNewHand(
  ids: string[],
  options: MahjongOptions,
  dealerSeat: number,
  dealerPasses: number,
  roundWind: WindIndex,
  handNumber: number,
  scores: Record<string, number>,
  scoreHistory: Record<string, number>[],
  history: HandResultSummary[],
  recap: RecapEvent[],
  seq: number,
  rng: Rng,
): MahjongState {
  const wall = shuffleWall(rng);
  const hands: Record<string, TileId[]> = {};
  const melds: Record<string, MeldData[]> = {};
  const discards: Record<string, TileId[]> = {};
  let idx = 0;

  for (let i = 0; i < 4; i++) {
    const id = ids[i]!;
    const count = i === dealerSeat ? 14 : 13;
    hands[id] = sortTiles(wall.slice(idx, idx + count));
    melds[id] = [];
    discards[id] = [];
    idx += count;
  }

  return {
    ids,
    options,
    phase: 'play',
    handNumber,
    dealerSeat,
    dealerPasses,
    roundWind,
    turnSeat: dealerSeat,
    seq,
    wall,
    drawIndex: idx,
    tailIndex: TOTAL_TILES - 1 - Number(options.wildTile === 'on'),
    ...(options.wildTile === 'on' ? { indicator: wall[TOTAL_TILES - 1]! } : {}),
    hands,
    melds,
    discards,
    lastDiscard: null,
    justDrawn: hands[ids[dealerSeat]!]!.at(-1) ?? null,
    drawnFromTail: false,
    drawnLastTile: false,
    claim: null,
    handEndDeadline: null,
    scores: { ...scores },
    scoreHistory: [...scoreHistory],
    history: [...history],
    recap: [
      ...recap,
      {
        round: handNumber,
        actor: ids[dealerSeat],
        text: `Hand ${handNumber}: {${ids[dealerSeat]}} deals as ${WIND_NAMES[0]} wind.`,
      },
    ],
  };
}

/** Find concealed kong tile kinds currently available in `hand`. */
export function availableConcealedKongs(
  hand: readonly TileId[],
  canDraw: boolean,
  wild?: TileKind,
): TileKind[] {
  if (!canDraw) return [];
  const counts = countsFromTiles(hand);
  const out: TileKind[] = [];
  for (let k = 0; k < NUM_KINDS; k++) {
    if (k !== wild && counts[k]! === 4) out.push(k);
  }
  return out;
}

/** Find added kong tile kinds (tile in hand matching an exposed pung meld). */
export function availableAddedKongs(
  hand: readonly TileId[],
  melds: readonly MeldData[],
  canDraw: boolean,
  wild?: TileKind,
): TileKind[] {
  if (!canDraw) return [];
  const counts = countsFromTiles(hand);
  const out: TileKind[] = [];
  for (const m of melds) {
    if (m.kind === 'pung' && m.kinds.length === 3) {
      const k = m.kinds[0]!;
      if (k !== wild && counts[k]! >= 1 && !out.includes(k)) out.push(k);
    }
  }
  return out;
}

/** Compute eligible claim options for all non-discarder seats. */
function computeEligibleClaims(
  s: MahjongState,
  tile: TileId,
  fromSeat: number,
  kind: 'discard' | 'rob',
): Record<string, ClaimOption[]> {
  const k = tileKind(tile);
  const eligible: Record<string, ClaimOption[]> = {};
  const wild = wildKind(s.indicator);
  // A discarded wild is dead. Only natural tiles can be added to a kong.
  if (k === wild) return eligible;
  const canDrawForKong = wallRemaining(s) > 0;
  const chowSeat = nextSeat(fromSeat);

  for (let seat = 0; seat < 4; seat++) {
    if (seat === fromSeat) continue;
    const id = s.ids[seat]!;
    const hand = s.hands[id]!;
    const melds = s.melds[id]!;
    const counts = countsFromTiles(hand);
    const options: ClaimOption[] = [];

    // Win check (allowed for both discard and robbing the kong)
    const testCounts = [...counts];
    testCounts[k]! += 1;
    if (isWinningHand(testCounts, melds.length, wild)) {
      options.push({ kind: 'win' });
    }

    if (kind === 'discard') {
      // Exposed kong (3 in hand + discard, needs a replacement tile in the wall)
      if (counts[k]! === 3 && canDrawForKong) {
        options.push({ kind: 'kong' });
      }
      // Pung (2+ in hand + discard)
      if (counts[k]! >= 2) {
        options.push({ kind: 'pung' });
      }
      // Chow (only from the player right before you in counter-clockwise order)
      if (seat === chowSeat) {
        const chows = possibleChows(counts, k);
        for (const seq of chows) {
          if (wild !== undefined && seq.includes(wild)) continue;
          options.push({ kind: 'chow', chowKinds: [seq[0]!, seq[1]!, seq[2]!] });
        }
      }
    }

    if (options.length > 0) {
      eligible[id] = options;
    }
  }

  return eligible;
}

function finishHandWithOutcome(
  s: MahjongState,
  summary: Omit<HandResultSummary, 'dealerStayed' | 'scoresAfter'>,
  dealerStayed: boolean,
  now: number,
): MahjongState {
  const scores = { ...s.scores };
  for (const id of s.ids) {
    scores[id] = (scores[id] ?? 0) + (summary.deltas[id] ?? 0);
  }
  const fullSummary: HandResultSummary = {
    ...summary,
    ...(s.indicator === undefined ? {} : { indicator: s.indicator }),
    scoresAfter: { ...scores },
    dealerStayed,
  };
  const history = [...s.history, fullSummary];
  const scoreHistory = [...s.scoreHistory, { ...scores }];

  const recapLine: RecapEvent = fullSummary.draw
    ? {
        round: fullSummary.handNumber,
        text: `Hand ${fullSummary.handNumber} ended in a draw (wall exhausted).`,
        tag: 'Draw',
        key: true,
      }
    : {
        round: fullSummary.handNumber,
        actor: fullSummary.winner!,
        text: fullSummary.selfDrawn
          ? `{${fullSummary.winner}} drew the winning tile.`
          : `{${fullSummary.winner}} won with a tile from {${fullSummary.from}}${fullSummary.robbedKong ? ' (robbing the four of a kind)' : ''}.`,
        tag: signed(fullSummary.deltas[fullSummary.winner!] ?? 0),
        tone: 'good',
        key: true,
      };

  const nextDealerPasses = dealerStayed ? s.dealerPasses : s.dealerPasses + 1;
  const matchOver = s.options.length === 'one' || nextDealerPasses >= 4;

  return {
    ...s,
    phase: matchOver ? 'over' : 'handEnd',
    scores,
    scoreHistory,
    history,
    recap: [...s.recap, recapLine],
    claim: null,
    handEndDeadline: matchOver ? null : now + 60_000,
    seq: s.seq + 1,
  };
}

function advanceTurnDraw(
  s: MahjongState,
  seat: number,
  fromTail: boolean,
  now: number,
): MahjongState {
  const left = wallRemaining(s);
  if (left <= 0) {
    // Exhausted wall = draw; dealer stays.
    const handsCopy = Object.fromEntries(s.ids.map((id) => [id, sortTiles(s.hands[id]!)]));
    const meldsCopy = Object.fromEntries(
      s.ids.map((id) => [
        id,
        s.melds[id]!.map((m) => ({ ...m, tiles: [...m.tiles], kinds: [...m.kinds] })),
      ]),
    );
    const deltas = Object.fromEntries(s.ids.map((id) => [id, 0]));
    return finishHandWithOutcome(
      s,
      {
        handNumber: s.handNumber,
        roundWind: s.roundWind,
        dealer: s.ids[s.dealerSeat]!,
        draw: true,
        winner: null,
        from: null,
        selfDrawn: false,
        robbedKong: false,
        winningTile: null,
        points: 0,
        rawPoints: 0,
        capped: false,
        base: 0,
        lines: [],
        decomposition: null,
        hands: handsCopy,
        melds: meldsCopy,
        deltas,
        reason: 'The wall ran out, so nobody wins.',
      },
      true,
      now,
    );
  }

  let drawIndex = s.drawIndex;
  let tailIndex = s.tailIndex;
  const drawn = fromTail ? s.wall[tailIndex--]! : s.wall[drawIndex++]!;
  const id = s.ids[seat]!;
  const hands = {
    ...s.hands,
    [id]: sortTiles([...s.hands[id]!, drawn]),
  };
  const drawnLastTile = tailIndex - drawIndex + 1 === 0;

  return {
    ...s,
    phase: 'play',
    turnSeat: seat,
    drawIndex,
    tailIndex,
    hands,
    justDrawn: drawn,
    drawnFromTail: fromTail,
    drawnLastTile,
    claim: null,
    seq: s.seq + 1,
  };
}

function finalizeAddedKong(
  s: MahjongState,
  fromSeat: number,
  tile: TileId,
  now: number,
): MahjongState {
  const fromId = s.ids[fromSeat]!;
  const k = tileKind(tile);
  const hand = [...s.hands[fromId]!];
  const idx = hand.indexOf(tile);
  if (idx !== -1) hand.splice(idx, 1);
  const melds = s.melds[fromId]!.map((m) =>
    m.kind === 'pung' && m.kinds[0] === k
      ? {
          kind: 'kong' as const,
          tiles: sortTiles([...m.tiles, tile]),
          kinds: [k, k, k, k],
          concealed: false,
          from: m.from,
        }
      : m,
  );
  const updated: MahjongState = {
    ...s,
    hands: { ...s.hands, [fromId]: sortTiles(hand) },
    melds: { ...s.melds, [fromId]: melds },
    claim: null,
    recap: [
      ...s.recap,
      {
        round: s.handNumber,
        actor: fromId,
        text: `{${fromId}} upgraded to a four of a kind of ${tileName(k)} (Kong).`,
      },
    ],
  };
  return advanceTurnDraw(updated, fromSeat, true, now);
}

function completeWin(
  s: MahjongState,
  winnerSeat: number,
  fromSeat: number | null,
  winningTile: TileId,
  robbedKong: boolean,
  lastTile: boolean,
  lastTileNote: string | undefined,
  now: number,
): MahjongState {
  const winnerId = s.ids[winnerSeat]!;
  const fromId = fromSeat === null ? null : s.ids[fromSeat]!;
  const selfDrawn = fromSeat === null;
  const winnerConcealed = selfDrawn
    ? [...s.hands[winnerId]!]
    : sortTiles([...s.hands[winnerId]!, winningTile]);
  const winnerMelds = s.melds[winnerId]!;

  const breakdown = scoreWinningHand({
    concealedTiles: winnerConcealed,
    wild: wildKind(s.indicator),
    exposedMelds: winnerMelds,
    seatWind: seatWindOf(winnerSeat, s.dealerSeat),
    roundWind: s.roundWind,
    selfDrawn,
    lastTile,
    lastTileNote,
  });

  const deltas = computePayout(s.ids, winnerId, fromId, breakdown.base);
  const handsCopy = Object.fromEntries(
    s.ids.map((id) => {
      if (id === winnerId) return [id, winnerConcealed];
      // A robbed tile was still in the hand it came from; now it's the winner's.
      const robbed = robbedKong && id === fromId;
      return [id, sortTiles(s.hands[id]!.filter((t) => !robbed || t !== winningTile))];
    }),
  );
  const meldsCopy = Object.fromEntries(
    s.ids.map((id) => [
      id,
      s.melds[id]!.map((m) => ({ ...m, tiles: [...m.tiles], kinds: [...m.kinds] })),
    ]),
  );

  // If the tile came off a discard, remove it from discarder's row so it visually sits in winner's hand.
  const discards =
    fromId && !robbedKong
      ? {
          ...s.discards,
          [fromId]: s.discards[fromId]!.slice(0, -1),
        }
      : s.discards;

  const dealerStayed = winnerSeat === s.dealerSeat;
  const reason = selfDrawn
    ? `Self-drawn win on ${tileName(tileKind(winningTile))}.`
    : robbedKong
      ? `Robbed the four of a kind on ${tileName(tileKind(winningTile))}.`
      : `Won with the ${tileName(tileKind(winningTile))} someone threw away.`;

  return finishHandWithOutcome(
    { ...s, discards },
    {
      handNumber: s.handNumber,
      roundWind: s.roundWind,
      dealer: s.ids[s.dealerSeat]!,
      draw: false,
      winner: winnerId,
      from: fromId,
      selfDrawn,
      robbedKong,
      winningTile,
      points: breakdown.points,
      rawPoints: breakdown.rawPoints,
      capped: breakdown.capped,
      base: breakdown.base,
      lines: breakdown.lines,
      decomposition: breakdown.decomposition,
      hands: handsCopy,
      melds: meldsCopy,
      deltas,
      reason,
    },
    dealerStayed,
    now,
  );
}

function claimPriority(ans: PendingAnswer | undefined): number {
  if (!ans || ans.action === 'pass') return 0;
  if (ans.claim === 'win') return 3;
  if (ans.claim === 'kong' || ans.claim === 'pung') return 2;
  return 1;
}

function resolveClaimWindow(s: MahjongState, now: number): MahjongState {
  const claim = s.claim!;
  const eligibleIds = Object.keys(claim.eligible);

  // Pick the highest-priority claim; ties broken counter-clockwise from `claim.fromSeat`.
  let bestSeat = -1;
  let bestAns: PendingAnswer | null = null;
  let bestPrio = 0;

  for (let offset = 1; offset <= 3; offset++) {
    const seat = (claim.fromSeat + offset) % 4;
    const id = s.ids[seat]!;
    if (!eligibleIds.includes(id)) continue;
    const ans = claim.answers[id];
    const prio = claimPriority(ans);
    if (prio > bestPrio) {
      bestPrio = prio;
      bestSeat = seat;
      bestAns = ans!;
    }
  }

  // Nobody claimed -> continue naturally.
  if (bestSeat === -1 || !bestAns) {
    if (claim.kind === 'rob') {
      return finalizeAddedKong(s, claim.fromSeat, claim.tile, now);
    }
    return advanceTurnDraw(s, nextSeat(claim.fromSeat), false, now);
  }

  const winnerId = s.ids[bestSeat]!;
  const tile = claim.tile;
  const k = tileKind(tile);

  if (bestAns.claim === 'win') {
    const note =
      claim.kind === 'rob'
        ? 'Won with the tile meant for someone’s four of a kind.'
        : 'Won on the final discard after the wall emptied.';
    return completeWin(
      s,
      bestSeat,
      claim.fromSeat,
      tile,
      claim.kind === 'rob',
      claim.kind === 'rob' || claim.lastTile,
      note,
      now,
    );
  }

  // Remove the claimed tile from discarder's discard pile.
  const discards = {
    ...s.discards,
    [claim.from]: s.discards[claim.from]!.slice(0, -1),
  };

  if (bestAns.claim === 'kong') {
    const hand = [...s.hands[winnerId]!];
    const taken: TileId[] = [];
    for (let i = hand.length - 1; i >= 0 && taken.length < 3; i--) {
      if (tileKind(hand[i]!) === k) {
        taken.push(hand.splice(i, 1)[0]!);
      }
    }
    const meld: MeldData = {
      kind: 'kong',
      tiles: sortTiles([...taken, tile]),
      kinds: [k, k, k, k],
      concealed: false,
      from: claim.from,
    };
    const updated: MahjongState = {
      ...s,
      hands: { ...s.hands, [winnerId]: sortTiles(hand) },
      melds: { ...s.melds, [winnerId]: [...s.melds[winnerId]!, meld] },
      discards,
      lastDiscard: null,
      claim: null,
      recap: [
        ...s.recap,
        {
          round: s.handNumber,
          actor: winnerId,
          text: `{${winnerId}} claimed a four of a kind of ${tileName(k)} (Kong).`,
        },
      ],
    };
    return advanceTurnDraw(updated, bestSeat, true, now);
  }

  if (bestAns.claim === 'pung') {
    const hand = [...s.hands[winnerId]!];
    const taken: TileId[] = [];
    for (let i = hand.length - 1; i >= 0 && taken.length < 2; i--) {
      if (tileKind(hand[i]!) === k) {
        taken.push(hand.splice(i, 1)[0]!);
      }
    }
    const meld: MeldData = {
      kind: 'pung',
      tiles: sortTiles([...taken, tile]),
      kinds: [k, k, k],
      concealed: false,
      from: claim.from,
    };
    return {
      ...s,
      phase: 'play',
      turnSeat: bestSeat,
      hands: { ...s.hands, [winnerId]: sortTiles(hand) },
      melds: { ...s.melds, [winnerId]: [...s.melds[winnerId]!, meld] },
      discards,
      lastDiscard: null,
      justDrawn: null,
      drawnFromTail: false,
      drawnLastTile: false,
      claim: null,
      seq: s.seq + 1,
      recap: [
        ...s.recap,
        {
          round: s.handNumber,
          actor: winnerId,
          text: `{${winnerId}} claimed a three of a kind of ${tileName(k)} (Pung).`,
        },
      ],
    };
  }

  // Chow
  const seq = bestAns.chowKinds!;
  const hand = [...s.hands[winnerId]!];
  const taken: TileId[] = [];
  for (const neededKind of seq) {
    if (neededKind === k) continue;
    const idx = hand.findIndex((t) => tileKind(t) === neededKind);
    if (idx !== -1) taken.push(hand.splice(idx, 1)[0]!);
  }
  const meld: MeldData = {
    kind: 'chow',
    tiles: sortTiles([...taken, tile]),
    kinds: [...seq].sort((a, b) => a - b),
    concealed: false,
    from: claim.from,
  };
  return {
    ...s,
    phase: 'play',
    turnSeat: bestSeat,
    hands: { ...s.hands, [winnerId]: sortTiles(hand) },
    melds: { ...s.melds, [winnerId]: [...s.melds[winnerId]!, meld] },
    discards,
    lastDiscard: null,
    justDrawn: null,
    drawnFromTail: false,
    drawnLastTile: false,
    claim: null,
    seq: s.seq + 1,
    recap: [
      ...s.recap,
      {
        round: s.handNumber,
        actor: winnerId,
        text: `{${winnerId}} claimed ${runLabel(seq)} (Chow).`,
      },
    ],
  };
}

function startNextHand(s: MahjongState, rng: Rng): MahjongState {
  const last = s.history.at(-1);
  const stay = last?.dealerStayed ?? true;
  const nextDealerSeat = stay ? s.dealerSeat : nextSeat(s.dealerSeat);
  const nextDealerPasses = stay ? s.dealerPasses : s.dealerPasses + 1;
  return dealNewHand(
    s.ids,
    s.options,
    nextDealerSeat,
    nextDealerPasses,
    s.roundWind,
    s.handNumber + 1,
    s.scores,
    s.scoreHistory,
    s.history,
    s.recap,
    s.seq + 1,
    rng,
  );
}

function buildResult(s: MahjongState): GameResult {
  const ranked = [...s.ids].sort((a, b) => (s.scores[b] ?? 0) - (s.scores[a] ?? 0));
  const topScore = s.scores[ranked[0]!] ?? 0;
  const winners = ranked.filter((id) => (s.scores[id] ?? 0) === topScore);
  const wins = Object.fromEntries(s.ids.map((id) => [id, 0]));
  const bestPoints = Object.fromEntries(s.ids.map((id) => [id, 0]));
  for (const h of s.history) {
    if (!h.draw && h.winner) {
      wins[h.winner] = (wins[h.winner] ?? 0) + 1;
      bestPoints[h.winner] = Math.max(bestPoints[h.winner] ?? 0, wonPoints(h));
    }
  }

  const series = s.ids.map((id) => ({
    playerId: id,
    points: s.scoreHistory.map((row) => row[id] ?? 0),
  }));
  const facts: StoryFact[] = [];
  const biggestHand = [...s.history]
    .filter((h) => !h.draw && h.winner)
    .sort((a, b) => wonPoints(b) - wonPoints(a))[0];
  if (biggestHand && biggestHand.winner) {
    facts.push({
      label: 'Biggest hand',
      text: `{${biggestHand.winner}} won ${pointsText(wonPoints(biggestHand))} on hand ${biggestHand.handNumber}.`,
      playerIds: [biggestHand.winner],
      tone: 'good',
    });
  }

  const race = raceStory({
    series,
    winners,
    step: 'hand',
    title: 'Score',
    unit: ' points',
  });
  const story = buildStory({ race, facts });

  const last = s.history.at(-1) ?? null;
  const summary =
    s.history.length === 1 && last
      ? last.draw
        ? 'The wall ran out before anyone finished a hand.'
        : `The winning hand collected ${pointsText(wonPoints(last))}.`
      : winners.length === 1
        ? `{${winners[0]}} won with ${signed(topScore)}.`
        : `Tied at ${signed(topScore)}.`;

  return {
    winners,
    summary,
    reveal: {
      ids: s.ids,
      options: s.options,
      scores: { ...s.scores },
      history: [...s.history],
      lastHand: last,
    } satisfies MahjongReveal,
    recap: [...s.recap],
    roundName: 'Hand',
    standings: s.ids.map((id) => ({
      playerId: id,
      outcome:
        winners.length > 1 && winners.includes(id) ? 'draw' : winners.includes(id) ? 'win' : 'loss',
    })),
    stats: {
      columns: ['Score', 'Hands won', 'Best hand'],
      rows: ranked.map((id) => ({
        playerId: id,
        values: [signed(s.scores[id] ?? 0), wins[id] ?? 0, bestPoints[id] ?? 0],
      })),
    },
    story,
    highlights:
      biggestHand && biggestHand.winner
        ? [
            {
              award: 'Best Mahjong hand',
              playerIds: [biggestHand.winner],
              text: `${pointsText(wonPoints(biggestHand))} (${biggestHand.lines[0]?.label ?? 'Mahjong'})`,
              value: biggestHand.base,
            },
          ]
        : [],
  };
}

function getTableView(s: MahjongState): MahjongTableView {
  const publicMelds: Record<string, MeldData[]> = {};
  const handCounts: Record<string, number> = {};
  const discards: Record<string, TileId[]> = {};

  for (const id of s.ids) {
    publicMelds[id] = maskMelds(s.melds[id]!);
    handCounts[id] = s.hands[id]!.length;
    discards[id] = [...s.discards[id]!];
  }

  return {
    ids: s.ids,
    options: s.options,
    phase: s.phase,
    handNumber: s.handNumber,
    dealerSeat: s.dealerSeat,
    dealerPasses: s.dealerPasses,
    roundWind: s.roundWind,
    turn: s.ids[s.turnSeat]!,
    seq: s.seq,
    wallLeft: wallRemaining(s),
    ...(s.indicator === undefined ? {} : { indicator: s.indicator }),
    wallFrontDrawn: s.drawIndex,
    wallTailDrawn: TOTAL_TILES - 1 - s.tailIndex,
    handCounts,
    melds: publicMelds,
    discards,
    lastDiscard: s.lastDiscard ? { ...s.lastDiscard } : null,
    // STRICT: Only announce the claim window is open, NEVER who can claim or who answered.
    claim: s.claim
      ? {
          open: true,
          kind: s.claim.kind,
          tile: s.claim.tile,
          from: s.claim.from,
          deadline: s.claim.deadline,
        }
      : null,
    handEndDeadline: s.handEndDeadline,
    scores: { ...s.scores },
    history: [...s.history],
    lastHand: s.history.at(-1) ?? null,
  };
}

function getPlayerView(s: MahjongState, playerId: string): MahjongPlayerView {
  const base = getTableView(s);
  const myHand = sortTiles(s.hands[playerId] ?? []);
  const myMelds = (s.melds[playerId] ?? []).map((m) => ({
    ...m,
    tiles: [...m.tiles],
    kinds: [...m.kinds],
  }));
  const isMyTurn = s.phase === 'play' && s.ids[s.turnSeat] === playerId;
  const canDraw = wallRemaining(s) > 0;

  let canSelfWin = false;
  let canConcealedKongs: TileKind[] = [];
  let canAddedKongs: TileKind[] = [];
  if (isMyTurn) {
    const counts = countsFromTiles(myHand);
    canSelfWin =
      s.justDrawn !== null && isWinningHand(counts, myMelds.length, wildKind(s.indicator));
    canConcealedKongs = availableConcealedKongs(myHand, canDraw, wildKind(s.indicator));
    canAddedKongs = availableAddedKongs(myHand, myMelds, canDraw, wildKind(s.indicator));
  }

  let myClaims: ClaimOption[] = [];
  let myClaimAnswered = false;
  if (s.phase === 'claim' && s.claim) {
    myClaimAnswered = playerId in s.claim.answers;
    if (!myClaimAnswered) {
      myClaims = (s.claim.eligible[playerId] ?? []).map((o) =>
        o.chowKinds
          ? { kind: o.kind, chowKinds: [...o.chowKinds] as [TileKind, TileKind, TileKind] }
          : { kind: o.kind },
      );
    }
  }

  return {
    ...base,
    me: playerId,
    hand: myHand,
    myMelds,
    justDrawn: isMyTurn ? s.justDrawn : null,
    canSelfWin,
    canConcealedKongs,
    canAddedKongs,
    myClaims,
    myClaimAnswered,
  };
}

/** Whether nobody still deciding could beat the best claim so far, so waiting changes nothing. */
function claimSettled(s: MahjongState, claim: ServerClaimWindow): boolean {
  // A better claim goes first, then the seat soonest after the thrower.
  const rank = (prio: number, id: string) =>
    prio * 4 - ((s.ids.indexOf(id) - claim.fromSeat + 4) % 4);
  const best = Math.max(
    0,
    ...Object.entries(claim.answers)
      .filter(([, ans]) => ans.action === 'claim')
      .map(([id, ans]) => rank(claimPriority(ans), id)),
  );
  return Object.entries(claim.eligible)
    .filter(([id]) => !(id in claim.answers))
    .every(([id, options]) =>
      options.every((o) => rank(claimPriority({ action: 'claim', claim: o.kind }), id) < best),
    );
}

export const mahjong: GameModule<
  MahjongState,
  MahjongAction,
  MahjongPlayerView,
  MahjongTableView,
  MahjongOptions
> = {
  meta,
  optionsSchema,
  actionSchema,

  defaultOptions: () => ({
    length: 'one',
    claimSeconds: '15',
    wildTile: 'off',
    westernNumbers: 'on',
  }),

  setup({ playerIds, options, rng }) {
    if (playerIds.length !== 4) {
      throw new GameError('PLAYER_COUNT', 'Mahjong needs exactly 4 players.');
    }
    const scores = Object.fromEntries(playerIds.map((id) => [id, 0]));
    return dealNewHand(
      [...playerIds],
      options,
      0,
      0,
      0,
      1,
      scores,
      [{ ...scores }],
      [],
      [],
      0,
      rng,
    );
  },

  getTableView,
  getPlayerView,

  applyAction(s, playerId, action, rng, now) {
    if (s.phase === 'over') throw new GameError('GAME_OVER', 'This game is over.');
    if (!s.ids.includes(playerId)) throw new GameError('NOT_SEATED', 'You are not at this table.');
    if (action.seq !== s.seq) throw new GameError('STALE', 'That turn already moved on.');

    // Advancing between hands in East round mode
    if (action.type === 'nextHand') {
      if (s.phase !== 'handEnd') throw new GameError('WRONG_PHASE', 'The hand is still running.');
      return startNextHand(s, rng);
    }

    // Claim / Pass window
    if (s.phase === 'claim' && s.claim) {
      if (action.type !== 'claim' && action.type !== 'pass') {
        throw new GameError('WRONG_PHASE', 'A claim window is open right now.');
      }
      if (s.claim.deadline !== null && now >= s.claim.deadline) {
        throw new GameError('CLAIM_EXPIRED', 'Time ran out to claim that tile.');
      }
      if (playerId in s.claim.answers) {
        throw new GameError('ALREADY_ANSWERED', 'You already answered this claim.');
      }
      const allowed = s.claim.eligible[playerId];
      if (!allowed || allowed.length === 0) {
        throw new GameError('NO_CLAIM', 'You cannot claim that tile.');
      }

      let pending: PendingAnswer;
      if (action.type === 'pass') {
        pending = { action: 'pass' };
      } else {
        const match = allowed.find((opt) => {
          if (opt.kind !== action.claim) return false;
          if (opt.kind === 'chow') {
            if (!action.chowKinds || !opt.chowKinds) return false;
            const a = [...action.chowKinds].sort((x, y) => x - y);
            const b = [...opt.chowKinds].sort((x, y) => x - y);
            return a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
          }
          return true;
        });
        if (!match) {
          throw new GameError('ILLEGAL_CLAIM', 'That claim is not legal for your hand.');
        }
        pending = {
          action: 'claim',
          claim: match.kind,
          chowKinds: match.chowKinds,
        };
      }

      // IMPORTANT: Do NOT bump `s.seq` until the window resolves, so concurrent answers
      // are never wrongly marked stale and the public view never leaks who answered!
      const updatedClaim: ServerClaimWindow = {
        ...s.claim,
        answers: { ...s.claim.answers, [playerId]: pending },
      };
      const updated: MahjongState = { ...s, claim: updatedClaim };
      if (claimSettled(updated, updatedClaim)) {
        return resolveClaimWindow(updated, now);
      }
      return updated;
    }

    // Normal turn actions (`phase === 'play'`)
    if (s.phase !== 'play') throw new GameError('WRONG_PHASE', 'Wait for the next hand.');
    const seat = s.ids.indexOf(playerId);
    if (seat !== s.turnSeat) throw new GameError('NOT_YOUR_TURN', "It isn't your turn.");

    const hand = s.hands[playerId]!;

    if (action.type === 'selfWin') {
      // A set just taken from a discard isn't a self-drawn win: that win was a claim.
      const counts = countsFromTiles(hand);
      if (
        s.justDrawn === null ||
        !isWinningHand(counts, s.melds[playerId]!.length, wildKind(s.indicator))
      ) {
        throw new GameError('NOT_A_WIN', 'Your hand is not a winning hand yet.');
      }
      const winTile = s.justDrawn;
      const isLast = s.drawnLastTile || s.drawnFromTail;
      const note = s.drawnFromTail
        ? 'Won on a bonus replacement tile.'
        : 'Won on the very last tile in the wall.';
      return completeWin(s, seat, null, winTile, false, isLast, note, now);
    }

    if (action.type === 'concealedKong') {
      const canDraw = wallRemaining(s) > 0;
      const allowed = availableConcealedKongs(hand, canDraw, wildKind(s.indicator));
      if (!allowed.includes(action.kind)) {
        throw new GameError('ILLEGAL_KONG', 'You cannot declare that hidden four of a kind.');
      }
      const taken = hand.filter((t) => tileKind(t) === action.kind);
      const remaining = hand.filter((t) => tileKind(t) !== action.kind);
      const meld: MeldData = {
        kind: 'kong-concealed',
        tiles: sortTiles(taken),
        kinds: [action.kind, action.kind, action.kind, action.kind],
        concealed: true,
      };
      const updated: MahjongState = {
        ...s,
        hands: { ...s.hands, [playerId]: sortTiles(remaining) },
        melds: { ...s.melds, [playerId]: [...s.melds[playerId]!, meld] },
        recap: [
          ...s.recap,
          {
            round: s.handNumber,
            actor: playerId,
            text: `{${playerId}} declared a hidden four of a kind (Kong).`,
          },
        ],
      };
      return advanceTurnDraw(updated, seat, true, now);
    }

    if (action.type === 'addedKong') {
      const canDraw = wallRemaining(s) > 0;
      const allowed = availableAddedKongs(hand, s.melds[playerId]!, canDraw, wildKind(s.indicator));
      if (!allowed.includes(action.kind)) {
        throw new GameError('ILLEGAL_KONG', 'You cannot add to that three of a kind.');
      }
      const addedTile = hand.find((t) => tileKind(t) === action.kind)!;
      // Check robbing the kong first!
      const eligible = computeEligibleClaims(s, addedTile, seat, 'rob');
      if (Object.keys(eligible).length > 0) {
        const limit = claimTimeMs(s.options);
        return {
          ...s,
          phase: 'claim',
          claim: {
            kind: 'rob',
            tile: addedTile,
            from: playerId,
            fromSeat: seat,
            deadline: limit === null ? null : now + limit,
            lastTile: true,
            eligible,
            answers: {},
          },
          seq: s.seq + 1,
        };
      }
      return finalizeAddedKong(s, seat, addedTile, now);
    }

    if (action.type === 'discard') {
      const idx = hand.indexOf(action.tile);
      if (idx === -1) {
        throw new GameError('TILE_NOT_HELD', 'You do not hold that tile.');
      }
      const remaining = [...hand];
      remaining.splice(idx, 1);
      const discards = {
        ...s.discards,
        [playerId]: [...s.discards[playerId]!, action.tile],
      };
      const baseNext: MahjongState = {
        ...s,
        hands: { ...s.hands, [playerId]: sortTiles(remaining) },
        discards,
        lastDiscard: { by: playerId, tile: action.tile },
        justDrawn: null,
        drawnFromTail: false,
        drawnLastTile: false,
      };

      const eligible = computeEligibleClaims(baseNext, action.tile, seat, 'discard');
      // CRITICAL: Skip the claim window completely when nobody at all can claim.
      if (Object.keys(eligible).length === 0) {
        return advanceTurnDraw(baseNext, nextSeat(seat), false, now);
      }

      const limit = claimTimeMs(s.options);
      return {
        ...baseNext,
        phase: 'claim',
        claim: {
          kind: 'discard',
          tile: action.tile,
          from: playerId,
          fromSeat: seat,
          deadline: limit === null ? null : now + limit,
          lastTile: wallRemaining(baseNext) === 0,
          eligible,
          answers: {},
        },
        seq: s.seq + 1,
      };
    }

    throw new GameError('BAD_ACTION', 'That action is not allowed right now.');
  },

  nextTimer(s) {
    if (s.phase === 'claim' && s.claim && s.claim.deadline !== null) {
      return { id: `claim:${s.seq}`, at: s.claim.deadline };
    }
    if (s.phase === 'handEnd' && s.handEndDeadline !== null) {
      return { id: `handEnd:${s.seq}`, at: s.handEndDeadline };
    }
    return null;
  },

  onTimer(s, timerId, rng, now) {
    if (s.phase === 'claim' && s.claim && timerId === `claim:${s.seq}`) {
      if (s.claim.deadline !== null && now >= s.claim.deadline) {
        return resolveClaimWindow(s, now);
      }
      return s;
    }
    if (s.phase === 'handEnd' && timerId === `handEnd:${s.seq}`) {
      if (s.handEndDeadline !== null && now >= s.handEndDeadline) {
        return startNextHand(s, rng);
      }
      return s;
    }
    return s;
  },

  // While a discard can be claimed this names nobody: saying who could claim it would give away
  // their hand, and naming everyone would sound an alert on phones that can't.
  waitingOn(s) {
    if (s.phase === 'over' || s.phase === 'claim') return [];
    if (s.phase === 'handEnd') return [...s.ids];
    return [s.ids[s.turnSeat]!];
  },

  announce(prev, next) {
    if (!prev) return [];
    if (next.history.length > prev.history.length) {
      const h = next.history.at(-1)!;
      if (h.draw) return [`Hand ${h.handNumber} ended in a draw. The wall is empty.`];
      return [
        h.selfDrawn
          ? `{${h.winner}} called Mahjong with a tile they drew, and won ${pointsText(wonPoints(h))}!`
          : `{${h.winner}} called Mahjong and won ${pointsText(wonPoints(h))}!`,
      ];
    }
    return [];
  },

  getResult: (s) => (s.phase === 'over' ? buildResult(s) : null),
  partialResult: (s) => (s.history.length > 0 ? buildResult(s) : null),

  botDelayMs: 1500,
  bot: ({ view, playerId, level, rng }) => chooseMove(view, playerId, level, rng),
};
