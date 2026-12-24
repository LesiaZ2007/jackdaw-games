import {
  buildStory,
  GameError,
  raceStory,
  type Announcement,
  type BotContext,
  type GameModule,
  type GameResult,
  type RecapEvent,
  type Rng,
  type Standing,
} from '@jackdaw/engine';
import { z } from 'zod';
import { GOAL, JUMP_BY_FROM, type Jump } from './board';
import { meta } from './meta';

export const optionsSchema = z
  .object({
    exactFinish: z.boolean().describe('Exact finish'),
    sixAgain: z.boolean().describe('Six rolls again'),
  })
  .strict();
export type SnakesOptions = z.infer<typeof optionsSchema>;

export const actionSchema = z
  .object({
    type: z.literal('roll'),
    /** The rolls so far as this player saw them, so a double tap never spends a six's extra roll. */
    seq: z.number().int().nonnegative().optional(),
  })
  .strict();
export type SnakesAction = z.infer<typeof actionSchema>;

export interface SnakesMove {
  seq: number;
  playerId: string;
  die: number;
  from: number;
  /** Squares stepped through one by one before any ladder or snake jump. */
  walk: number[];
  landed: number;
  bounce: boolean;
  jump: Jump | null;
  to: number;
  again: boolean;
  won: boolean;
}

export interface SnakesState {
  players: string[];
  options: SnakesOptions;
  positions: Record<string, number>;
  turn: number;
  round: number;
  rolls: Record<string, number>;
  sixes: Record<string, number>;
  climbs: Record<string, number>;
  slides: Record<string, number>;
  bounces: Record<string, number>;
  bestClimb: Record<string, Jump | null>;
  worstFall: Record<string, Jump | null>;
  lastJourney: Record<string, Jump | null>;
  series: Record<string, number[]>;
  routes: Record<string, number[]>;
  lastMove: SnakesMove | null;
  seq: number;
  winners: string[];
  recap: RecapEvent[];
}

export interface SnakesTableView {
  players: string[];
  options: SnakesOptions;
  positions: Record<string, number>;
  turn: string | null;
  round: number;
  rolls: Record<string, number>;
  climbs: Record<string, number>;
  slides: Record<string, number>;
  lastMove: SnakesMove | null;
  winners: string[];
}

export interface SnakesPlayerView extends SnakesTableView {
  me: string;
  canRoll: boolean;
}

export interface SnakesReveal {
  players: string[];
  winners: string[];
  winningRoute: number[];
  positions: Record<string, number>;
  lastJourney: Record<string, Jump | null>;
  rolls: Record<string, number>;
  climbs: Record<string, number>;
  slides: Record<string, number>;
  bounces: Record<string, number>;
}

const byPosition = (
  players: string[],
  positions: Record<string, number>,
  rolls: Record<string, number>,
) =>
  [...players].sort(
    (a, b) => (positions[b] ?? 0) - (positions[a] ?? 0) || (rolls[a] ?? 0) - (rolls[b] ?? 0),
  );

