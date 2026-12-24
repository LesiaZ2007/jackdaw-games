import {
  GameError,
  raceStory,
  type GameModule,
  type GameResult,
  type GameTimer,
  type RecapEvent,
  type Rng,
  type StoryFact,
} from '@jackdaw/engine';
import { z } from 'zod';
import { chooseAction } from './bot';
import { DESC_BY_ID, DESC_CARDS, THING_BY_ID, THING_CARDS } from './cards';
import { meta } from './meta';

export const HAND_SIZE = 7;
export const ROUND_TIMER_MS = 60_000;

export const optionsSchema = z.object({
  target: z.enum(['3', '5', '7']).default('5').describe('First to'),
  mode: z.enum(['judge', 'vote']).default('judge').describe('Picking'),
  timer: z.enum(['off', '60']).default('off').describe('Timer'),
});
export type BalanceOptions = z.infer<typeof optionsSchema>;

export const actionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('play'),
    round: z.number().int().min(1),
    cardId: z.number().int().min(1).max(THING_CARDS.length),
  }),
  z.object({
    type: z.literal('pick'),
    round: z.number().int().min(1),
    slot: z.number().int().min(0).max(10),
  }),
  z.object({
    type: z.literal('hover'),
    round: z.number().int().min(1),
    slot: z.number().int().min(0).max(10).nullable(),
  }),
  z.object({
    type: z.literal('next'),
    round: z.number().int().min(1),
  }),
]);
export type BalanceAction = z.infer<typeof actionSchema>;

export type BalancePhase = 'play' | 'pick' | 'reveal' | 'over';

export interface PublicDesc {
  id: number;
  word: string;
  syn: [string, string];
}

export interface RevealedSlot {
  /** Index in the shuffled revealed pile (0..n-1). */
  slot: number;
  cardId: number;
  text: string;
  /** Only populated once phase === 'reveal' or 'over'! Strictly hidden during 'pick'. */
  by?: string;
  /** Vote count once revealed in vote mode. */
  votes?: number;
  /** True if this slot won the round. */
  won?: boolean;
}

export interface RoundOutcome {
  round: number;
  desc: PublicDesc;
  winners: string[];
  winningCardText: string;
  winningSlot: number;
  mode: 'judge' | 'vote';
  /** Full mapping revealed ONLY after the pick. */
  entries: { playerId: string; cardText: string; votes?: number; won: boolean }[];
}

export interface BalanceState {
  ids: string[];
  target: number;
  mode: 'judge' | 'vote';
  timed: boolean;
  round: number;
  phase: BalancePhase;
  /** Index into `ids` for current judge (in vote mode rotates as display lead). */
  judgeIdx: number;
  /** Drawn deck indices for describing cards and thing cards (server-only). */
  descDeck: number[];
  thingDeck: number[];
  /** Current round describing card id (public). */
  currentDescId: number;
  /** Server-only hands. Never sent whole to clients. */
  hands: Record<string, number[]>;
  /** Server-only map of playerId -> played cardId for the current round. */
  submissions: Record<string, number>;
  /** Server-only shuffled list of { cardId, by } created when entering 'pick'. */
  pile: { cardId: number; by: string }[];
  /** Server-only votes in vote mode: voterId -> slot index. */
  votes: Record<string, number>;
  /** Public slot the judge is currently considering (for the tilting beam!). */
  consideringSlot: number | null;
  /** Running scores (round wins). */
  scores: Record<string, number>;
  /** Deadline timestamp (ms) for current play/pick phase when timer is enabled. */
  deadline: number | null;
  /** Bumped each time a round resolves (for VerdictMoment). */
  resolvedCount: number;
  lastOutcome: RoundOutcome | null;
  /** Public-safe log (never names who played what before reveal). */
  recap: RecapEvent[];
  /** Score history after each resolved round, for end-of-game race chart. */
  history: Record<string, number[]>;
}

