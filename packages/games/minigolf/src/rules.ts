import {
  GameError,
  raceStory,
  type GameModule,
  type GameResult,
  type GameTimer,
  type RecapEvent,
  type StoryFact,
} from '@jackdaw/engine';
import { z } from 'zod';
import { choosePutt } from './bot';
import { courseIndices, HOLES, strokeLimit } from './courses';
import {
  ANGLE_MAX,
  ANGLE_MIN,
  CLOCK_TICKS,
  POWER_MAX,
  POWER_MIN,
  safeLie,
  simulatePutt,
} from './physics';
import { meta } from './meta';

export const MAX_STROKES = 7;
export const HOLE_GRACE_MS = 60_000; // 60 s after the first player finishes a hole

export const optionsSchema = z.object({
  holes: z.enum(['3', '6', '9', '18']).default('6').describe('Holes'),
  course: z.enum(['Mixed', 'Lawn', 'Pier', 'Snow']).default('Mixed').describe('Course'),
});
export type MiniGolfOptions = z.input<typeof optionsSchema>;

export const actionSchema = z.object({
  type: z.literal('putt'),
  hole: z.number().int().min(0).max(17),
  stroke: z.number().int().min(0).max(MAX_STROKES),
  angle: z.number().int().min(ANGLE_MIN).max(ANGLE_MAX),
  power: z.number().int().min(POWER_MIN).max(POWER_MAX),
  /** The obstacles' clock when the ball was struck, so the putt plays out as the player saw it. */
  tick: z
    .number()
    .int()
    .min(0)
    .max(CLOCK_TICKS - 1)
    .default(0),
  /** Set by bots, which never start the countdown for people still playing. */
  bot: z.literal(true).optional(),
});
export type MiniGolfAction = z.input<typeof actionSchema>;

export interface LastPutt {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  angle: number;
  power: number;
  /** The obstacles' clock when it was struck, to play it again exactly. */
  tick?: number;
  water: boolean;
  sunk: boolean;
  /** Server timestamp in ms so clients only animate newly landed putts. */
  at: number;
}

export interface BallState {
  x: number;
  y: number;
  /** Strokes taken so far on the current hole (includes water penalty strokes). */
  strokes: number;
  sunk: boolean;
  /** True once the ball is sunk or reached the stroke limit (or timer expired). */
  done: boolean;
  /** Last putt info so all clients can animate the ball deterministically. */
  lastPutt: LastPutt | null;
}

export interface HoleScoreEntry {
  strokes: number;
  sunk: boolean;
  timedOut?: boolean;
}

export interface MiniGolfState {
  ids: string[];
  holeOrder: number[];
  /** Current hole index (0..holeOrder.length - 1). */
  hole: number;
  balls: Record<string, BallState>;
  /** Completed strokes per player per hole index: scores[id][h]. */
  scores: Record<string, HoleScoreEntry[]>;
  /** Running total strokes per player (includes current hole strokes in progress). */
  totals: Record<string, number>;
  /** Timestamp when the first person finished this hole while another person still plays. */
  holeDeadline: number | null;
  /** Player IDs recorded as bots via internal bot-action marker (never start countdown). */
  botIds: string[];
  /** Player IDs recorded as people via validated client actions. */
  humanIds: string[];
  /** Sequence number bumped every time a hole finishes (used for VerdictMoment). */
  holesDone: number;
  /** Summary of the most recently completed hole (for round moment banners). */
  lastHoleSummary: {
    holeNumber: number;
    name: string;
    par: number;
    scores: Record<string, number>;
    winners: string[];
    /** The putt that ended the hole, which every other screen still has to show. */
    last?: { playerId: string; putt: LastPutt };
  } | null;
  over: boolean;
  recap: RecapEvent[];
}

export type MiniGolfView = MiniGolfState;

export interface MiniGolfReveal {
  ids: string[];
  holeOrder: number[];
  scores: Record<string, HoleScoreEntry[]>;
  totals: Record<string, number>;
  parTotal: number;
}

export const holeDefAt = (s: Pick<MiniGolfState, 'holeOrder' | 'hole'>) =>
  HOLES[s.holeOrder[s.hole] ?? 0]!;

