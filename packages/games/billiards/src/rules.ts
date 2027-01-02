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
import { chooseShot } from './bot';
import { meta } from './meta';
import {
  FOOT_X,
  freeSpot,
  H,
  HEAD_X,
  POWER_MAX,
  R,
  Sim,
  SPIN_MAX,
  stepsMs,
  TURN,
  W,
  type Shot,
  type Spot,
} from './physics';

/** The cue swings back and forward before each shot is replayed. */
export const SWING_MS = 700;
/** How long a finished rack stays on the table once its last ball stops. */
export const RACK_PAUSE_MS = 4200;

export const optionsSchema = z.object({
  mode: z.enum(['Eight-ball', 'Nine-ball', 'Cutthroat']).default('Eight-ball').describe('Game'),
  racks: z.enum(['1', '2', '3', '5']).default('1').describe('Racks to win'),
  guide: z.enum(['Long', 'Medium', 'Short']).default('Medium').describe('Aim line'),
  clock: z.enum(['Off', '30 seconds', '60 seconds']).default('Off').describe('Shot clock'),
});
export type BilliardsOptions = z.infer<typeof optionsSchema>;

const spin = z.number().int().min(-SPIN_MAX).max(SPIN_MAX);
export const actionSchema = z.object({
  type: z.literal('shoot'),
  /** Which shot of the game this is, so a late tap can't shoot twice. */
  shot: z.number().int().min(0),
  angle: z
    .number()
    .int()
    .min(0)
    .max(TURN - 1),
  power: z.number().int().min(1).max(POWER_MAX),
  sx: spin.default(0),
  sy: spin.default(0),
  /** With ball in hand: where the cue ball goes, in hundredths of a unit. */
  place: z.tuple([z.number().int(), z.number().int()]).optional(),
});
export type BilliardsAction = z.input<typeof actionSchema>;

export type Hand = 'none' | 'kitchen' | 'anywhere';
export type Group = 'solids' | 'stripes';

export interface LastShot extends Shot {
  by: string;
  /** Which shot of the game it was, from 1. */
  shot: number;
  /** The table as it stood, cue ball placed. */
  from: Spot[];
  potted: { n: number; pocket: number }[];
  foul: string | null;
  steps: number;
  /** Server time it was struck. */
  at: number;
  /** One line on what it did: "Wren sank the 3 and the 5". */
  text: string;
}

interface PlayerStats {
  shots: number;
  pots: number;
  fouls: number;
  run: number;
  best: number;
}

export interface BilliardsState {
  ids: string[];
  mode: BilliardsOptions['mode'];
  guide: BilliardsOptions['guide'];
  target: number;
  clockMs: number | null;
  /** Who plays together: two sides at eight-ball, everyone for themselves otherwise. */
  sides: string[][];
  /** The side at the table, and whose go it is on each side. */
  turn: number;
  up: number[];
  /** The side that broke this rack. */
  breaker: number;
  wins: number[];
  /** Racks finished. */
  racks: number;
  /** Shots played, over the whole game. */
  shot: number;
  /** Shots played in this rack. */
  rackShot: number;
  balls: Spot[];
  hand: Hand;
  /** Eight-ball: what each side is on, once someone has sunk one. */
  groups: [Group, Group] | null;
  last: LastShot | null;
  /** The rack that just ended, while it is still on the table. */
  rackWon: { side: number; text: string } | null;
  phase: 'play' | 'racked' | 'over';
  /** Server time the next timed thing happens: the next rack, the results or the shot clock. */
  until: number | null;
  stats: Record<string, PlayerStats>;
  /** Racks won by each side after each rack. */
  history: number[][];
  recap: RecapEvent[];
}
export type BilliardsView = BilliardsState;

export interface BilliardsReveal {
  mode: BilliardsOptions['mode'];
  sides: string[][];
  wins: number[];
  stats: Record<string, PlayerStats>;
}

export const shooterOf = (s: Pick<BilliardsState, 'sides' | 'turn' | 'up'>) =>
  s.sides[s.turn]![s.up[s.turn]!]!;
export const sideOf = (s: Pick<BilliardsState, 'sides'>, id: string) =>
  s.sides.findIndex((x) => x.includes(id));