/** Public view safe for TV and every phone. Zero hidden information. */
export interface BalanceTableView {
  ids: string[];
  target: number;
  mode: 'judge' | 'vote';
  timed: boolean;
  round: number;
  phase: BalancePhase;
  judge: string;
  currentDesc: PublicDesc | null;
  /** Player ids who have submitted this round (only in 'play' phase, never their cards). */
  submittedCount: number;
  expectedCount: number;
  /** Players who have already acted this phase (safe boolean status only). */
  actedIds: string[];
  /** Shuffled anonymous cards during 'pick'; with owners during 'reveal'/'over'. */
  revealed: RevealedSlot[];
  consideringSlot: number | null;
  scores: Record<string, number>;
  deadline: number | null;
  resolvedCount: number;
  lastOutcome: RoundOutcome | null;
}

/** Private player view: adds ONLY this player's own hand, submission status, and vote. */
export interface BalancePlayerView extends BalanceTableView {
  hand: number[];
  played: boolean;
  /** This player's own slot index in `revealed` (so vote mode blocks self-voting cleanly). */
  mySlot: number | null;
  myVote: number | null;
}

export interface BalanceReveal {
  ids: string[];
  scores: Record<string, number>;
  target: number;
  mode: 'judge' | 'vote';
  rounds: number;
  lastOutcome: RoundOutcome | null;
}

const publicDesc = (id: number): PublicDesc | null => {
  const c = DESC_BY_ID[id];
  return c ? { id: c.id, word: c.word, syn: c.syn } : null;
};

function drawOne(
  deck: number[],
  fallbackPool: readonly number[],
  rng: Rng,
): { id: number; deck: number[] } {
  if (deck.length > 0) {
    return { id: deck[0]!, deck: deck.slice(1) };
  }
  const reshuffled = rng.shuffle(fallbackPool);
  return { id: reshuffled[0]!, deck: reshuffled.slice(1) };
}

function drawUpTo(
  hand: number[],
  deck: number[],
  count: number,
  /** Cards in anybody's hand, which a reshuffle must leave out. */
  held: ReadonlySet<number>,
  rng: Rng,
): { hand: number[]; deck: number[] } {
  const nextHand = [...hand];
  let nextDeck = deck;
  while (nextHand.length < count) {
    const pool = THING_CARDS.map((c) => c.id).filter(
      (id) => !held.has(id) && !nextHand.includes(id),
    );
    const d = drawOne(nextDeck, pool, rng);
    nextHand.push(d.id);
    nextDeck = d.deck;
  }
  return { hand: nextHand, deck: nextDeck };
}

/** Without a clock, how long a round waits for someone who has gone before it moves on. */
export const BACKSTOP_MS = 180_000;
/** How long a round's result stays up before the next begins by itself. */
export const RESULT_MS = 10_000;

const phaseEnd = (s: Pick<BalanceState, 'timed'>, now: number): number =>
  now + (s.timed ? ROUND_TIMER_MS : BACKSTOP_MS);

/** Players expected to submit a thing card in the current round. */
function submitters(s: Pick<BalanceState, 'ids' | 'mode' | 'judgeIdx'>): string[] {
  if (s.mode === 'vote') return s.ids;
  const judge = s.ids[s.judgeIdx]!;
  return s.ids.filter((id) => id !== judge);
}