function restoreLies(s: MiniGolfState): MiniGolfState {
  const hole = holeDefAt(s);
  let balls = s.balls;
  for (const id of s.ids) {
    const ball = s.balls[id]!;
    if (!safeLie(hole, ball)) {
      if (balls === s.balls) balls = { ...balls };
      balls[id] = { ...ball, ...(ball.sunk ? hole.cup : hole.tee), lastPutt: null };
    }
  }
  return balls === s.balls ? s : { ...s, balls };
}
function freshBalls(ids: string[], holeIdx: number): Record<string, BallState> {
  const hole = HOLES[holeIdx]!;
  return Object.fromEntries(
    ids.map((id) => [
      id,
      {
        x: Math.round(hole.tee.x),
        y: Math.round(hole.tee.y),
        strokes: 0,
        sunk: false,
        done: false,
        lastPutt: null,
      },
    ]),
  );
}

function advanceIfHoleDone(s: MiniGolfState, playerId?: string): MiniGolfState {
  const allDone = s.ids.every((id) => s.balls[id]?.done);
  if (!allDone) return s;

  const holeIdx = s.holeOrder[s.hole]!;
  const hole = HOLES[holeIdx]!;
  const nextScores: Record<string, HoleScoreEntry[]> = {};
  const nextTotals: Record<string, number> = {};
  const holeScores: Record<string, number> = {};

  for (const id of s.ids) {
    const b = s.balls[id]!;
    const prev = s.scores[id] ?? [];
    const entry: HoleScoreEntry = { strokes: b.strokes, sunk: b.sunk };
    nextScores[id] = [...prev, entry];
    holeScores[id] = b.strokes;
    nextTotals[id] = nextScores[id]!.reduce((sum, e) => sum + e.strokes, 0);
  }

  const bestStroke = Math.min(...s.ids.map((id) => holeScores[id]!));
  const holeWinners = s.ids.filter((id) => holeScores[id] === bestStroke);
  const lastHoleSummary = {
    holeNumber: s.hole + 1,
    name: `${hole.place} · ${hole.name}`,
    par: hole.par,
    scores: holeScores,
    winners: holeWinners,
    last: playerId ? { playerId, putt: s.balls[playerId]!.lastPutt! } : undefined,
  };

  const holeRecap: RecapEvent = {
    round: s.hole + 1,
    text: `Hole ${s.hole + 1} (${hole.place} · ${hole.name}, par ${hole.par}): ${holeWinners.map((id) => `{${id}}`).join(' & ')} won in ${bestStroke}`,
    tag: `${bestStroke} / par ${hole.par}`,
    tone: bestStroke <= hole.par ? 'good' : undefined,
  };

  const isLast = s.hole + 1 >= s.holeOrder.length;
  if (isLast) {
    return {
      ...s,
      scores: nextScores,
      totals: nextTotals,
      holeDeadline: null,
      holesDone: s.holesDone + 1,
      lastHoleSummary,
      over: true,
      recap: [...s.recap, holeRecap],
    };
  }

  const nextHoleIdx = s.holeOrder[s.hole + 1]!;
  return {
    ...s,
    hole: s.hole + 1,
    balls: freshBalls(s.ids, nextHoleIdx),
    scores: nextScores,
    totals: nextTotals,
    holeDeadline: null,
    holesDone: s.holesDone + 1,
    lastHoleSummary,
    recap: [...s.recap, holeRecap],
  };
}

