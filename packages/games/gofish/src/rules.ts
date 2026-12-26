import { deck, ranks, shuffle, suit, suits, type Code } from '@jackdaw/cards';
import {
  GameError,
  raceStory,
  type GameModule,
  type GameResult,
  type RecapEvent,
  type StoryFact,
} from '@jackdaw/engine';
import { z } from 'zod';
import { chooseMove } from './bot';
import { FISH_BY_RANK, rankOrder, rankPlural } from './fish';
import { meta } from './meta';
import type { Rank } from './types';

/**
 * Go Fish: standard rules with strict hidden-information separation.
 * - 2-3 players receive 7 cards each; 4-6 players receive 5 cards each.
 * - Ask another player (holding cards) for a rank you hold.
 * - Hit: they give all cards of that rank, and you go again.
 * - Miss ("Go fish"): draw 1 from the pond; if it matches the rank you asked for, you go again.
 * - Four of a kind is laid down as a book immediately.
 * - An empty hand draws 1 from the pond if available; otherwise that player sits out.
 * - Ends when all 13 books are made; most books wins, ties shared.
 */
export const TOTAL_BOOKS = 13;

export const optionsSchema = z.object({});
export type GoFishOptions = z.infer<typeof optionsSchema>;

export const actionSchema = z.object({
  type: z.literal('ask'),
  /** Turn counter so a resent request cannot run twice. */
  turnSeq: z.number().int().min(0),
  target: z.string().min(1),
  rank: z.enum(ranks),
});
export type GoFishAction = z.infer<typeof actionSchema>;

/** Public log entry — never contains drawn card identities unless it matched the ask. */
export interface AskEvent {
  seq: number;
  asker: string;
  target: string;
  rank: Rank;
  /** Cards handed over by target (0 means "Go fish"). */
  got: number;
  /** True when the asker drew a card from the pond after a miss. */
  fished: boolean;
  /** True when the drawn card matched the asked rank (public because the asker goes again). */
  fishedMatch: boolean;
  /** Any books laid down during this turn (public). */
  booksMade: Rank[];
  /** Whether the asker keeps the turn. */
  again: boolean;
}

export interface GoFishState {
  ids: string[];
  turn: string;
  turnSeq: number;
  /** Private: only the owning player ever sees their own hand. */
  hands: Record<string, Code[]>;
  /** Private: never leaves the server. */
  pond: Code[];
  /** Public: completed books per player. */
  books: Record<string, Rank[]>;
  /** Public: history of asks and outcomes. */
  log: AskEvent[];
  over: boolean;
  /** Public running stats for story/highlights. */
  streak: { id: string; count: number; bestId: string; bestCount: number };
}

export interface GoFishTableView {
  ids: string[];
  turn: string;
  turnSeq: number;
  counts: Record<string, number>;
  pondCount: number;
  books: Record<string, Rank[]>;
  log: AskEvent[];
  lastEvent: AskEvent | null;
  over: boolean;
}

export interface GoFishPlayerView extends GoFishTableView {
  me: string;
  hand: Code[];
}

export interface GoFishReveal {
  ids: string[];
  books: Record<string, Rank[]>;
  turns: number;
  hits: Record<string, number>;
  fishedMatches: Record<string, number>;
}

export const handSizeFor = (playerCount: number): number => (playerCount <= 3 ? 7 : 5);

export function sortHand(hand: readonly Code[]): Code[] {
  return [...hand].sort((a, b) => {
    const rd = rankOrder(a[0] as Rank) - rankOrder(b[0] as Rank);
    if (rd !== 0) return rd;
    return suits.indexOf(suit(a)) - suits.indexOf(suit(b));
  });
}

export const rankOf = (c: Code): Rank => c[0] as Rank;

/** Pull out any 4-of-a-kind books from a hand, returning the remaining hand and books formed. */
function collectBooks(hand: Code[]): { hand: Code[]; made: Rank[] } {
  const counts = new Map<Rank, number>();
  for (const c of hand) counts.set(rankOf(c), (counts.get(rankOf(c)) ?? 0) + 1);
  const made: Rank[] = [];
  for (const [r, n] of counts) {
    if (n >= 4) made.push(r);
  }
  if (!made.length) return { hand, made };
  const booked = new Set(made);
  return {
    hand: hand.filter((c) => !booked.has(rankOf(c))),
    made: made.sort((a, b) => rankOrder(a) - rankOrder(b)),
  };
}

function totalBooks(books: Record<string, Rank[]>): number {
  let n = 0;
  for (const list of Object.values(books)) n += list.length;
  return n;
}