function buildResult(s: SnakesState, partial = false): GameResult {
  const ordered = byPosition(s.players, s.positions, s.rolls);
  const topPos = s.positions[ordered[0]!] ?? 0;
  const winners = s.winners.length
    ? s.winners
    : ordered.filter((id) => (s.positions[id] ?? 0) === topPos);
  const standings: Standing[] = ordered.map((playerId) => ({
    playerId,
    outcome: winners.includes(playerId) ? (winners.length > 1 ? 'draw' : 'win') : 'loss',
  }));
  const race = raceStory({
    series: s.players.map((playerId) => ({ playerId, points: s.series[playerId] ?? [0] })),
    winners,
    step: 'round',
    title: 'Square reached',
    unit: ' squares',
  });

  const extraFacts = [];
  let biggestClimb: { id: string; jump: Jump } | null = null;
  let deepestFall: { id: string; jump: Jump } | null = null;
  let mostSixes: { id: string; count: number } | null = null;
  for (const id of s.players) {
    const c = s.bestClimb[id];
    if (c && (!biggestClimb || c.to - c.from > biggestClimb.jump.to - biggestClimb.jump.from)) {
      biggestClimb = { id, jump: c };
    }
    const f = s.worstFall[id];
    if (f && (!deepestFall || f.from - f.to > deepestFall.jump.from - deepestFall.jump.to)) {
      deepestFall = { id, jump: f };
    }
    const sx = s.sixes[id] ?? 0;
    if (sx > 0 && (!mostSixes || sx > mostSixes.count)) mostSixes = { id, count: sx };
  }
  if (biggestClimb) {
    extraFacts.push({
      label: 'Longest climb',
      text: `{${biggestClimb.id}} rose ${biggestClimb.jump.to - biggestClimb.jump.from} squares on ${biggestClimb.jump.label} (${biggestClimb.jump.from}→${biggestClimb.jump.to}).`,
      playerIds: [biggestClimb.id],
      tone: 'good' as const,
    });
  }
  if (deepestFall) {
    extraFacts.push({
      label: 'Deepest fall',
      text: `{${deepestFall.id}} fell ${deepestFall.jump.from - deepestFall.jump.to} squares on ${deepestFall.jump.label} (${deepestFall.jump.from}→${deepestFall.jump.to}).`,
      playerIds: [deepestFall.id],
      tone: 'bad' as const,
    });
  }
  if (mostSixes && mostSixes.count >= 2) {
    extraFacts.push({
      label: 'Lucky sixes',
      text: `{${mostSixes.id}} rolled ${mostSixes.count} sixes.`,
      playerIds: [mostSixes.id],
      tone: 'good' as const,
    });
  }

  const totalBounces = s.players.reduce((sum, id) => sum + (s.bounces[id] ?? 0), 0);
  const headlines = [
    ...(totalBounces > 0 ? [{ label: 'Summit bounces', value: String(totalBounces) }] : []),
  ];

  const winnerId = winners[0]!;
  const reveal: SnakesReveal = {
    players: s.players,
    winners,
    winningRoute: s.routes[winnerId] ?? [0],
    positions: { ...s.positions },
    lastJourney: { ...s.lastJourney },
    rolls: { ...s.rolls },
    climbs: { ...s.climbs },
    slides: { ...s.slides },
    bounces: { ...s.bounces },
  };

  return {
    winners,
    summary: partial
      ? `{${winnerId}} led at square ${s.positions[winnerId] ?? 0}`
      : winners.length === 1
        ? `{${winnerId}} reached 100 in ${s.rolls[winnerId] ?? 0} rolls`
        : `${winners.map((id) => `{${id}}`).join(' and ')} reached the summit`,
    standings,
    roundName: 'Round',
    stats: {
      columns: ['Square', 'Rolls', 'Ladders', 'Snakes', 'Sixes'],
      rows: ordered.map((playerId) => ({
        playerId,
        values: [
          s.positions[playerId] ?? 0,
          s.rolls[playerId] ?? 0,
          s.climbs[playerId] ?? 0,
          s.slides[playerId] ?? 0,
          s.sixes[playerId] ?? 0,
        ],
      })),
    },
    story: buildStory({ race, headlines, facts: extraFacts }),
    recap: s.recap,
    reveal,
  };
}

function tableView(s: SnakesState): SnakesTableView {
  return {
    players: s.players,
    options: s.options,
    positions: { ...s.positions },
    turn: s.winners.length ? null : (s.players[s.turn] ?? null),
    round: s.round,
    rolls: { ...s.rolls },
    climbs: { ...s.climbs },
    slides: { ...s.slides },
    lastMove: s.lastMove,
    winners: [...s.winners],
  };
}

export const snakes: GameModule<
  SnakesState,
  SnakesAction,
  SnakesPlayerView,
  SnakesTableView,
  SnakesOptions
> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: () => ({ exactFinish: true, sixAgain: true }),
  setup({ playerIds, options }) {
    const zero = Object.fromEntries(playerIds.map((id) => [id, 0]));
    const none = Object.fromEntries(playerIds.map((id) => [id, null]));
    const series = Object.fromEntries(playerIds.map((id) => [id, [0]]));
    const routes = Object.fromEntries(playerIds.map((id) => [id, [0]]));
    return {
      players: [...playerIds],
      options: { ...options },
      positions: zero,
      turn: 0,
      round: 1,
      rolls: { ...zero },
      sixes: { ...zero },
      climbs: { ...zero },
      slides: { ...zero },
      bounces: { ...zero },
      bestClimb: { ...none },
      worstFall: { ...none },
      lastJourney: { ...none },
      series,
      routes,
      lastMove: null,
      seq: 0,
      winners: [],
      recap: [],
    };
  },
  getTableView: tableView,
  getPlayerView(s, playerId) {
    const tv = tableView(s);
    return {
      ...tv,
      me: playerId,
      canRoll: tv.turn === playerId && s.winners.length === 0,
    };
  },
  applyAction(s, playerId, action, rng: Rng) {
    if (action.type !== 'roll') throw new GameError('INVALID_ACTION', 'Roll the die on your turn.');
    if (s.winners.length > 0) throw new GameError('GAME_OVER', 'The game is already over.');
    if (s.players[s.turn] !== playerId) throw new GameError('NOT_YOUR_TURN', 'Wait for your turn.');
    if (action.seq !== undefined && action.seq !== s.seq)
      throw new GameError('STALE', 'That roll already happened.');

    const die = rng.int(6) + 1;
    const from = s.positions[playerId] ?? 0;
    const walk: number[] = [];
    let bounce = false;
    let cur = from;
    let dir = 1;
    for (let step = 0; step < die; step++) {
      if (s.options.exactFinish) {
        if (cur === GOAL && dir === 1) {
          dir = -1;
          bounce = true;
        }
        cur += dir;
      } else {
        cur = Math.min(GOAL, cur + 1);
      }
      walk.push(cur);
    }
    const landed = cur;
    const jump = JUMP_BY_FROM.get(landed) ?? null;
    const to = jump ? jump.to : landed;
    const won = to === GOAL;
    const again = !won && s.options.sixAgain && die === 6;
    const seq = s.seq + 1;

    const positions = { ...s.positions, [playerId]: to };
    const rolls = { ...s.rolls, [playerId]: (s.rolls[playerId] ?? 0) + 1 };
    const sixes = { ...s.sixes, [playerId]: (s.sixes[playerId] ?? 0) + (die === 6 ? 1 : 0) };
    const climbs = {
      ...s.climbs,
      [playerId]: (s.climbs[playerId] ?? 0) + (jump?.kind === 'ladder' ? 1 : 0),
    };
    const slides = {
      ...s.slides,
      [playerId]: (s.slides[playerId] ?? 0) + (jump?.kind === 'snake' ? 1 : 0),
    };
    const bounces = {
      ...s.bounces,
      [playerId]: (s.bounces[playerId] ?? 0) + (bounce ? 1 : 0),
    };

    const prevClimb = s.bestClimb[playerId];
    const bestClimb = {
      ...s.bestClimb,
      [playerId]:
        jump?.kind === 'ladder' &&
        (!prevClimb || jump.to - jump.from > prevClimb.to - prevClimb.from)
          ? jump
          : (prevClimb ?? null),
    };
    const prevFall = s.worstFall[playerId];
    const worstFall = {
      ...s.worstFall,
      [playerId]:
        jump?.kind === 'snake' && (!prevFall || jump.from - jump.to > prevFall.from - prevFall.to)
          ? jump
          : (prevFall ?? null),
    };
    const lastJourney = {
      ...s.lastJourney,
      [playerId]: jump ?? s.lastJourney[playerId] ?? null,
    };

    const prevRoute = s.routes[playerId] ?? [0];
    const routes = { ...s.routes, [playerId]: [...prevRoute, to] };

    const nextTurn = again ? s.turn : (s.turn + 1) % s.players.length;
    const roundClosed = !again && nextTurn === 0;
    const nextRound = roundClosed ? s.round + 1 : s.round;
    const winners = won ? [playerId] : [];

    // Push series point on round close or at victory.
    const series = { ...s.series };
    if (roundClosed || won) {
      for (const id of s.players) {
        series[id] = [...(s.series[id] ?? [0]), positions[id] ?? 0];
      }
    }

    const moveText = won
      ? `{${playerId}} rolled ${die} and reached 100!`
      : jump
        ? `{${playerId}} rolled ${die} to ${landed}, then ${jump.kind === 'ladder' ? 'climbed' : 'slid down'} ${jump.label} (${jump.from}→${jump.to})`
        : bounce
          ? `{${playerId}} rolled ${die} and bounced back to ${landed}`
          : `{${playerId}} rolled ${die} to ${landed}`;

    const event: RecapEvent = {
      round: s.round,
      actor: playerId,
      text: moveText,
      ...(won
        ? { tag: 'Summit', tone: 'good' as const, key: true }
        : jump?.kind === 'ladder'
          ? { tag: jump.label, tone: 'good' as const, key: jump.to - jump.from >= 25 }
          : jump?.kind === 'snake'
            ? {
                tag: jump.label,
                tone: 'bad' as const,
                key: jump.from >= 90 || jump.from - jump.to >= 25,
              }
            : {}),
    };

    return {
      ...s,
      positions,
      turn: nextTurn,
      round: nextRound,
      rolls,
      sixes,
      climbs,
      slides,
      bounces,
      bestClimb,
      worstFall,
      lastJourney,
      series,
      routes,
      lastMove: { seq, playerId, die, from, walk, landed, bounce, jump, to, again, won },
      seq,
      winners,
      recap: [...s.recap, event],
    };
  },
  getResult(s) {
    return s.winners.length > 0 ? buildResult(s, false) : null;
  },
  partialResult(s) {
    return s.seq > 0 ? buildResult(s, true) : null;
  },
  waitingOn(s) {
    return s.winners.length > 0 ? [] : [s.players[s.turn]!];
  },
  announce(prev, next): Announcement[] {
    if (!prev) return ['Snakes and Ladders started. First to 100 wins.'];
    const m = next.lastMove;
    if (!m || m.seq === prev.seq) return [];
    if (m.won) return [`{${m.playerId}} reached square 100 and won.`];
    if (m.jump?.kind === 'snake' && m.jump.from >= 90) {
      return [`{${m.playerId}} hit ${m.jump.label} at ${m.jump.from} and slid to ${m.jump.to}.`];
    }
    return [];
  },
  bot(ctx: BotContext<SnakesPlayerView, SnakesTableView>) {
    return ctx.view.canRoll ? { type: 'roll' } : null;
  },
  botDelayMs: 1700,
};
