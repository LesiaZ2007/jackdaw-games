import { deck, rank, shuffle, type Code } from '@jackdaw/cards';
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
import { chooseAction } from './bot';
import { meta } from './meta';

export const QUICK_MAX_CLASHES = 26;
export const FULL_MAX_CLASHES = 300;
export const TOTAL_CARDS = 52;

export const optionsSchema = z.object({
  length: z.enum(['quick', 'full']).default('quick').describe('Game length'),
});
export type WarOptions = z.infer<typeof optionsSchema>;

export const actionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('march'),
    clash: z.number().int().min(0),
    count: z.union([z.literal(1), z.literal(5)]).default(1),
  }),
]);
export type WarAction = z.infer<typeof actionSchema>;

export type WarPhase = 'march' | 'over';

export interface ClashSummary {
  clash: number;
  /** Initial face-up card played by each participant in this clash. */
  initialCards: Record<string, Code>;
  /** Final deciding face-up cards (same as initial when no war occurred). */
  finalCards: Record<string, Code>;
  /** Whose cards settled it. Anyone else flipped a card but fell before the last tie broke. */
  deciders?: string[];
  /** Number of tie escalations (0 = normal clash, 1+ = war). */
  warDepth: number;
  /** Total cards in the pot won by winnerId. */
  potSize: number;
  /** Player who won the clash pot (null only in extreme simultaneous empty tie). */
  winnerId: string | null;
  /** Players who lost cards due to running dry mid-war. */
  shortIds: string[];
}

export interface WarState {
  ids: string[];
  length: 'quick' | 'full';
  maxClashes: number;
  clash: number; // number of clashes completed so far
  phase: WarPhase;
  /** Strictly server-only decks! Never exposed in any view. */
  decks: Record<string, Code[]>;
  /** Queued clashes each active player has already committed (0..5). */
  queued: Record<string, number>;
  /** Latest completed clash summary (safe public cards already flipped). */
  lastClash: ClashSummary | null;
  /** Running card counts after each clash (index 0 = starting counts). */
  history: Record<string, number[]>;
  /** Running public stats. */
  warsCount: number;
  biggestPot: { size: number; winnerId: string | null; clash: number };
  clashesWon: Record<string, number>;
  recap: RecapEvent[];
  /** When armies that haven't marched are sent anyway; null until someone has marched. */
  deadline?: number | null;
}

/** Public view safe for TV and every phone. Zero deck order, only counts! */
export interface WarTableView {
  ids: string[];
  length: 'quick' | 'full';
  maxClashes: number;
  clash: number;
  phase: WarPhase;
  counts: Record<string, number>;
  aliveIds: string[];
  readyIds: string[];
  lastClash: ClashSummary | null;
  warsCount: number;
  biggestPotSize: number;
}

/** Private player view adds only this player's queued march count. Never exposes any deck order! */
export interface WarPlayerView extends WarTableView {
  myQueued: number;
}

export interface WarReveal {
  ids: string[];
  counts: Record<string, number>;
  clashes: number;
  maxClashes: number;
  warsCount: number;
  biggestPotSize: number;
}

function countsOf(decks: Record<string, Code[]>, ids: string[]): Record<string, number> {
  return Object.fromEntries(ids.map((id) => [id, decks[id]?.length ?? 0]));
}

function aliveOf(decks: Record<string, Code[]>, ids: string[]): string[] {
  return ids.filter((id) => (decks[id]?.length ?? 0) > 0);
}

function toTableView(s: WarState): WarTableView {
  const counts = countsOf(s.decks, s.ids);
  const aliveIds = aliveOf(s.decks, s.ids);
  return {
    ids: s.ids,
    length: s.length,
    maxClashes: s.maxClashes,
    clash: s.clash,
    phase: s.phase,
    counts,
    aliveIds,
    readyIds: aliveIds.filter((id) => (s.queued[id] ?? 0) > 0),
    lastClash: s.lastClash,
    warsCount: s.warsCount,
    biggestPotSize: s.biggestPot.size,
  };
}