function toTableView(s: BalanceState): BalanceTableView {
  const judge = s.ids[s.judgeIdx]!;
  const expected = submitters(s);
  const revealed: RevealedSlot[] =
    s.phase === 'play'
      ? []
      : s.pile.map((entry, slot) => {
          const card = THING_BY_ID[entry.cardId]!;
          if (s.phase === 'pick') {
            // STRICTLY anonymous during pick/vote phase!
            return { slot, cardId: entry.cardId, text: card.text };
          }
          const voteCount =
            s.mode === 'vote' ? Object.values(s.votes).filter((v) => v === slot).length : undefined;
          const won = s.lastOutcome ? s.lastOutcome.winners.includes(entry.by) : false;
          return {
            slot,
            cardId: entry.cardId,
            text: card.text,
            by: entry.by,
            ...(voteCount !== undefined ? { votes: voteCount } : {}),
            won,
          };
        });

  const actedIds =
    s.phase === 'play'
      ? Object.keys(s.submissions)
      : s.phase === 'pick'
        ? s.mode === 'vote'
          ? Object.keys(s.votes)
          : []
        : [];

  return {
    ids: s.ids,
    target: s.target,
    mode: s.mode,
    timed: s.timed,
    round: s.round,
    phase: s.phase,
    judge,
    currentDesc: publicDesc(s.currentDescId),
    submittedCount: Object.keys(s.submissions).length,
    expectedCount: expected.length,
    actedIds,
    revealed,
    consideringSlot: s.consideringSlot,
    scores: { ...s.scores },
    // Only a clock people chose is shown; the safety net and the result's own timer aren't.
    deadline: s.timed && s.phase !== 'reveal' ? s.deadline : null,
    resolvedCount: s.resolvedCount,
    lastOutcome: s.lastOutcome,
  };
}

function toPlayerView(s: BalanceState, playerId: string): BalancePlayerView {
  const base = toTableView(s);
  const mySlot =
    s.phase === 'pick' || s.phase === 'reveal' || s.phase === 'over'
      ? (() => {
          const idx = s.pile.findIndex((p) => p.by === playerId);
          return idx >= 0 ? idx : null;
        })()
      : null;
  return {
    ...base,
    hand: [...(s.hands[playerId] ?? [])],
    played: playerId in s.submissions,
    mySlot,
    myVote: playerId in s.votes ? s.votes[playerId]! : null,
  };
}

function enterPickPhase(s: BalanceState, rng: Rng, now: number): BalanceState {
  // Deterministically shuffle entries so position NEVER leaks submitter identity!
  const entries = Object.entries(s.submissions).map(([by, cardId]) => ({ by, cardId }));
  const pile = rng.shuffle(entries);
  return {
    ...s,
    phase: 'pick',
    pile,
    votes: {},
    consideringSlot: null,
    deadline: phaseEnd(s, now),
  };
}

function resolveRound(s: BalanceState, winningSlots: number[], now: number): BalanceState {
  const desc = publicDesc(s.currentDescId)!;
  const winSet = new Set(winningSlots);
  const winners = s.pile.filter((_, idx) => winSet.has(idx)).map((e) => e.by);

  const nextScores = { ...s.scores };
  for (const w of winners) {
    nextScores[w] = (nextScores[w] ?? 0) + 1;
  }

  const nextHistory: Record<string, number[]> = {};
  for (const id of s.ids) {
    nextHistory[id] = [...(s.history[id] ?? [0]), nextScores[id] ?? 0];
  }

  const firstWinSlot = winningSlots[0] ?? 0;
  const winningCardText = THING_BY_ID[s.pile[firstWinSlot]?.cardId ?? 1]?.text ?? '';

  const outcome: RoundOutcome = {
    round: s.round,
    desc,
    winners,
    winningCardText,
    winningSlot: firstWinSlot,
    mode: s.mode,
    entries: s.pile.map((e, slot) => ({
      playerId: e.by,
      cardText: THING_BY_ID[e.cardId]?.text ?? '',
      votes:
        s.mode === 'vote' ? Object.values(s.votes).filter((v) => v === slot).length : undefined,
      won: winSet.has(slot),
    })),
  };

  const recapEvent: RecapEvent = {
    round: s.round,
    text:
      winners.length > 1
        ? `“${desc.word}”: tied between ${winners.map((w) => `{${w}}`).join(' & ')}`
        : `“${desc.word}”: {${winners[0]}} won with “${winningCardText}”`,
    tag: desc.word,
    tone: 'good',
  };

  const anyoneHitTarget = Object.values(nextScores).some((v) => v >= s.target);

  return {
    ...s,
    phase: anyoneHitTarget ? 'over' : 'reveal',
    scores: nextScores,
    history: nextHistory,
    consideringSlot: firstWinSlot,
    deadline: anyoneHitTarget ? null : now + RESULT_MS,
    resolvedCount: s.resolvedCount + 1,
    lastOutcome: outcome,
    recap: [...s.recap, recapEvent],
  };
}