/** Ensure a player with an empty hand draws 1 from the pond if available. */
function refillIfEmpty(hands: Record<string, Code[]>, pond: Code[], id: string): void {
  if (hands[id]!.length === 0 && pond.length > 0) {
    hands[id]!.push(pond.pop()!);
  }
}

/** Find the next player starting after `currentId` who has at least one card (or can draw one). */
function nextActivePlayer(
  ids: string[],
  currentId: string,
  hands: Record<string, Code[]>,
  pond: Code[],
): string | null {
  const start = ids.indexOf(currentId);
  for (let step = 1; step <= ids.length; step++) {
    const id = ids[(start + step) % ids.length]!;
    refillIfEmpty(hands, pond, id);
    if (hands[id]!.length > 0) return id;
  }
  return null;
}

function tableView(s: GoFishState): GoFishTableView {
  return {
    ids: s.ids,
    turn: s.turn,
    turnSeq: s.turnSeq,
    counts: Object.fromEntries(s.ids.map((id) => [id, s.hands[id]!.length])),
    pondCount: s.pond.length,
    books: Object.fromEntries(s.ids.map((id) => [id, [...s.books[id]!]])),
    log: s.log,
    lastEvent: s.log.at(-1) ?? null,
    over: s.over,
  };
}

function playerView(s: GoFishState, me: string): GoFishPlayerView {
  return {
    ...tableView(s),
    me,
    hand: sortHand(s.hands[me] ?? []),
  };
}

function eventText(e: AskEvent): string {
  const want = rankPlural(e.rank);
  const fish = FISH_BY_RANK[e.rank].name.toLowerCase();
  const base =
    e.got > 0
      ? `{${e.asker}} took ${e.got} ${want} (${fish}) from {${e.target}}`
      : e.fishedMatch
        ? `{${e.asker}} went fishing for ${want} and hooked one`
        : e.fished
          ? `{${e.asker}} asked {${e.target}} for ${want} and went fishing`
          : `{${e.asker}} asked {${e.target}} for ${want}, with no cards left in the sea`;
  if (!e.booksMade.length) return base;
  const made = e.booksMade.map((r) => `${FISH_BY_RANK[r].name} (${rankPlural(r)})`).join(', ');
  return `${base}, and caught ${made}`;
}