function toPlayerView(s: WarState, playerId: string): WarPlayerView {
  return {
    ...toTableView(s),
    myQueued: s.queued[playerId] ?? 0,
  };
}

function resolveOneClash(s: WarState, rng: Rng): WarState {
  const decks: Record<string, Code[]> = Object.fromEntries(
    s.ids.map((id) => [id, [...(s.decks[id] ?? [])]]),
  );
  const alive = aliveOf(decks, s.ids);
  if (alive.length <= 1 || s.clash >= s.maxClashes) {
    return { ...s, phase: 'over' };
  }

  const pot: Code[] = [];
  const initialCards: Record<string, Code> = {};
  const finalCards: Record<string, Code> = {};
  const shortIds: string[] = [];

  for (const id of alive) {
    const c = decks[id]!.shift()!;
    initialCards[id] = c;
    finalCards[id] = c;
    pot.push(c);
  }

  let contenders = [...alive];
  let warDepth = 0;
  let winnerId: string;

  while (true) {
    const topRank = Math.max(...contenders.map((id) => rank(finalCards[id]!)));
    const tied = contenders.filter((id) => rank(finalCards[id]!) === topRank);
    if (tied.length === 1) {
      winnerId = tied[0]!;
      break;
    }

    // Tie triggers WAR: up to 3 face-down cards + 1 face-up card per tied army.
    warDepth += 1;
    const nextContenders: string[] = [];

    for (const id of tied) {
      const d = decks[id]!;
      if (d.length === 0) {
        shortIds.push(id);
        continue;
      }
      // Put up to 3 face-down stakes, saving at least 1 card to flip face up.
      const faceDown = Math.min(3, Math.max(0, d.length - 1));
      for (let k = 0; k < faceDown; k++) {
        pot.push(d.shift()!);
      }
      const up = d.shift()!;
      finalCards[id] = up;
      pot.push(up);
      nextContenders.push(id);
    }

    if (nextContenders.length === 0) {
      // Every tied army ran completely out: pick winner deterministically from tied list.
      winnerId = rng.pick(tied);
      break;
    }
    if (nextContenders.length === 1) {
      contenders = nextContenders;
      winnerId = nextContenders[0]!;
      break;
    }
    contenders = nextContenders;
  }

  // Shuffle pot before placing on the bottom of winner's deck to prevent endless cycles.
  const shuffledPot = shuffle(rng, pot);
  decks[winnerId]!.push(...shuffledPot);

  const nextClash = s.clash + 1;
  const nextQueued: Record<string, number> = {};
  for (const id of s.ids) {
    const left = (s.queued[id] ?? 0) - (alive.includes(id) ? 1 : 0);
    nextQueued[id] = (decks[id]?.length ?? 0) > 0 ? Math.max(0, left) : 0;
  }

  const nextHistory: Record<string, number[]> = {};
  for (const id of s.ids) {
    nextHistory[id] = [...(s.history[id] ?? []), decks[id]?.length ?? 0];
  }

  const nextClashesWon = {
    ...s.clashesWon,
    [winnerId]: (s.clashesWon[winnerId] ?? 0) + 1,
  };
  const nextWars = s.warsCount + (warDepth > 0 ? 1 : 0);
  const nextBiggest =
    pot.length > s.biggestPot.size
      ? { size: pot.length, winnerId, clash: nextClash }
      : s.biggestPot;

  const summary: ClashSummary = {
    clash: nextClash,
    initialCards,
    finalCards,
    deciders: contenders,
    warDepth,
    potSize: pot.length,
    winnerId,
    shortIds,
  };

  const recapEvent: RecapEvent | null =
    warDepth > 0 || nextClash % 5 === 0 || aliveOf(decks, s.ids).length <= 1
      ? {
          round: nextClash,
          text:
            warDepth > 0
              ? `War! {${winnerId}} took ${pot.length} cards (${warDepth}x battle).`
              : `{${winnerId}} won clash ${nextClash} (+${pot.length} cards).`,
          tag: warDepth > 0 ? 'War' : `+${pot.length}`,
          tone: 'good',
          key: warDepth > 0,
        }
      : null;

  const done = aliveOf(decks, s.ids).length <= 1 || nextClash >= s.maxClashes;

  return {
    ...s,
    clash: nextClash,
    phase: done ? 'over' : 'march',
    decks,
    queued: nextQueued,
    lastClash: summary,
    history: nextHistory,
    warsCount: nextWars,
    biggestPot: nextBiggest,
    clashesWon: nextClashesWon,
    recap: recapEvent ? [...s.recap, recapEvent] : s.recap,
  };
}

