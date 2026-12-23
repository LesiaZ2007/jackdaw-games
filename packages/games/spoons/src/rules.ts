import { deck, shuffle, type Code } from '@jackdaw/cards';
import {
  GameError,
  type GameModule,
  type GameResult,
  type GameTimer,
  type RecapEvent,
  type Rng,
  type StoryFact,
} from '@jackdaw/engine';
import { z } from 'zod';
import { chooseAction } from './bot';
import { meta } from './meta';

export const GRAB_WINDOW_MS = 6000;
export const MIN_REACTION_MS = 120;
export const SPOON_WORD = 'SPOON';

export function hasFourOfAKind(hand: readonly Code[]): boolean {
  if (hand.length !== 4) return false;
  const r = hand[0]![0];
  return hand.every((c) => c[0] === r);
}

export function letterWord(maxLetters: number): string {
  return SPOON_WORD.slice(0, maxLetters);
}

export const optionsSchema = z.object({
  beatSec: z.enum(['5', '8', '12']).default('8').describe('Beat length'),
  letters: z.enum(['3', '5']).default('5').describe('Letters to lose'),
});
export type SpoonsOptions = z.infer<typeof optionsSchema>;

export const actionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('pass'),
    round: z.number().int().min(1),
    beat: z.number().int().min(1),
    card: z.string().length(2),
  }),
  z.object({
    type: z.literal('grab'),
    round: z.number().int().min(1),
    beat: z.number().int().min(1),
    spoonIndex: z.number().int().min(0).max(7).optional(),
    reactionMs: z.number().finite().min(0).max(60_000).optional(),
  }),
  z.object({
    type: z.literal('next'),
    round: z.number().int().min(1),
  }),
]);
export type SpoonsAction = z.infer<typeof actionSchema>;

export type SpoonsPhase = 'beat' | 'grab' | 'roundEnd' | 'over';

export interface GrabEntry {
  playerId: string;
  spoonIndex: number;
  reactionMs: number;
  serverAt: number;
}

export interface RoundOutcome {
  round: number;
  starterId: string;
  losers: string[];
  eliminated: string[];
  order: { playerId: string; reactionMs: number; wonSpoon: boolean }[];
}

export interface SpoonsState {
  ids: string[];
  beatSec: number;
  maxLetters: number;
  round: number;
  beat: number;
  phase: SpoonsPhase;
  /** Letter count per player (reaching maxLetters eliminates them). */
  letters: Record<string, number>;
  /** Server-only deck and discard pile. Never sent to any client. */
  drawDeck: Code[];
  discardPile: Code[];
  /** Server-only 4-card hands. Never sent whole to clients. */
  hands: Record<string, Code[]>;
  /** Server-only chosen card to pass left for the current beat. Never leaked! */
  passPicks: Record<string, Code>;
  /** Number of spoons on the table this round (aliveIds.length - 1). */
  spoonsCount: number;
  /** Deadline timestamp (ms) for current beat or grab window. */
  deadline: number | null;
  /** Live grab tracking (public once phase === 'grab'). */
  grabStarter: string | null;
  grabStartedAt: number | null;
  grabs: GrabEntry[];
  /** Monotonic counter incremented when a grab begins or a round ends (for VerdictMoment). */
  eventCount: number;
  /** Monotonic counter for false grabs. */
  falseGrabCount: number;
  lastFalseGrabber: string | null;
  /** Stats tracked across the game. */
  spoonsGrabbed: Record<string, number>;
  falseGrabs: Record<string, number>;
  /** The beat (`round:beat`) of each player's latest false grab: a tap sent twice costs one letter. */
  falseBeat?: Record<string, string>;
  fastestGrab: Record<string, number>;
  lastOutcome: RoundOutcome | null;
  recap: RecapEvent[];
}

/** Strictly public table view: zero hands, zero pass picks, zero deck/discard order. */
export interface SpoonsTableView {
  ids: string[];
  aliveIds: string[];
  beatSec: number;
  maxLetters: number;
  round: number;
  beat: number;
  phase: SpoonsPhase;
  letters: Record<string, number>;
  spoonsCount: number;
  passedIds: string[];
  deadline: number | null;
  grabStarter: string | null;
  grabStartedAt: number | null;
  grabs: { playerId: string; spoonIndex: number; reactionMs: number }[];
  eventCount: number;
  falseGrabCount: number;
  lastFalseGrabber: string | null;
  lastOutcome: RoundOutcome | null;
}