/** The balls a side has to sink, up or down. At nine-ball that's everything. */
export function ownBalls(s: Pick<BilliardsState, 'mode' | 'groups'>, side: number): number[] {
  if (s.mode === 'Cutthroat') return [1, 2, 3, 4, 5].map((n) => n + side * 5);
  if (s.mode === 'Nine-ball') return [1, 2, 3, 4, 5, 6, 7, 8, 9];
  if (!s.groups) return [];
  return s.groups[side] === 'solids' ? [1, 2, 3, 4, 5, 6, 7] : [9, 10, 11, 12, 13, 14, 15];
}

/** The balls the side at the table may hit first. */
export function legalTargets(
  s: Pick<BilliardsState, 'mode' | 'groups' | 'balls' | 'turn' | 'ids'>,
): number[] {
  const up = s.balls.flatMap((p, n) => (p && n ? [n] : []));
  if (s.ids.length === 1) return up;
  if (s.mode === 'Nine-ball') return up.slice(0, 1);
  if (s.mode === 'Cutthroat') return up;
  if (!s.groups) return up.filter((n) => n !== 8);
  const mine = ownBalls(s, s.turn).filter((n) => s.balls[n]);
  return mine.length ? mine : [8];
}

function shuffle<T>(xs: T[], rng: Rng): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

/** Balls racked at the foot spot. A hair of space between them makes every break its own. */
export function rack(mode: BilliardsOptions['mode'], rng: Rng): Spot[] {
  const rows = mode === 'Nine-ball' ? [1, 2, 3, 2, 1] : [1, 2, 3, 4, 5];
  let order: number[];
  if (mode === 'Nine-ball') {
    const rest = shuffle(range(2, 8), rng);
    order = [1, ...rest.slice(0, 3), 9, ...rest.slice(3)];
  } else if (mode === 'Cutthroat') {
    const [a, b] = shuffle([6, 11], rng) as [number, number];
    const rest = shuffle(
      range(2, 15).filter((n) => n !== a && n !== b),
      rng,
    );
    order = [1, ...rest.slice(0, 9), a, ...rest.slice(9), b];
  } else {
    const solids = shuffle(range(1, 7), rng);
    const stripes = shuffle(range(9, 15), rng);
    const corners = shuffle([solids.pop()!, stripes.pop()!], rng);
    const rest = shuffle([...solids, ...stripes], rng);
    order = [
      ...rest.slice(0, 4),
      8,
      ...rest.slice(4, 9),
      corners[0]!,
      ...rest.slice(9),
      corners[1]!,
    ];
  }
  const balls: Spot[] = Array.from({ length: mode === 'Nine-ball' ? 10 : 16 }, () => null);
  balls[0] = [HEAD_X * 100, (H / 2) * 100];
  let i = 0;
  rows.forEach((count, row) => {
    for (let k = 0; k < count; k++) {
      const nudge = () => Math.round(rng.next() * 40 - 20);
      balls[order[i++]!] = [
        Math.round((FOOT_X + row * (R * 1.7321 + 0.7)) * 100) + nudge(),
        Math.round((H / 2 + (k - (count - 1) / 2) * (2 * R + 0.8)) * 100) + nudge(),
      ];
    }
  });
  return balls;
}

/** Puts a ball back on the foot spot, or as near behind it as there's room. */
function respot(balls: Spot[], n: number): Spot[] {
  const out = [...balls];
  for (let k = 0; k < 400; k++) {
    // Toward the foot cushion first, then back up the table.
    const x = FOOT_X + k * 4 <= W - R ? FOOT_X + k * 4 : FOOT_X - (k * 4 - (W - R - FOOT_X));
    if (freeSpot(out, x, H / 2, n)) {
      out[n] = [Math.round(x * 100), (H / 2) * 100];
      return out;
    }
  }
  return out;
}