function startNextRound(s: BalanceState, rng: Rng, now: number): BalanceState {
  let thingDeck = s.thingDeck;
  const nextHands: Record<string, number[]> = { ...s.hands };
  for (const id of s.ids) {
    const held = new Set(Object.values(nextHands).flat());
    const refilled = drawUpTo(s.hands[id] ?? [], thingDeck, HAND_SIZE, held, rng);
    nextHands[id] = refilled.hand;
    thingDeck = refilled.deck;
  }
  const drawn = drawOne(
    s.descDeck,
    DESC_CARDS.map((c) => c.id),
    rng,
  );
  return {
    ...s,
    round: s.round + 1,
    phase: 'play',
    judgeIdx: (s.judgeIdx + 1) % s.ids.length,
    descDeck: drawn.deck,
    thingDeck,
    currentDescId: drawn.id,
    hands: nextHands,
    submissions: {},
    pile: [],
    votes: {},
    consideringSlot: null,
    deadline: phaseEnd(s, now),
  };
}

function buildResult(s: BalanceState): GameResult | null {
  if (s.resolvedCount === 0) return null;
  const ranked = [...s.ids].sort((a, b) => (s.scores[b] ?? 0) - (s.scores[a] ?? 0));
  const top = s.scores[ranked[0]!] ?? 0;
  const winners = s.ids.filter((id) => (s.scores[id] ?? 0) === top);

  const race = raceStory({
    series: s.ids.map((playerId) => ({
      playerId,
      points: s.history[playerId] ?? [0],
    })),
    winners,
    step: 'round',
    title: 'Points won',
    unit: ' points',
  });

  const facts: StoryFact[] = [];
  if (s.lastOutcome) {
    facts.push({
      label: 'Winning pairing',
      text: `“${s.lastOutcome.desc.word}” went to “${s.lastOutcome.winningCardText}”.`,
      playerIds: s.lastOutcome.winners,
      tone: 'good',
    });
  }

  return {
    // All level is a draw, not a shared win.
    winners: winners.length === s.ids.length ? [] : winners,
    summary:
      winners.length > 1
        ? `Tied at ${top} ${top === 1 ? 'round' : 'rounds'}`
        : `Won with ${top} ${top === 1 ? 'round' : 'rounds'}`,
    reveal: {
      ids: s.ids,
      scores: { ...s.scores },
      target: s.target,
      mode: s.mode,
      rounds: s.resolvedCount,
      lastOutcome: s.lastOutcome,
    } satisfies BalanceReveal,
    roundName: 'Round',
    recap: s.recap,
    standings: s.ids.map((playerId) => ({
      playerId,
      outcome:
        winners.length === s.ids.length ? 'draw' : winners.includes(playerId) ? 'win' : 'loss',
    })),
    stats: {
      columns: ['Rounds won'],
      rows: ranked.map((id) => ({
        playerId: id,
        values: [s.scores[id] ?? 0],
      })),
    },
    story: {
      headlines: [
        {
          label: 'Target',
          value: `${s.target}`,
          detail: s.mode === 'vote' ? 'Everyone votes' : 'Rotating judge',
        },
        ...race.headlines.slice(0, 3),
      ],
      charts: [race.chart],
      facts: [...facts, ...race.facts].slice(0, 5),
    },
  };
}

export const balance: GameModule<
  BalanceState,
  BalanceAction,
  BalancePlayerView,
  BalanceTableView,
  BalanceOptions
> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: () => ({ target: '5', mode: 'judge', timer: 'off' }),

  setup({ playerIds, options, rng, now }) {
    if (playerIds.length < 3 || playerIds.length > 10) {
      throw new GameError('BAD_PLAYER_COUNT', 'On Balance takes 3 to 10 players.');
    }
    const descDeck = rng.shuffle(DESC_CARDS.map((c) => c.id));
    let thingDeck = rng.shuffle(THING_CARDS.map((c) => c.id));
    const hands: Record<string, number[]> = {};
    for (const id of playerIds) {
      const dealt = drawUpTo([], thingDeck, HAND_SIZE, new Set(Object.values(hands).flat()), rng);
      hands[id] = dealt.hand;
      thingDeck = dealt.deck;
    }
    const timed = options.timer === '60';
    return {
      ids: [...playerIds],
      target: Number(options.target),
      mode: options.mode,
      timed,
      round: 1,
      phase: 'play',
      judgeIdx: 0,
      descDeck: descDeck.slice(1),
      thingDeck,
      currentDescId: descDeck[0]!,
      hands,
      submissions: {},
      pile: [],
      votes: {},
      consideringSlot: null,
      scores: Object.fromEntries(playerIds.map((id) => [id, 0])),
      deadline: phaseEnd({ timed }, now),
      resolvedCount: 0,
      lastOutcome: null,
      recap: [],
      history: Object.fromEntries(playerIds.map((id) => [id, [0]])),
    };
  },

  getPlayerView: toPlayerView,
  getTableView: toTableView,

  applyAction(s, playerId, action, rng, now) {
    if (s.phase === 'over') throw new GameError('GAME_OVER', 'This game is over.');
    if (!s.ids.includes(playerId)) throw new GameError('NOT_SEATED', 'You are not seated.');
    if (action.round !== s.round) {
      throw new GameError('STALE', 'That round has already moved on.');
    }

    const judge = s.ids[s.judgeIdx]!;

    if (action.type === 'play') {
      if (s.phase !== 'play') throw new GameError('BAD_PHASE', 'Submissions are closed.');
      if (s.mode === 'judge' && playerId === judge) {
        throw new GameError('JUDGE_WAITS', 'You are judging this round.');
      }
      if (playerId in s.submissions) {
        throw new GameError('ALREADY_PLAYED', 'You already played a card.');
      }
      const hand = s.hands[playerId] ?? [];
      if (!hand.includes(action.cardId)) {
        throw new GameError('CARD_NOT_IN_HAND', 'That card is not in your hand.');
      }
      const nextState: BalanceState = {
        ...s,
        hands: { ...s.hands, [playerId]: hand.filter((id) => id !== action.cardId) },
        submissions: { ...s.submissions, [playerId]: action.cardId },
      };
      const expected = submitters(s);
      if (expected.every((id) => id in nextState.submissions)) {
        return enterPickPhase(nextState, rng, now);
      }
      return nextState;
    }

    if (action.type === 'hover') {
      if (s.phase !== 'pick' || s.mode !== 'judge' || playerId !== judge) {
        throw new GameError('BAD_PHASE', 'Only the judge weighs the cards.');
      }
      const validSlot = action.slot === null || (action.slot >= 0 && action.slot < s.pile.length);
      if (!validSlot) return s;
      return { ...s, consideringSlot: action.slot };
    }

    if (action.type === 'pick') {
      if (s.phase !== 'pick') throw new GameError('BAD_PHASE', 'Not picking right now.');
      if (action.slot < 0 || action.slot >= s.pile.length) {
        throw new GameError('BAD_SLOT', 'Pick one of the played cards.');
      }
      if (s.mode === 'judge') {
        if (playerId !== judge) {
          throw new GameError('NOT_JUDGE', 'Only the judge picks in this mode.');
        }
        return resolveRound(s, [action.slot], now);
      }
      // Everyone votes mode
      if (s.pile[action.slot]?.by === playerId) {
        throw new GameError('NO_SELF_VOTE', 'You cannot vote for your own card.');
      }
      if (playerId in s.votes) {
        throw new GameError('ALREADY_VOTED', 'You already voted.');
      }
      const nextVotes = { ...s.votes, [playerId]: action.slot };
      const updated: BalanceState = { ...s, votes: nextVotes };
      if (s.ids.every((id) => id in nextVotes)) {
        const counts = s.pile.map(
          (_, slot) => Object.values(nextVotes).filter((v) => v === slot).length,
        );
        const top = Math.max(...counts);
        const winningSlots = counts
          .map((c, slot) => (c === top ? slot : -1))
          .filter((slot) => slot >= 0);
        return resolveRound(updated, winningSlots, now);
      }
      return updated;
    }

    if (action.type === 'next') {
      if (s.phase !== 'reveal') throw new GameError('BAD_PHASE', 'Not between rounds.');
      return startNextRound(s, rng, now);
    }

    throw new GameError('BAD_ACTION', 'Unknown action.');
  },

  nextTimer(s): GameTimer | null {
    if (s.deadline === null || s.phase === 'over') return null;
    return { id: `${s.phase}:${s.round}`, at: s.deadline };
  },

  onTimer(s, timerId, rng, now) {
    if (s.deadline === null || now < s.deadline) return s;
    if (timerId !== `${s.phase}:${s.round}`) return s;

    if (s.phase === 'reveal') return startNextRound(s, rng, now);

    if (s.phase === 'play') {
      const nextHands = { ...s.hands };
      const nextSubs = { ...s.submissions };
      for (const id of submitters(s)) {
        if (id in nextSubs) continue;
        const h = nextHands[id] ?? [];
        if (h.length > 0) {
          const picked = rng.pick(h);
          nextSubs[id] = picked;
          nextHands[id] = h.filter((c) => c !== picked);
        }
      }
      return enterPickPhase({ ...s, hands: nextHands, submissions: nextSubs }, rng, now);
    }

    if (s.phase === 'pick') {
      if (s.mode === 'judge') {
        const slot = rng.int(s.pile.length);
        return resolveRound(s, [slot], now);
      }
      const nextVotes = { ...s.votes };
      for (const id of s.ids) {
        if (id in nextVotes) continue;
        const choices = s.pile
          .map((e, slot) => ({ by: e.by, slot }))
          .filter((c) => c.by !== id)
          .map((c) => c.slot);
        if (choices.length > 0) nextVotes[id] = rng.pick(choices);
      }
      const counts = s.pile.map(
        (_, slot) => Object.values(nextVotes).filter((v) => v === slot).length,
      );
      const top = Math.max(...counts);
      const winningSlots = counts
        .map((c, slot) => (c === top ? slot : -1))
        .filter((slot) => slot >= 0);
      return resolveRound({ ...s, votes: nextVotes }, winningSlots, now);
    }

    return s;
  },

  waitingOn(s) {
    if (s.phase === 'over') return [];
    if (s.phase === 'play') {
      return submitters(s).filter((id) => !(id in s.submissions));
    }
    if (s.phase === 'pick') {
      if (s.mode === 'judge') return [s.ids[s.judgeIdx]!];
      return s.ids.filter((id) => !(id in s.votes));
    }
    // A result clears by itself.
    return [];
  },

  announce(prev, next) {
    if (!prev) return [];
    if (next.resolvedCount > prev.resolvedCount && next.lastOutcome) {
      const lo = next.lastOutcome;
      if (lo.winners.length > 1) {
        const tied = lo.entries.filter((e) => e.won);
        return [
          `“${lo.desc.word}”: a tie between ${tied.map((e) => `{${e.playerId}}’s “${e.cardText}”`).join(' and ')}.`,
        ];
      }
      return [
        `“${lo.desc.word}”: ${lo.winners.map((w) => `{${w}}`).join(' & ')} won with “${lo.winningCardText}”.`,
      ];
    }
    return [];
  },

  getResult: (s) => (s.phase === 'over' ? buildResult(s) : null),
  partialResult: buildResult,

  botDelayMs: 2400,
  bot: ({ view, playerId, level, rng }) => chooseAction(view, playerId, level, rng),
};