/** Private player view adds only this player's own 4-card hand and chosen pass card. */
export interface SpoonsPlayerView extends SpoonsTableView {
  hand: Code[];
  myPass: Code | null;
  canStartGrab: boolean;
}

export interface SpoonsReveal {
  ids: string[];
  letters: Record<string, number>;
  maxLetters: number;
  spoonsGrabbed: Record<string, number>;
  falseGrabs: Record<string, number>;
  rounds: number;
}

export function alivePlayers(s: Pick<SpoonsState, 'ids' | 'letters' | 'maxLetters'>): string[] {
  return s.ids.filter((id) => (s.letters[id] ?? 0) < s.maxLetters);
}

/** Ranks in play beyond one per player still in. */
export const SPARE_RANKS = 1;

function dealRound(
  ids: string[],
  letters: Record<string, number>,
  maxLetters: number,
  round: number,
  beatSec: number,
  rng: Rng,
  now: number,
): Pick<
  SpoonsState,
  | 'round'
  | 'beat'
  | 'phase'
  | 'drawDeck'
  | 'discardPile'
  | 'hands'
  | 'passPicks'
  | 'spoonsCount'
  | 'deadline'
  | 'grabStarter'
  | 'grabStartedAt'
  | 'grabs'
> {
  const alive = ids.filter((id) => (letters[id] ?? 0) < maxLetters);
  // Only as many ranks as there are players, plus a few spare: with the whole deck in play, four
  // of a kind can take hundreds of passes to turn up.
  const spades = deck(52).filter((c) => c[1] === 's');
  const inPlay = new Set(
    shuffle(rng, spades)
      .slice(0, alive.length + SPARE_RANKS)
      .map((c) => c[0]),
  );
  const shuffled = shuffle(
    rng,
    deck(52).filter((c) => inPlay.has(c[0])),
  );
  const hands: Record<string, Code[]> = {};
  let cursor = 0;
  for (const id of ids) {
    if (alive.includes(id)) {
      hands[id] = shuffled.slice(cursor, cursor + 4);
      cursor += 4;
    } else {
      hands[id] = [];
    }
  }
  return {
    round,
    beat: 1,
    phase: 'beat',
    drawDeck: shuffled.slice(cursor),
    discardPile: [],
    hands,
    passPicks: {},
    spoonsCount: Math.max(1, alive.length - 1),
    deadline: now + beatSec * 1000,
    grabStarter: null,
    grabStartedAt: null,
    grabs: [],
  };
}

function dealNext(s: SpoonsState, rng: Rng, now: number): SpoonsState {
  return {
    ...s,
    ...dealRound(s.ids, s.letters, s.maxLetters, s.round + 1, s.beatSec, rng, now),
  };
}

function toTableView(s: SpoonsState): SpoonsTableView {
  return {
    ids: s.ids,
    aliveIds: alivePlayers(s),
    beatSec: s.beatSec,
    maxLetters: s.maxLetters,
    round: s.round,
    beat: s.beat,
    phase: s.phase,
    letters: { ...s.letters },
    spoonsCount: s.spoonsCount,
    passedIds: Object.keys(s.passPicks),
    deadline: s.deadline,
    grabStarter: s.grabStarter,
    grabStartedAt: s.grabStartedAt,
    grabs: s.grabs.map(({ playerId, spoonIndex, reactionMs }) => ({
      playerId,
      spoonIndex,
      reactionMs,
    })),
    eventCount: s.eventCount,
    falseGrabCount: s.falseGrabCount,
    lastFalseGrabber: s.lastFalseGrabber,
    lastOutcome: s.lastOutcome,
  };
}

function toPlayerView(s: SpoonsState, playerId: string): SpoonsPlayerView {
  const base = toTableView(s);
  const hand = [...(s.hands[playerId] ?? [])];
  return {
    ...base,
    hand,
    myPass: s.passPicks[playerId] ?? null,
    canStartGrab: s.phase === 'beat' && base.aliveIds.includes(playerId) && hasFourOfAKind(hand),
  };
}