const the = (ns: number[]) => {
  const xs = ns.map((n) => `the ${n}`);
  return xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`;
};
const names = (ids: string[]) => ids.map((id) => `{${id}}`).join(' and ');

interface Ruling {
  foul: string | null;
  /** Keeps the table. */
  again: boolean;
  balls: Spot[];
  groups: BilliardsState['groups'];
  /** The side that takes the rack, and why. */
  won: { side: number; why: string } | null;
}

/** What a shot means under the rules of the game being played. */
export function judge(s: BilliardsState, sim: Sim): Ruling {
  const before = s.balls;
  let balls = sim.spots();
  const down = sim.potted.map((p) => p.n).filter((n) => n !== 0);
  const scratch = !balls[0];
  const isBreak = s.rackShot === 0;
  const first = sim.firstHit;
  const targets = legalTargets(s);
  const others = s.sides.map((_, i) => i).filter((i) => i !== s.turn);

  let foul: string | null = null;
  if (scratch) foul = 'Cue ball down';
  else if (first === null) foul = 'Hit nothing';
  else if (!(isBreak && s.mode !== 'Nine-ball') && !targets.includes(first)) {
    foul = `Hit the ${first} first`;
  } else if (!isBreak && !down.length && !sim.railAfter) foul = 'Nothing reached a cushion';

  let groups = s.groups;
  let won: Ruling['won'] = null;
  let again: boolean;

  if (s.ids.length === 1) {
    // Practice keeps every ball down, even on a scratch. A miss ends the run.
    if (!balls.slice(1).some(Boolean)) won = { side: 0, why: 'cleared the table' };
    again = !foul && down.length > 0;
  } else if (s.mode === 'Eight-ball') {
    if (down.includes(8)) {
      if (isBreak) balls = respot(balls, 8);
      else if (foul) won = { side: others[0]!, why: 'the 8 went down on a foul' };
      else if (targets[0] === 8) won = { side: s.turn, why: 'sank the 8' };
      else won = { side: others[0]!, why: 'the 8 went down too early' };
    }
    const colors = down.filter((n) => n !== 8);
    if (!groups && !isBreak && !foul && colors.length) {
      const mine: Group = colors[0]! < 8 ? 'solids' : 'stripes';
      const theirs: Group = mine === 'solids' ? 'stripes' : 'solids';
      groups = s.turn === 0 ? [mine, theirs] : [theirs, mine];
    }
    const own = groups ? ownBalls({ mode: s.mode, groups }, s.turn) : colors;
    again = !foul && colors.some((n) => own.includes(n));
    if (isBreak && !foul && down.includes(8)) again = true;
  } else if (s.mode === 'Nine-ball') {
    if (down.includes(9)) {
      if (foul) balls = respot(balls, 9);
      else won = { side: s.turn, why: 'sank the 9' };
    }
    again = !foul && down.length > 0;
  } else {
    const alive = (i: number, at: Spot[]) => ownBalls(s, i).some((n) => at[n]);
    const left = s.sides.map((_, i) => i).filter((i) => alive(i, balls));
    const holder = (n: number) => Math.floor((n - 1) / 5);
    if (left.length === 1) won = { side: left[0]!, why: 'had the last ball standing' };
    else if (!left.length) won = { side: holder(down.at(-1)!), why: 'had the last ball standing' };
    const was = s.sides.map((_, i) => i).filter((i) => alive(i, before));
    again =
      !foul &&
      down.some((n) => holder(n) !== s.turn) &&
      left.includes(s.turn) &&
      was.includes(s.turn);
  }
  return { foul, again: again && !won, balls, groups, won };
}

function newRack(s: BilliardsState, rng: Rng): BilliardsState {
  const breaker = s.racks === 0 ? s.breaker : (s.breaker + 1) % s.sides.length;
  return {
    ...s,
    breaker,
    turn: breaker,
    up: s.up.map((u, i) => (i === breaker && s.racks > 0 ? (u + 1) % s.sides[i]!.length : u)),
    rackShot: 0,
    balls: rack(s.mode, rng),
    hand: 'kitchen',
    groups: null,
    rackWon: null,
    phase: 'play',
    until: null,
  };
}

/** Passes the table to the next side that still has a game, and to its next player. */
function pass(s: BilliardsState): Pick<BilliardsState, 'turn' | 'up'> {
  let turn = s.turn;
  for (let i = 0; i < s.sides.length; i++) {
    turn = (turn + 1) % s.sides.length;
    if (s.mode !== 'Cutthroat' || ownBalls(s, turn).some((n) => s.balls[n])) break;
  }
  // The side leaving the table sends its next player next time.
  const up = s.up.map((u, i) => (i === s.turn ? (u + 1) % s.sides[i]!.length : u));
  return { turn, up };
}

export function practiceScore(s: BilliardsState): string {
  const { shots, fouls } = s.stats[s.ids[0]!]!;
  return `${shots} ${shots === 1 ? 'shot' : 'shots'}, ${fouls} ${fouls === 1 ? 'foul' : 'fouls'}`;
}

function buildResult(s: BilliardsState): GameResult | null {
  if (!s.racks) return null;
  if (s.ids.length === 1) {
    const playerId = s.ids[0]!;
    const { shots, fouls, pots, best } = s.stats[playerId]!;
    return {
      winners: [playerId],
      summary: `Table cleared in ${practiceScore(s)}.`,
      standings: [{ playerId, outcome: 'win' }],
      recap: s.recap,
      roundName: 'Rack',
      reveal: {
        mode: s.mode,
        sides: s.sides,
        wins: s.wins,
        stats: s.stats,
      } satisfies BilliardsReveal,
      stats: {
        columns: ['Shots', 'Fouls', 'Sunk', 'Best run'],
        rows: [{ playerId, values: [shots, fouls, pots, best] }],
      },
    };
  }
  const top = Math.max(...s.wins);
  const best = s.wins.flatMap((w, i) => (w === top ? [i] : []));
  const draw = best.length > 1;
  const winners = draw ? [] : s.sides[best[0]!]!;
  const teams = s.sides.some((x) => x.length > 1);
  const race = raceStory({
    series: s.sides.map((side, i) => ({
      playerId: side[0]!,
      points: [0, ...s.history.map((h) => h[i]!)],
    })),
    winners: winners.slice(0, 1),
    step: 'rack',
    title: 'Racks won',
    unit: ' racks',
  });
  const all = s.ids.map((id) => ({ id, ...s.stats[id]! }));
  const pct = (p: PlayerStats) => (p.shots ? Math.round((p.pots / p.shots) * 100) : 0);
  const by = (f: (p: (typeof all)[number]) => number) => [...all].sort((a, b) => f(b) - f(a))[0]!;
  const runner = by((p) => p.best);
  const fouler = by((p) => p.fouls);
  const total = all.reduce((n, p) => n + p.pots, 0);
  const fouls = all.reduce((n, p) => n + p.fouls, 0);
  const sharp = by(pct);
  const facts: StoryFact[] = [];
  if (runner.best >= 2) {
    facts.push({
      label: 'Longest run',
      text: `{${runner.id}} sank ${runner.best} without leaving the table.`,
      playerIds: [runner.id],
      tone: 'good',
    });
  }
  if (fouler.fouls >= 2) {
    facts.push({
      label: 'Generous host',
      text: `{${fouler.id}} fouled ${fouler.fouls} times.`,
      playerIds: [fouler.id],
      tone: 'bad',
    });
  }
  const ranked = [...all].sort(
    (a, b) => s.wins[sideOf(s, b.id)]! - s.wins[sideOf(s, a.id)]! || b.pots - a.pots,
  );
  return {
    winners,
    summary: draw
      ? `Level at ${top} ${top === 1 ? 'rack' : 'racks'} each`
      : s.target === 1 && s.sides.length === 2
        ? `${names(winners)} won the rack`
        : `${names(winners)} won ${top} ${top === 1 ? 'rack' : 'racks'}`,
    reveal: {
      mode: s.mode,
      sides: s.sides,
      wins: s.wins,
      stats: s.stats,
    } satisfies BilliardsReveal,
    roundName: 'Rack',
    recap: s.recap,
    standings: s.ids.map((playerId) => ({
      playerId,
      outcome: draw
        ? best.includes(sideOf(s, playerId))
          ? 'draw'
          : 'loss'
        : winners.includes(playerId)
          ? 'win'
          : 'loss',
      ...(teams ? { team: `Side ${sideOf(s, playerId) + 1}` } : {}),
    })),
    stats: {
      columns: ['Racks', 'Sunk', 'Shots', 'Best run'],
      rows: ranked.map((p) => ({
        playerId: p.id,
        values: [s.wins[sideOf(s, p.id)]!, p.pots, p.shots, p.best],
      })),
    },
    story: {
      headlines: [
        {
          label: 'Balls sunk',
          value: `${total}`,
          detail: `in ${s.shot} ${s.shot === 1 ? 'shot' : 'shots'}`,
        },
        ...(runner.best >= 2
          ? [
              {
                label: 'Longest run',
                value: `${runner.best}`,
                detail: `{${runner.id}}`,
                playerId: runner.id,
              },
            ]
          : []),
        ...(sharp.pots
          ? [
              {
                label: 'Best aim',
                value: `${sharp.pots} in ${sharp.shots}`,
                detail: `{${sharp.id}}`,
                playerId: sharp.id,
              },
            ]
          : []),
        ...(s.racks > 1
          ? race.headlines.slice(0, 2)
          : [{ label: 'Fouls', value: `${fouls}`, detail: 'in the whole game' }]),
      ],
      charts: s.racks > 1 && !teams ? [race.chart] : [],
      bars: [
        {
          title: 'Balls sunk per 100 shots',
          rows: ranked.map((p) => ({ playerId: p.id, value: pct(p), display: `${pct(p)}` })),
        },
      ],
      facts: [...facts, ...(s.racks > 1 ? race.facts : [])].slice(0, 5),
    },
    highlights:
      runner.best >= 3
        ? [
            {
              award: 'Longest run at billiards',
              playerIds: [runner.id],
              text: `${runner.best} balls in a row`,
              value: runner.best,
            },
          ]
        : [],
  };
}

export const billiards: GameModule<
  BilliardsState,
  BilliardsAction,
  BilliardsView,
  BilliardsView,
  BilliardsOptions
> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: (n) => ({
    mode: n === 3 ? 'Cutthroat' : 'Eight-ball',
    racks: '1',
    guide: 'Medium',
    clock: 'Off',
  }),
  validateOptions: (o, n) =>
    o.mode === 'Cutthroat' && n !== 3 && n !== 1 ? 'Cutthroat is for exactly three players.' : null,

  setup({ playerIds, options, rng }) {
    if (playerIds.length < 1 || playerIds.length > 6) {
      throw new GameError('BAD_PLAYER_COUNT', 'Billiards takes 1 to 6 players.');
    }
    const solo = playerIds.length === 1;
    const sides =
      !solo && options.mode === 'Eight-ball'
        ? [playerIds.filter((_, i) => i % 2 === 0), playerIds.filter((_, i) => i % 2 === 1)]
        : playerIds.map((id) => [id]);
    return newRack(
      {
        ids: [...playerIds],
        mode: solo && options.mode === 'Cutthroat' ? 'Eight-ball' : options.mode,
        guide: options.guide,
        target: solo ? 1 : Number(options.racks),
        clockMs: solo || options.clock === 'Off' ? null : parseInt(options.clock) * 1000,
        sides,
        turn: 0,
        up: sides.map(() => 0),
        breaker: Math.floor(rng.next() * sides.length),
        wins: sides.map(() => 0),
        racks: 0,
        shot: 0,
        rackShot: 0,
        balls: [],
        hand: 'kitchen',
        groups: null,
        last: null,
        rackWon: null,
        phase: 'play',
        until: null,
        stats: Object.fromEntries(
          playerIds.map((id) => [id, { shots: 0, pots: 0, fouls: 0, run: 0, best: 0 }]),
        ),
        history: [],
        recap: [],
      },
      rng,
    );
  },

  // Everything on a billiard table is in the open.
  getPlayerView: (s) => s,
  getTableView: (s) => s,

  applyAction(s, playerId, action, _rng, now) {
    if (!s.ids.includes(playerId)) throw new GameError('NOT_SEATED', 'You are not in this game.');
    if (s.phase !== 'play') throw new GameError('NOT_NOW', 'That rack is over.');
    if (shooterOf(s) !== playerId) throw new GameError('NOT_YOUR_TURN', 'It is not your shot.');
    if (action.shot !== s.shot) throw new GameError('STALE', 'That shot was already played.');

    let from = s.balls;
    if (s.hand !== 'none') {
      const at = action.place ?? from[0] ?? null;
      if (!at) throw new GameError('PLACE_CUE', 'Put the cue ball down first.');
      if (s.hand === 'kitchen' && at[0] > HEAD_X * 100) {
        throw new GameError('PLACE_CUE', 'Break from behind the line.');
      }
      if (!freeSpot(from, at[0] / 100, at[1] / 100)) {
        throw new GameError('PLACE_CUE', 'The cue ball does not fit there.');
      }
      from = from.map((p, n) => (n ? p : [at[0], at[1]]));
    }
    const shot: Shot = {
      angle: action.angle,
      power: action.power,
      sx: action.sx ?? 0,
      sy: action.sy ?? 0,
    };
    const sim = new Sim(from, shot).run();
    const r = judge(s, sim);
    const down = sim.potted.map((p) => p.n).filter((n) => n);
    const was = s.stats[playerId]!;
    // Sinking your own ball at cutthroat is nothing to be proud of.
    const good = r.foul
      ? 0
      : s.mode === 'Cutthroat'
        ? down.filter((n) => !ownBalls(s, s.turn).includes(n)).length
        : down.length;
    const run = r.again || r.won?.side === s.turn ? was.run + good : 0;
    const stats = {
      ...s.stats,
      [playerId]: {
        shots: was.shots + 1,
        pots: was.pots + (s.ids.length === 1 ? down.length : good),
        fouls: was.fouls + (r.foul ? 1 : 0),
        run,
        best: Math.max(was.best, was.run + good),
      },
    };
    const sunk = down.length ? `sank ${the(down)}` : '';
    const text = r.foul
      ? `{${playerId}} fouled: ${r.foul[0]!.toLowerCase()}${r.foul.slice(1)}`
      : `{${playerId}} ${sunk || (s.rackShot === 0 ? 'broke' : 'sank nothing')}`;
    const last: LastShot = {
      ...shot,
      by: playerId,
      shot: s.shot + 1,
      from,
      potted: sim.potted,
      foul: r.foul,
      steps: sim.steps,
      at: now,
      text,
    };
    const settled = now + SWING_MS + stepsMs(sim.steps);
    let next: BilliardsState = {
      ...s,
      shot: s.shot + 1,
      rackShot: s.rackShot + 1,
      balls: r.balls,
      groups: r.groups,
      hand: r.foul ? 'anywhere' : 'none',
      stats,
      last,
    };
    if (r.won) {
      const side = r.won.side;
      const wins = s.wins.map((w, i) => w + (i === side ? 1 : 0));
      const who = names(s.sides[side]!);
      return {
        ...next,
        wins,
        racks: s.racks + 1,
        history: [...s.history, wins],
        rackWon: { side, text: r.won.why },
        phase: 'racked',
        until: settled + RACK_PAUSE_MS,
        stats: Object.fromEntries(Object.entries(stats).map(([id, p]) => [id, { ...p, run: 0 }])),
        recap: [
          ...s.recap,
          {
            round: s.racks + 1,
            actor: playerId,
            text:
              s.ids.length === 1
                ? `${who} cleared the table in ${practiceScore(next)}.`
                : `${who} took the rack: ${r.won.why}`,
            tag: `${s.rackShot + 1} ${s.rackShot + 1 === 1 ? 'shot' : 'shots'}`,
            tone: 'good',
            key: true,
          },
        ],
      };
    }
    if (down.length >= 2 && !r.foul) {
      next.recap = [
        ...s.recap,
        { round: s.racks + 1, actor: playerId, text, tag: `${down.length} at once`, tone: 'good' },
      ];
    } else if (r.foul === 'Cue ball down') {
      next.recap = [
        ...s.recap,
        { round: s.racks + 1, actor: playerId, text, tag: 'Foul', tone: 'bad' },
      ];
    }
    if (!r.again) next = { ...next, ...pass(next) };
    return { ...next, until: s.clockMs ? settled + s.clockMs : null };
  },

  nextTimer(s): GameTimer | null {
    if (s.phase === 'over' || s.until === null) return null;
    return { id: `${s.phase}:${s.shot}`, at: s.until };
  },

  onTimer(s, timerId, rng, now) {
    if (s.until === null || now < s.until || timerId !== `${s.phase}:${s.shot}`) return s;
    if (s.phase === 'racked') {
      if (Math.max(...s.wins) >= s.target) return { ...s, phase: 'over', until: null };
      const next = newRack(s, rng);
      return { ...next, until: s.clockMs ? now + s.clockMs + 3000 : null };
    }
    if (s.phase !== 'play' || !s.clockMs) return s;
    // Too slow: the next player gets the cue ball in hand.
    const id = shooterOf(s);
    const was = s.stats[id]!;
    return {
      ...s,
      ...pass(s),
      shot: s.shot + 1,
      hand: s.rackShot === 0 ? 'kitchen' : 'anywhere',
      stats: { ...s.stats, [id]: { ...was, fouls: was.fouls + 1, run: 0 } },
      until: now + s.clockMs,
    };
  },

  waitingOn: (s) => (s.phase === 'play' ? [shooterOf(s)] : []),

  announce(prev, next) {
    if (!prev || next.racks === prev.racks || !next.rackWon) return [];
    if (next.ids.length === 1) return [`Table cleared in ${practiceScore(next)}.`];
    return [`${names(next.sides[next.rackWon.side]!)} took rack ${next.racks}.`];
  },

  getResult: (s) => (s.phase === 'over' ? buildResult(s) : null),
  partialResult: buildResult,

  // A bot waits for the balls to stop, then takes a look.
  botDelayMs: (s) => (s.last ? SWING_MS + stepsMs(s.last.steps) : 0) * 1.25 + 1500,
  bot: ({ view, playerId, level, rng }) => chooseShot(view, playerId, level, rng),
};