function buildResult(state: MiniGolfState): GameResult | null {
  if (state.holesDone === 0) return null;
  // Only finished holes count, so ending early never charges putts from a hole in progress.
  const s: MiniGolfState = {
    ...state,
    totals: Object.fromEntries(
      state.ids.map((id) => [id, (state.scores[id] ?? []).reduce((sum, e) => sum + e.strokes, 0)]),
    ),
  };
  const parTotal = s.holeOrder
    .slice(0, s.holesDone)
    .reduce((sum, idx) => sum + (HOLES[idx]?.par ?? 3), 0);

  const ranked = [...s.ids].sort((a, b) => (s.totals[a] ?? 0) - (s.totals[b] ?? 0));
  const best = s.totals[ranked[0]!] ?? 0;
  const winners = s.ids.filter((id) => (s.totals[id] ?? 0) === best);
  const diff = best - parTotal;
  const parLabel = diff === 0 ? 'even par' : diff < 0 ? `${diff}` : `+${diff}`;

  const race = raceStory({
    series: s.ids.map((playerId) => {
      const pts = [0];
      let acc = 0;
      for (const e of s.scores[playerId] ?? []) {
        acc += e.strokes;
        pts.push(acc);
      }
      return { playerId, points: pts };
    }),
    winners,
    step: 'hole',
    title: 'Total strokes',
    unit: ' strokes',
    lowWins: true,
  });

  const facts: StoryFact[] = [];
  let aces = 0;
  const acePlayers: string[] = [];
  let bestHole: { playerId: string; holeNum: number; strokes: number; par: number } | null = null;
  for (const id of s.ids) {
    (s.scores[id] ?? []).forEach((e, i) => {
      const h = HOLES[s.holeOrder[i]!]!;
      if (e.sunk && e.strokes === 1) {
        aces++;
        if (!acePlayers.includes(id)) acePlayers.push(id);
      }
      const delta = e.strokes - h.par;
      if (!bestHole || delta < bestHole.strokes - bestHole.par) {
        bestHole = { playerId: id, holeNum: i + 1, strokes: e.strokes, par: h.par };
      }
    });
  }
  if (aces > 0) {
    facts.push({
      label: 'Hole in one',
      text: `${acePlayers.map((id) => `{${id}}`).join(' and ')} sank an ace.`,
      playerIds: acePlayers,
      tone: 'good',
    });
  } else if (bestHole) {
    const bh = bestHole as { playerId: string; holeNum: number; strokes: number; par: number };
    const rel = bh.strokes - bh.par;
    facts.push({
      label: 'Best hole',
      text: `{${bh.playerId}} scored ${bh.strokes} on hole ${bh.holeNum} (par ${bh.par}${rel < 0 ? `, ${rel}` : ''}).`,
      playerIds: [bh.playerId],
      tone: rel <= 0 ? 'good' : undefined,
    });
  }

  const standings: NonNullable<GameResult['standings']> = s.ids.map((playerId) => ({
    playerId,
    outcome:
      s.ids.length === 1
        ? best <= parTotal
          ? 'win'
          : 'draw'
        : winners.length === s.ids.length
          ? 'draw'
          : winners.includes(playerId)
            ? 'win'
            : 'loss',
  }));

  return {
    // A draw, or a solo round over par, has no winner.
    winners: standings.filter((x) => x.outcome === 'win').map((x) => x.playerId),
    summary:
      s.ids.length === 1
        ? `Finished in ${best} strokes (${parLabel})`
        : winners.length > 1
          ? `Tied at ${best} strokes (${parLabel})`
          : `${best} strokes (${parLabel})`,
    reveal: {
      ids: s.ids,
      holeOrder: s.holeOrder,
      scores: s.scores,
      totals: s.totals,
      parTotal,
    } satisfies MiniGolfReveal,
    roundName: 'Hole',
    recap: s.recap,
    standings,
    stats: {
      columns: ['Strokes', 'vs Par'],
      rows: ranked.map((id) => {
        const tot = s.totals[id] ?? 0;
        const d = tot - parTotal;
        return {
          playerId: id,
          values: [tot, d === 0 ? 'E' : d > 0 ? `+${d}` : `${d}`],
        };
      }),
    },
    story: {
      headlines: [
        {
          label: 'Course par',
          value: `${parTotal}`,
          detail: s.holesDone === 1 ? '1 hole' : `${s.holesDone} holes`,
        },
        ...race.headlines.slice(0, 3),
      ],
      charts: [race.chart],
      facts: [...facts, ...race.facts].slice(0, 5),
    },
    highlights:
      aces > 0
        ? [
            {
              award: 'Hole in one',
              playerIds: acePlayers,
              text: `sank ${aces === 1 ? 'an ace' : `${aces} aces`}`,
              value: aces,
            },
          ]
        : [],
  };
}

export const minigolf: GameModule<
  MiniGolfState,
  MiniGolfAction,
  MiniGolfView,
  MiniGolfView,
  MiniGolfOptions
> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: () => ({ holes: '6', course: 'Mixed' }),

  setup({ playerIds, options }) {
    if (playerIds.length < 1 || playerIds.length > 8) {
      throw new GameError('BAD_PLAYER_COUNT', 'Mini Golf takes 1 to 8 players.');
    }
    const holeOrder = courseIndices(Number(options.holes ?? '6'), options.course);
    const firstHoleIdx = holeOrder[0]!;
    return {
      ids: [...playerIds],
      holeOrder,
      hole: 0,
      balls: freshBalls(playerIds, firstHoleIdx),
      scores: Object.fromEntries(playerIds.map((id) => [id, []])),
      totals: Object.fromEntries(playerIds.map((id) => [id, 0])),
      holeDeadline: null,
      botIds: [],
      humanIds: [],
      holesDone: 0,
      lastHoleSummary: null,
      over: false,
      recap: [],
    };
  },

  getPlayerView: restoreLies,
  getTableView: restoreLies,

  applyAction(s, playerId, action, _rng, now) {
    if (s.over) throw new GameError('GAME_OVER', 'This round is over.');
    s = restoreLies(s);
    const ball = s.balls[playerId];
    if (!ball) throw new GameError('NOT_SEATED', 'You are not in this game.');
    if (action.hole !== s.hole) {
      throw new GameError('STALE', 'That hole has already moved on.');
    }
    if (ball.done) {
      throw new GameError('HOLE_DONE', 'You already finished this hole.');
    }
    if (action.stroke !== ball.strokes) {
      throw new GameError('STALE', 'That putt was already recorded.');
    }

    const hole = holeDefAt(s);
    const sim = simulatePutt(
      hole,
      {
        fromX: ball.x,
        fromY: ball.y,
        angle: action.angle,
        power: action.power,
        tick: action.tick,
      },
      false,
    );

    // Water adds +1 penalty stroke on top of the putt stroke, up to the hole limit.
    const limit = strokeLimit(hole);
    const nextStrokes = Math.min(limit, ball.strokes + 1 + (sim.water ? 1 : 0));
    const sunk = sim.sunk;
    const done = sunk || nextStrokes >= limit;

    const updatedBall: BallState = {
      x: sim.endX,
      y: sim.endY,
      strokes: nextStrokes,
      sunk,
      done,
      lastPutt: {
        fromX: ball.x,
        fromY: ball.y,
        toX: sim.endX,
        toY: sim.endY,
        angle: action.angle,
        power: action.power,
        tick: action.tick ?? 0,
        water: sim.water,
        sunk,
        at: now,
      },
    };

    const nextBalls = { ...s.balls, [playerId]: updatedBall };
    const completedSoFar = (s.scores[playerId] ?? []).reduce((sum, e) => sum + e.strokes, 0);
    const nextTotals = { ...s.totals, [playerId]: completedSoFar + nextStrokes };

    // Record whether this action came from a bot (they mark their own).
    const isBotAction = action.bot === true;
    const botIds = isBotAction && !s.botIds.includes(playerId) ? [...s.botIds, playerId] : s.botIds;
    const humanIds =
      !isBotAction && !s.humanIds.includes(playerId) ? [...s.humanIds, playerId] : s.humanIds;
    const botSet = new Set(botIds);

    // Start the 60s countdown ONLY when the first PERSON finishes and another non-bot player
    // is still playing. Bots never start it; solo play has no countdown; clear if no non-bots remain.
    const unfinishedNonBots = s.ids.filter((id) => !nextBalls[id]?.done && !botSet.has(id));
    let holeDeadline = s.holeDeadline;
    if (s.ids.length <= 1 || unfinishedNonBots.length === 0) {
      holeDeadline = null;
    } else if (done && !isBotAction && !botSet.has(playerId) && holeDeadline === null) {
      holeDeadline = now + HOLE_GRACE_MS;
    }

    return advanceIfHoleDone(
      { ...s, balls: nextBalls, totals: nextTotals, botIds, humanIds, holeDeadline },
      playerId,
    );
  },

  nextTimer(s): GameTimer | null {
    if (s.over || s.holeDeadline === null) return null;
    return { id: `hole:${s.hole}`, at: s.holeDeadline };
  },

  onTimer(s, timerId, _rng, now) {
    if (s.over || s.holeDeadline === null) return s;
    if (timerId !== `hole:${s.hole}` || now < s.holeDeadline) return s;
    s = restoreLies(s);
    const limit = strokeLimit(holeDefAt(s));
    const nextBalls = { ...s.balls };
    const nextTotals = { ...s.totals };
    for (const id of s.ids) {
      const b = nextBalls[id]!;
      if (!b.done) {
        nextBalls[id] = { ...b, strokes: limit, done: true };
        const completed = (s.scores[id] ?? []).reduce((sum, e) => sum + e.strokes, 0);
        nextTotals[id] = completed + limit;
      }
    }
    return advanceIfHoleDone({ ...s, balls: nextBalls, totals: nextTotals });
  },

  waitingOn(s) {
    if (s.over) return [];
    return s.ids.filter((id) => !s.balls[id]?.done);
  },

  announce(prev, next) {
    if (!prev) return [];
    if (next.holesDone > prev.holesDone && next.lastHoleSummary) {
      const hs = next.lastHoleSummary;
      const top = Math.min(...Object.values(hs.scores));
      return [
        `Hole ${hs.holeNumber} (${hs.name}, par ${hs.par}) done: ${hs.winners.map((id) => `{${id}}`).join(' & ')} won in ${top}.`,
      ];
    }
    return [];
  },

  getResult: (s) => (s.over ? buildResult(s) : null),
  partialResult: buildResult,

  botDelayMs: 3600,
  realTime: true,
  bot: ({ view, playerId, level, rng, now }) => choosePutt(view, playerId, level, rng, now),
};