function drainQueuedClashes(s: WarState, rng: Rng): WarState {
  let cur = s;
  let guard = 0;
  while (cur.phase === 'march' && guard++ < 5) {
    const alive = aliveOf(cur.decks, cur.ids);
    if (alive.length <= 1) {
      cur = { ...cur, phase: 'over' };
      break;
    }
    if (!alive.every((id) => (cur.queued[id] ?? 0) > 0)) break;
    cur = resolveOneClash(cur, rng);
    // Stop early right after a war so everyone sees the big battle moment, and clear queues so play resumes cleanly.
    if (cur.lastClash && cur.lastClash.warDepth > 0) {
      cur = {
        ...cur,
        queued: Object.fromEntries(cur.ids.map((id) => [id, 0])),
      };
      break;
    }
  }
  return cur;
}

/** How long the others wait for an army that hasn't marched before it marches by itself. */
export const MARCH_MS = 20_000;

/** The wait starts afresh with each clash, once somebody has marched. */
function withDeadline(prev: WarState, next: WarState, now: number): WarState {
  const waiting =
    next.phase === 'march' &&
    aliveOf(next.decks, next.ids).some((id) => (next.queued[id] ?? 0) > 0);
  if (!waiting) return { ...next, deadline: null };
  const same = prev.clash === next.clash && prev.deadline;
  return { ...next, deadline: same ? prev.deadline : now + MARCH_MS };
}

function buildResult(s: WarState): GameResult | null {
  if (s.clash === 0) return null;
  const counts = countsOf(s.decks, s.ids);
  const ranked = [...s.ids].sort((a, b) => (counts[b] ?? 0) - (counts[a] ?? 0));
  const top = counts[ranked[0]!] ?? 0;
  const winners = s.ids.filter((id) => (counts[id] ?? 0) === top);

  const race = raceStory({
    series: s.ids.map((playerId) => ({
      playerId,
      points: s.history[playerId] ?? [0],
    })),
    winners,
    step: 'clash',
    title: 'Cards held',
    unit: ' cards',
  });

  const facts: StoryFact[] = [];
  if (s.biggestPot.winnerId && s.biggestPot.size > s.ids.length) {
    facts.push({
      label: 'Biggest spoils',
      text: `{${s.biggestPot.winnerId}} claimed ${s.biggestPot.size} cards on clash ${s.biggestPot.clash}.`,
      playerIds: [s.biggestPot.winnerId],
      tone: 'good',
    });
  }
  if (s.warsCount > 0) {
    facts.push({
      label: 'Wars fought',
      text: `${s.warsCount} ${s.warsCount === 1 ? 'war' : 'wars'} broke out across ${s.clash} clashes.`,
    });
  }

  return {
    // All level is a draw, not a shared win.
    winners: winners.length === s.ids.length ? [] : winners,
    summary:
      winners.length > 1
        ? `Tied at ${top} cards`
        : top === TOTAL_CARDS
          ? 'Captured all 52 cards'
          : `Held ${top} cards after ${s.clash} clashes`,
    reveal: {
      ids: s.ids,
      counts,
      clashes: s.clash,
      maxClashes: s.maxClashes,
      warsCount: s.warsCount,
      biggestPotSize: s.biggestPot.size,
    } satisfies WarReveal,
    roundName: 'Clash',
    recap: s.recap,
    standings: s.ids.map((playerId) => ({
      playerId,
      outcome:
        winners.length === s.ids.length ? 'draw' : winners.includes(playerId) ? 'win' : 'loss',
    })),
    stats: {
      columns: ['Cards', 'Clashes won'],
      rows: ranked.map((id) => ({
        playerId: id,
        values: [counts[id] ?? 0, s.clashesWon[id] ?? 0],
      })),
    },
    story: buildStory({
      race,
      headlines: [
        { label: 'Clashes', value: `${s.clash}`, detail: `of ${s.maxClashes}` },
        { label: 'Wars', value: `${s.warsCount}` },
      ],
      facts,
    }),
  };
}