function advanceBeat(s: SpoonsState, rng: Rng, now: number): SpoonsState {
  const alive = alivePlayers(s);
  const picks: Record<string, Code> = { ...s.passPicks };

  // Any alive player who didn't pick passes a random card from their hand.
  for (const id of alive) {
    if (!picks[id]) {
      const h = s.hands[id] ?? [];
      if (h.length > 0) picks[id] = rng.pick(h);
    }
  }

  let draw = [...s.drawDeck];
  let discard = [...s.discardPile];
  if (draw.length === 0 && discard.length > 0) {
    draw = shuffle(rng, discard);
    discard = [];
  }

  // Last alive player's passed card goes to discard; first alive player receives one fresh card
  // from draw deck so cards circulate cleanly and nobody gets locked out of four of a kind.
  const lastId = alive[alive.length - 1]!;
  if (picks[lastId]) discard.push(picks[lastId]!);
  const fresh = draw.length > 0 ? draw.shift()! : discard.shift()!;

  const nextHands: Record<string, Code[]> = { ...s.hands };
  for (let i = 0; i < alive.length; i++) {
    const id = alive[i]!;
    const passed = picks[id]!;
    const kept = (s.hands[id] ?? []).filter((c) => c !== passed);
    const received = i === 0 ? fresh : picks[alive[i - 1]!]!;
    nextHands[id] = [...kept, received];
  }

  return {
    ...s,
    beat: s.beat + 1,
    hands: nextHands,
    drawDeck: draw,
    discardPile: discard,
    passPicks: {},
    deadline: now + s.beatSec * 1000,
  };
}

/** How long a round's result stays up before the next round is dealt by itself. */
export const RESULT_MS = 9000;

function settleGrab(s: SpoonsState, now: number): SpoonsState {
  const alive = alivePlayers(s);
  const sorted = [...s.grabs].sort(
    (a, b) =>
      a.reactionMs - b.reactionMs ||
      a.serverAt - b.serverAt ||
      s.ids.indexOf(a.playerId) - s.ids.indexOf(b.playerId),
  );
  const grabbedIds = new Set(sorted.map((g) => g.playerId));
  const missing = alive.filter((id) => !grabbedIds.has(id));

  // Players who didn't grab at all lose this round. If everyone grabbed, the slowest one loses.
  const losers =
    missing.length > 0 ? missing : sorted.length > 0 ? [sorted[sorted.length - 1]!.playerId] : [];
  const winnerIds = new Set(alive.filter((id) => !losers.includes(id)));

  const nextLetters = { ...s.letters };
  const nextSpoons = { ...s.spoonsGrabbed };
  const nextFastest = { ...s.fastestGrab };
  const eliminated: string[] = [];

  for (const l of losers) {
    nextLetters[l] = (nextLetters[l] ?? 0) + 1;
    if (nextLetters[l]! >= s.maxLetters) eliminated.push(l);
  }
  for (const w of winnerIds) {
    nextSpoons[w] = (nextSpoons[w] ?? 0) + 1;
  }
  for (const g of sorted) {
    if (
      g.playerId !== s.grabStarter &&
      winnerIds.has(g.playerId) &&
      (nextFastest[g.playerId] === undefined || g.reactionMs < nextFastest[g.playerId]!)
    ) {
      nextFastest[g.playerId] = g.reactionMs;
    }
  }

  const order = [
    ...sorted.map((g) => ({
      playerId: g.playerId,
      reactionMs: g.reactionMs,
      wonSpoon: winnerIds.has(g.playerId),
    })),
    ...missing.map((id) => ({
      playerId: id,
      reactionMs: GRAB_WINDOW_MS,
      wonSpoon: false,
    })),
  ];

  const remaining = s.ids.filter((id) => (nextLetters[id] ?? 0) < s.maxLetters);
  const outcome: RoundOutcome = {
    round: s.round,
    starterId: s.grabStarter ?? sorted[0]?.playerId ?? alive[0]!,
    losers,
    eliminated,
    order,
  };

  const word = letterWord(s.maxLetters);
  const recapEvent: RecapEvent = {
    round: s.round,
    text:
      losers.length === 1
        ? `{${outcome.starterId}} grabbed first. {${losers[0]}} took ${word[(nextLetters[losers[0]!] ?? 1) - 1] ?? 'a letter'}.`
        : `{${outcome.starterId}} grabbed first. ${losers.map((id) => `{${id}}`).join(' & ')} missed a spoon.`,
    tag: eliminated.length > 0 ? 'Out' : 'Spoon',
    tone: eliminated.length > 0 ? 'bad' : 'good',
    key: eliminated.length > 0,
  };

  return {
    ...s,
    phase: remaining.length <= 1 ? 'over' : 'roundEnd',
    letters: nextLetters,
    spoonsGrabbed: nextSpoons,
    fastestGrab: nextFastest,
    deadline: remaining.length <= 1 ? null : now + RESULT_MS,
    eventCount: s.eventCount + 1,
    lastOutcome: outcome,
    recap: [...s.recap, recapEvent],
  };
}