function result(s: GoFishState): GameResult | null {
  if (!s.log.length && totalBooks(s.books) === 0) return null;
  const score = (id: string) => s.books[id]!.length;
  const order = [...s.ids].sort((a, b) => score(b) - score(a));
  const top = score(order[0]!);
  const winners = s.ids.filter((id) => score(id) === top);

  const hits: Record<string, number> = Object.fromEntries(s.ids.map((id) => [id, 0]));
  const asks: Record<string, number> = Object.fromEntries(s.ids.map((id) => [id, 0]));
  const fishedMatches: Record<string, number> = Object.fromEntries(s.ids.map((id) => [id, 0]));
  // Books dealt whole never appear in the log, so the chart starts from them.
  const running: Record<string, number> = Object.fromEntries(
    s.ids.map((id) => [
      id,
      score(id) - s.log.reduce((n, e) => n + (e.asker === id ? e.booksMade.length : 0), 0),
    ]),
  );
  const pointsMap: Record<string, number[]> = Object.fromEntries(
    s.ids.map((id) => [id, [running[id]!]]),
  );

  for (const e of s.log) {
    asks[e.asker] = (asks[e.asker] ?? 0) + 1;
    if (e.got > 0) hits[e.asker] = (hits[e.asker] ?? 0) + e.got;
    if (e.fishedMatch) fishedMatches[e.asker] = (fishedMatches[e.asker] ?? 0) + 1;
    if (e.booksMade.length > 0) {
      running[e.asker] = (running[e.asker] ?? 0) + e.booksMade.length;
      for (const id of s.ids) pointsMap[id]!.push(running[id]!);
    }
  }

  const race = raceStory({
    series: s.ids.map((playerId) => ({ playerId, points: pointsMap[playerId]! })),
    winners,
    step: 'set',
    title: 'Fish caught',
    unit: ' fish',
  });

  const facts: StoryFact[] = [];
  const topCatch = s.log.reduce<AskEvent | null>(
    (best, e) => (e.got > (best?.got ?? 1) ? e : best),
    null,
  );
  if (topCatch) {
    facts.push({
      label: 'Biggest haul',
      text: `{${topCatch.asker}} took ${topCatch.got} ${rankPlural(topCatch.rank)} from {${topCatch.target}} in one ask.`,
      playerIds: [topCatch.asker],
      tone: 'good',
    });
  }
  const luckiest = [...s.ids]
    .map((id) => ({ id, n: fishedMatches[id]! }))
    .sort((a, b) => b.n - a.n)[0];
  if (luckiest && luckiest.n > 0) {
    facts.push({
      label: 'Lucky angler',
      text: `{${luckiest.id}} pulled the exact rank from the sea ${luckiest.n} time${luckiest.n === 1 ? '' : 's'}.`,
      playerIds: [luckiest.id],
      tone: 'good',
    });
  }
  if (s.streak.bestCount >= 3) {
    facts.push({
      label: 'Longest run',
      text: `{${s.streak.bestId}} kept the turn for ${s.streak.bestCount} asks in a row.`,
      playerIds: [s.streak.bestId],
      tone: 'good',
    });
  }

  const second = order[1] ? score(order[1]) : 0;
  return {
    // Everybody level is a draw, not a win they all share.
    winners: winners.length === s.ids.length ? [] : winners,
    summary: winners.length > 1 ? `${top} fish each, a tie` : `${top} fish to ${second}`,
    reveal: {
      ids: s.ids,
      books: Object.fromEntries(s.ids.map((id) => [id, [...s.books[id]!]])),
      turns: s.log.length,
      hits,
      fishedMatches,
    } satisfies GoFishReveal,
    roundName: 'Turn',
    recap: s.log.map((e): RecapEvent => ({
      round: e.seq,
      actor: e.asker,
      text: eventText(e),
      tag:
        e.booksMade.length > 0
          ? `+${e.booksMade.length} fish`
          : e.got > 0
            ? `+${e.got}`
            : e.fishedMatch
              ? 'Hooked'
              : 'Sea',
      ...(e.booksMade.length > 0 ? { tone: 'good' as const, key: true } : {}),
      ...(e.got >= 2 && e.booksMade.length === 0 ? { tone: 'good' as const } : {}),
      ...(e.got === 0 && !e.fishedMatch ? { tone: 'bad' as const } : {}),
    })),
    standings: s.ids.map((playerId) => ({
      playerId,
      outcome:
        winners.length === s.ids.length ? 'draw' : winners.includes(playerId) ? 'win' : 'loss',
    })),
    stats: {
      columns: ['Fish', 'Cards taken', 'Asks', 'Hooked'],
      rows: order.map((id) => ({
        playerId: id,
        values: [score(id), hits[id]!, asks[id]!, fishedMatches[id]!],
      })),
    },
    story: {
      headlines: race.headlines.slice(0, 4),
      ...(pointsMap[s.ids[0]!]!.length > 1 ? { charts: [race.chart] } : {}),
      facts: [...facts, ...race.facts].slice(0, 6),
    },
    highlights:
      s.streak.bestCount >= 2
        ? [
            {
              award: 'Best streak',
              playerIds: [s.streak.bestId],
              text: `${s.streak.bestCount} asks in a row`,
              value: s.streak.bestCount,
            },
          ]
        : [],
  };
}

export const gofish: GameModule<
  GoFishState,
  GoFishAction,
  GoFishPlayerView,
  GoFishTableView,
  GoFishOptions
> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: () => ({}),

  setup({ playerIds, rng }) {
    const pond = shuffle(rng, deck(52));
    const deal = handSizeFor(playerIds.length);
    const hands: Record<string, Code[]> = {};
    const books: Record<string, Rank[]> = {};

    for (const id of playerIds) {
      hands[id] = [];
      books[id] = [];
    }
    for (let i = 0; i < deal; i++) {
      for (const id of playerIds) {
        const card = pond.pop();
        if (card) hands[id]!.push(card);
      }
    }
    // Check for any dealt 4-of-a-kind books.
    for (const id of playerIds) {
      const checked = collectBooks(hands[id]!);
      hands[id] = sortHand(checked.hand);
      books[id] = checked.made;
    }
    // Refill any empty hand immediately if the pond still has cards.
    for (const id of playerIds) refillIfEmpty(hands, pond, id);

    const over = totalBooks(books) >= TOTAL_BOOKS;
    return {
      ids: [...playerIds],
      turn: playerIds[0]!,
      turnSeq: 0,
      hands,
      pond,
      books,
      log: [],
      over,
      streak: { id: playerIds[0]!, count: 0, bestId: playerIds[0]!, bestCount: 0 },
    };
  },

  getPlayerView: playerView,
  getTableView: tableView,

  applyAction(s, id, action) {
    if (s.over) throw new GameError('GAME_OVER', 'This game is over.');
    if (id !== s.turn) throw new GameError('NOT_YOUR_TURN', "It isn't your turn.");
    if (action.turnSeq !== s.turnSeq) throw new GameError('STALE', 'That turn already happened.');
    if (action.target === id || !s.ids.includes(action.target)) {
      throw new GameError('BAD_TARGET', 'Pick another player.');
    }

    const askerHand = [...s.hands[id]!];
    const targetHand = [...s.hands[action.target]!];
    if (targetHand.length === 0) {
      throw new GameError('TARGET_EMPTY', 'That player has no cards.');
    }
    if (!askerHand.some((c) => rankOf(c) === action.rank)) {
      throw new GameError('RANK_NOT_HELD', 'Ask for a rank you hold.');
    }

    const hands: Record<string, Code[]> = Object.fromEntries(
      s.ids.map((pid) => [pid, [...s.hands[pid]!]]),
    );
    const pond = [...s.pond];
    const books: Record<string, Rank[]> = Object.fromEntries(
      s.ids.map((pid) => [pid, [...s.books[pid]!]]),
    );

    const matching = targetHand.filter((c) => rankOf(c) === action.rank);
    let got = 0;
    let fished = false;
    let fishedMatch = false;
    let again = false;

    if (matching.length > 0) {
      got = matching.length;
      hands[action.target] = targetHand.filter((c) => rankOf(c) !== action.rank);
      hands[id] = [...askerHand, ...matching];
      again = true;
    } else if (pond.length > 0) {
      fished = true;
      const drawn = pond.pop()!;
      hands[id] = [...askerHand, drawn];
      if (rankOf(drawn) === action.rank) {
        fishedMatch = true;
        again = true;
      }
    }

    const checked = collectBooks(hands[id]!);
    hands[id] = sortHand(checked.hand);
    if (checked.made.length > 0) {
      books[id] = [...books[id]!, ...checked.made];
    }

    // Refill empty hands when the pond still has cards.
    refillIfEmpty(hands, pond, id);
    refillIfEmpty(hands, pond, action.target);
    hands[id] = sortHand(hands[id]!);
    hands[action.target] = sortHand(hands[action.target]!);

    const allDone =
      totalBooks(books) >= TOTAL_BOOKS ||
      (pond.length === 0 && s.ids.every((pid) => hands[pid]!.length === 0));

    let nextTurn = id;
    if (!allDone) {
      if (again && hands[id]!.length > 0) {
        nextTurn = id;
      } else {
        const next = nextActivePlayer(s.ids, id, hands, pond);
        if (next) nextTurn = next;
      }
    }

    // Track longest consecutive turn streak.
    const streakCount = s.streak.id === id ? s.streak.count + 1 : 1;
    const isBest = streakCount > s.streak.bestCount;
    const streak = {
      id: again ? id : nextTurn,
      count: again ? streakCount : 0,
      bestId: isBest ? id : s.streak.bestId,
      bestCount: isBest ? streakCount : s.streak.bestCount,
    };

    const event: AskEvent = {
      seq: s.log.length + 1,
      asker: id,
      target: action.target,
      rank: action.rank,
      got,
      fished,
      fishedMatch,
      booksMade: checked.made,
      again: !allDone && again && hands[id]!.length > 0,
    };

    return {
      ids: s.ids,
      turn: nextTurn,
      turnSeq: s.turnSeq + 1,
      hands,
      pond,
      books,
      log: [...s.log, event],
      over: allDone,
      streak,
    };
  },

  waitingOn: (s) => (s.over ? [] : [s.turn]),

  announce(prev, next) {
    if (!prev || next.log.length <= prev.log.length) return [];
    const e = next.log.at(-1)!;
    const lines: string[] = [];
    if (e.booksMade.length > 0) {
      const name = FISH_BY_RANK[e.booksMade[0]!].name.toLowerCase();
      lines.push(`{${e.asker}} caught the ${name} with four ${rankPlural(e.booksMade[0]!)}!`);
    } else if (e.fishedMatch) {
      lines.push(
        `{${e.asker}} fished their wish: ${e.rank === 'A' ? 'an' : 'a'} ${FISH_BY_RANK[e.rank].name.toLowerCase()}!`,
      );
    }
    return lines;
  },

  getResult: (s) => (s.over ? result(s) : null),
  partialResult: result,

  botDelayMs: 2100,
  bot: ({ view, playerId, level, rng }) => chooseMove(view, playerId, level, rng),
};