export const war: GameModule<WarState, WarAction, WarPlayerView, WarTableView, WarOptions> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: () => ({ length: 'quick' }),

  setup({ playerIds, options, rng }) {
    if (playerIds.length < 2 || playerIds.length > 4) {
      throw new GameError('BAD_PLAYER_COUNT', 'War takes 2 to 4 players.');
    }
    const shuffled = shuffle(rng, deck(52));
    const decks: Record<string, Code[]> = Object.fromEntries(playerIds.map((id) => [id, []]));
    shuffled.forEach((card, i) => {
      const id = playerIds[i % playerIds.length]!;
      decks[id]!.push(card);
    });
    const maxClashes = options.length === 'full' ? FULL_MAX_CLASHES : QUICK_MAX_CLASHES;
    return {
      ids: [...playerIds],
      length: options.length,
      maxClashes,
      clash: 0,
      phase: 'march',
      decks,
      queued: Object.fromEntries(playerIds.map((id) => [id, 0])),
      lastClash: null,
      history: Object.fromEntries(playerIds.map((id) => [id, [decks[id]!.length]])),
      warsCount: 0,
      biggestPot: { size: 0, winnerId: null, clash: 0 },
      clashesWon: Object.fromEntries(playerIds.map((id) => [id, 0])),
      recap: [],
    };
  },

  getPlayerView: toPlayerView,
  getTableView: toTableView,

  applyAction(s, playerId, action, rng, now) {
    if (s.phase === 'over') throw new GameError('GAME_OVER', 'This game is over.');
    if (!s.ids.includes(playerId)) throw new GameError('NOT_SEATED', 'You are not seated.');
    const alive = aliveOf(s.decks, s.ids);
    if (!alive.includes(playerId)) {
      throw new GameError('NO_CARDS', 'Your army has no cards left.');
    }
    if (action.clash !== s.clash) {
      // If a player clicked March 5 and queued more, stale clash number can happen only on race; reject cleanly.
      throw new GameError('STALE', 'That clash has already moved on.');
    }

    const updated: WarState = {
      ...s,
      queued: {
        ...s.queued,
        [playerId]: Math.min(5, Math.max(s.queued[playerId] ?? 0, action.count)),
      },
    };
    return withDeadline(s, drainQueuedClashes(updated, rng), now);
  },

  // A phone that has gone dark must not hold up the battle.
  nextTimer: (s) => (s.deadline ? { id: `march:${s.clash}`, at: s.deadline } : null),

  onTimer(s, timerId, rng, now) {
    if (!s.deadline || now < s.deadline || timerId !== `march:${s.clash}`) return s;
    const queued = Object.fromEntries(
      s.ids.map((id) => [id, (s.decks[id]?.length ?? 0) > 0 ? Math.max(1, s.queued[id] ?? 0) : 0]),
    );
    return withDeadline(s, drainQueuedClashes({ ...s, queued }, rng), now);
  },

  waitingOn(s) {
    if (s.phase === 'over') return [];
    const alive = aliveOf(s.decks, s.ids);
    return alive.filter((id) => (s.queued[id] ?? 0) === 0);
  },

  announce(prev, next) {
    if (!prev || next.clash <= prev.clash || !next.lastClash) return [];
    if (next.lastClash.warDepth > 0 && next.lastClash.winnerId) {
      return [
        `War on clash ${next.lastClash.clash}! {${next.lastClash.winnerId}} took ${next.lastClash.potSize} cards.`,
      ];
    }
    return [];
  },

  getResult: (s) => (s.phase === 'over' ? buildResult(s) : null),
  partialResult: buildResult,

  botDelayMs: 1200,
  bot: ({ view, playerId, level, rng }) => chooseAction(view, playerId, level, rng),
};