function buildResult(s: SpoonsState): GameResult | null {
  const alive = alivePlayers(s);
  if (!s.lastOutcome && s.falseGrabCount === 0) return null;

  const ranked = [...s.ids].sort(
    (a, b) =>
      (s.letters[a] ?? 0) - (s.letters[b] ?? 0) ||
      (s.spoonsGrabbed[b] ?? 0) - (s.spoonsGrabbed[a] ?? 0),
  );
  const fewest = s.letters[ranked[0]!] ?? 0;
  const winners =
    alive.length === 1 ? alive : s.ids.filter((id) => (s.letters[id] ?? 0) === fewest);

  const facts: StoryFact[] = [];
  const fastestEntry = Object.entries(s.fastestGrab).sort((a, b) => a[1] - b[1])[0];
  if (fastestEntry) {
    facts.push({
      label: 'Quickest hands',
      text: `{${fastestEntry[0]}} grabbed a spoon in ${fastestEntry[1]} ms.`,
      playerIds: [fastestEntry[0]],
      tone: 'good',
    });
  }
  const mostFalse = Object.entries(s.falseGrabs)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])[0];
  if (mostFalse) {
    facts.push({
      label: 'False starts',
      text: `{${mostFalse[0]}} jumped early ${mostFalse[1]} ${mostFalse[1] === 1 ? 'time' : 'times'}.`,
      playerIds: [mostFalse[0]],
      tone: 'bad',
    });
  }

  return {
    // All level is a draw, not a shared win.
    winners: winners.length === s.ids.length ? [] : winners,
    summary:
      winners.length === 1
        ? 'Last player standing with a spoon'
        : `Tied with fewest letters (${fewest})`,
    reveal: {
      ids: s.ids,
      letters: { ...s.letters },
      maxLetters: s.maxLetters,
      spoonsGrabbed: { ...s.spoonsGrabbed },
      falseGrabs: { ...s.falseGrabs },
      rounds: s.round,
    } satisfies SpoonsReveal,
    roundName: 'Round',
    recap: s.recap,
    standings: s.ids.map((playerId) => ({
      playerId,
      outcome:
        winners.length === s.ids.length ? 'draw' : winners.includes(playerId) ? 'win' : 'loss',
    })),
    stats: {
      columns: ['Letters', 'Spoons'],
      rows: ranked.map((id) => ({
        playerId: id,
        values: [
          letterWord(s.maxLetters).slice(0, s.letters[id] ?? 0) || 'None',
          s.spoonsGrabbed[id] ?? 0,
        ],
      })),
    },
    story: {
      headlines: [
        { label: 'Rounds', value: `${s.round}` },
        { label: 'Letters to lose', value: letterWord(s.maxLetters) },
      ],
      bars: [
        {
          title: 'Spoons won',
          rows: ranked.map((playerId) => ({
            playerId,
            value: s.spoonsGrabbed[playerId] ?? 0,
          })),
        },
      ],
      facts,
    },
  };
}

export const spoons: GameModule<
  SpoonsState,
  SpoonsAction,
  SpoonsPlayerView,
  SpoonsTableView,
  SpoonsOptions
> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: () => ({ beatSec: '8', letters: '5' }),

  setup({ playerIds, options, rng, now }) {
    if (playerIds.length < 3 || playerIds.length > 8) {
      throw new GameError('BAD_PLAYER_COUNT', 'Spoons takes 3 to 8 players.');
    }
    const beatSec = Number(options.beatSec);
    const maxLetters = Number(options.letters);
    const letters = Object.fromEntries(playerIds.map((id) => [id, 0]));
    const dealt = dealRound(playerIds, letters, maxLetters, 1, beatSec, rng, now);
    return {
      ids: [...playerIds],
      beatSec,
      maxLetters,
      letters,
      ...dealt,
      eventCount: 0,
      falseGrabCount: 0,
      lastFalseGrabber: null,
      spoonsGrabbed: Object.fromEntries(playerIds.map((id) => [id, 0])),
      falseGrabs: Object.fromEntries(playerIds.map((id) => [id, 0])),
      fastestGrab: {},
      lastOutcome: null,
      recap: [],
    };
  },

  getPlayerView: toPlayerView,
  getTableView: toTableView,

  applyAction(s, playerId, action, rng, now) {
    if (s.phase === 'over') throw new GameError('GAME_OVER', 'This game is over.');
    if (!s.ids.includes(playerId)) throw new GameError('NOT_SEATED', 'You are not seated.');
    const alive = alivePlayers(s);

    if (action.type === 'next') {
      if (s.phase !== 'roundEnd') throw new GameError('BAD_PHASE', 'Not between rounds.');
      if (action.round !== s.round) throw new GameError('STALE', 'That round already moved on.');
      return dealNext(s, rng, now);
    }

    if (!alive.includes(playerId)) {
      throw new GameError('ELIMINATED', 'You are out of this game.');
    }
    if (action.round !== s.round || action.beat !== s.beat) {
      throw new GameError('STALE', 'That beat has already moved on.');
    }

    if (action.type === 'pass') {
      if (s.phase !== 'beat') throw new GameError('BAD_PHASE', 'Grab a spoon right now.');
      if (playerId in s.passPicks)
        throw new GameError('ALREADY_PASSED', 'You already chose a card.');
      const hand = s.hands[playerId] ?? [];
      if (!hand.includes(action.card as Code)) {
        throw new GameError('CARD_NOT_IN_HAND', 'That card is not in your hand.');
      }
      const nextPicks = { ...s.passPicks, [playerId]: action.card as Code };
      const updated: SpoonsState = { ...s, passPicks: nextPicks };
      if (alive.every((id) => id in nextPicks)) {
        return advanceBeat(updated, rng, now);
      }
      return updated;
    }

    if (action.type === 'grab') {
      if (s.phase === 'beat') {
        const hand = s.hands[playerId] ?? [];
        if (hasFourOfAKind(hand)) {
          const pickedSpoon =
            action.spoonIndex !== undefined && action.spoonIndex < s.spoonsCount
              ? action.spoonIndex
              : 0;
          return {
            ...s,
            phase: 'grab',
            grabStarter: playerId,
            grabStartedAt: now,
            deadline: now + GRAB_WINDOW_MS,
            grabs: [{ playerId, spoonIndex: pickedSpoon, reactionMs: 0, serverAt: now }],
            eventCount: s.eventCount + 1,
          };
        }

        // False grab penalty: player takes a letter and play continues.
        const beatKey = `${s.round}:${s.beat}`;
        if (s.falseBeat?.[playerId] === beatKey) {
          throw new GameError('ALREADY_GRABBED', 'You already took a letter for that.');
        }
        const falseBeat = { ...s.falseBeat, [playerId]: beatKey };
        const nextLetters = { ...s.letters, [playerId]: (s.letters[playerId] ?? 0) + 1 };
        const nextFalse = { ...s.falseGrabs, [playerId]: (s.falseGrabs[playerId] ?? 0) + 1 };
        const remaining = s.ids.filter((id) => (nextLetters[id] ?? 0) < s.maxLetters);
        const letter = letterWord(s.maxLetters)[nextLetters[playerId]! - 1] ?? 'a letter';
        const recapEvent: RecapEvent = {
          round: s.round,
          text: `{${playerId}} grabbed early and took ${letter}.`,
          tag: 'False grab',
          tone: 'bad',
        };

        if (remaining.length <= 1) {
          return {
            ...s,
            phase: 'over',
            letters: nextLetters,
            falseGrabs: nextFalse,
            falseBeat,
            falseGrabCount: s.falseGrabCount + 1,
            lastFalseGrabber: playerId,
            deadline: null,
            recap: [...s.recap, recapEvent],
          };
        }

        // If the false grab eliminated them, start a fresh round cleanly so spoon count matches.
        if (nextLetters[playerId]! >= s.maxLetters) {
          const dealt = dealRound(
            s.ids,
            nextLetters,
            s.maxLetters,
            s.round + 1,
            s.beatSec,
            rng,
            now,
          );
          return {
            ...s,
            ...dealt,
            letters: nextLetters,
            falseGrabs: nextFalse,
            falseBeat,
            falseGrabCount: s.falseGrabCount + 1,
            lastFalseGrabber: playerId,
            recap: [...s.recap, recapEvent],
          };
        }

        return {
          ...s,
          letters: nextLetters,
          falseGrabs: nextFalse,
          falseBeat,
          falseGrabCount: s.falseGrabCount + 1,
          lastFalseGrabber: playerId,
          recap: [...s.recap, recapEvent],
        };
      }

      if (s.phase === 'grab') {
        if (s.grabs.some((g) => g.playerId === playerId)) {
          throw new GameError('ALREADY_GRABBED', 'You already grabbed a spoon.');
        }
        // Tapped before this phone had seen the race: a second four of a kind counts, a lucky false
        // start doesn't. It costs nothing, and they can grab again once they see it.
        if (action.reactionMs === undefined && !hasFourOfAKind(s.hands[playerId] ?? [])) {
          throw new GameError('STALE', 'The race had only just started. Grab again!');
        }
        const elapsed = Math.max(MIN_REACTION_MS, now - (s.grabStartedAt ?? now));
        const reported = action.reactionMs;
        const clampedMs =
          reported !== undefined
            ? Math.max(MIN_REACTION_MS, Math.min(elapsed, Math.round(reported)))
            : elapsed;

        const taken = new Set(s.grabs.map((g) => g.spoonIndex));
        let spoonIndex = action.spoonIndex;
        if (spoonIndex === undefined || spoonIndex >= s.spoonsCount || taken.has(spoonIndex)) {
          // Assign first open spoon visually (or the last slot index if everyone already grabbed visually).
          let free = -1;
          for (let i = 0; i < s.spoonsCount; i++) {
            if (!taken.has(i)) {
              free = i;
              break;
            }
          }
          spoonIndex = free >= 0 ? free : s.spoonsCount - 1;
        }

        const nextGrabs = [
          ...s.grabs,
          { playerId, spoonIndex, reactionMs: clampedMs, serverAt: now },
        ];
        const updated: SpoonsState = { ...s, grabs: nextGrabs };
        if (alive.every((id) => nextGrabs.some((g) => g.playerId === id))) {
          return settleGrab(updated, now);
        }
        return updated;
      }

      throw new GameError('BAD_PHASE', 'Cannot grab a spoon right now.');
    }

    throw new GameError('BAD_ACTION', 'Unknown action.');
  },

  nextTimer(s): GameTimer | null {
    if (s.deadline === null) return null;
    if (s.phase === 'beat') return { id: `beat:${s.round}:${s.beat}`, at: s.deadline };
    if (s.phase === 'grab') return { id: `grab:${s.round}:${s.beat}`, at: s.deadline };
    if (s.phase === 'roundEnd') return { id: `next:${s.round}`, at: s.deadline };
    return null;
  },

  onTimer(s, timerId, rng, now) {
    if (s.deadline === null || now < s.deadline) return s;
    if (s.phase === 'beat' && timerId === `beat:${s.round}:${s.beat}`) {
      return advanceBeat(s, rng, now);
    }
    if (s.phase === 'grab' && timerId === `grab:${s.round}:${s.beat}`) {
      return settleGrab(s, now);
    }
    if (s.phase === 'roundEnd' && timerId === `next:${s.round}`) return dealNext(s, rng, now);
    return s;
  },

  waitingOn(s) {
    if (s.phase === 'over') return [];
    const alive = alivePlayers(s);
    if (s.phase === 'beat') return alive.filter((id) => !(id in s.passPicks));
    if (s.phase === 'grab') {
      const grabbed = new Set(s.grabs.map((g) => g.playerId));
      return alive.filter((id) => !grabbed.has(id));
    }
    return [];
  },

  announce(prev, next) {
    if (!prev) return [];
    if (prev.phase === 'beat' && next.phase === 'grab' && next.grabStarter) {
      return [`{${next.grabStarter}} has four of a kind and grabbed a spoon!`];
    }
    if (next.falseGrabCount > prev.falseGrabCount && next.lastFalseGrabber) {
      return [`{${next.lastFalseGrabber}} grabbed too early and took a letter.`];
    }
    if (next.phase !== 'beat' && prev.lastOutcome !== next.lastOutcome && next.lastOutcome) {
      const lo = next.lastOutcome;
      return lo.losers.length > 0
        ? [`${lo.losers.map((id) => `{${id}}`).join(' & ')} missed a spoon.`]
        : [];
    }
    return [];
  },

  getResult: (s) => (s.phase === 'over' ? buildResult(s) : null),
  partialResult: buildResult,

  // Everyone passes and grabs at once, so each bot keeps its own clock instead of taking turns.
  realTime: true,
  botDelayMs: 400,
  bot: ({ view, playerId, level, rng, now }) => chooseAction(view, playerId, level, rng, now),
};
