import {
  botFate,
  GameError,
  type BotLevel,
  type GameModule,
  type RecapEvent,
} from '@jackdaw/engine';
import { z } from 'zod';
import { distance, type Spot } from './geo';
import { meta } from './meta';
import { CAPITALS, CITIES, LANDMARKS, type Row } from './places';

/**
 * Whereabouts: a name comes up, everyone puts a pin where they think it is, and the closer the pin
 * the more it scores. A phone sends its pin once, when it's final, and the server keeps both the
 * place and everyone's pins to itself until all are in or the time is up.
 */
export const MAX_PLACES = 15;
/** How long an answer stays up, unless everyone is ready sooner. */
export const SHOW_MS = 12_000;
/** Late pins still count for this long, for slow connections. */
const GRACE_MS = 1_500;

export const optionsSchema = z.object({
  places: z.number().int().min(3).max(MAX_PLACES).describe('Places'),
  kind: z.enum(['mix', 'cities', 'capitals', 'landmarks']).describe('Looking for'),
  seconds: z.union([z.literal(20), z.literal(40), z.literal(90)]).describe('Seconds for each'),
});
export type WhereaboutsOptions = z.infer<typeof optionsSchema>;

export const actionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('pin'),
    round: z.number().int().min(0).max(MAX_PLACES),
    lat: z.number().min(-90).max(90),
    lon: z.number().min(-180).max(180),
  }),
  z.object({ type: z.literal('next'), round: z.number().int().min(0).max(MAX_PLACES) }),
]);
export type WhereaboutsAction = z.infer<typeof actionSchema>;

export interface Place extends Spot {
  name: string;
  where: string;
  /** Cities say which country they're in from the start; for a landmark that's part of the question. */
  told: boolean;
}
export interface Guess extends Spot {
  km: number;
  points: number;
}
export interface WhereaboutsState {
  players: string[];
  /** Secret beyond the current round. */
  places: Place[];
  round: number;
  phase: 'ask' | 'show' | 'over';
  /** When the asking ends, or the answer comes down. */
  until: number;
  seconds: number;
  /** One entry a round; null for no pin. Secret while asking. */
  guesses: Record<string, Guess | null>[];
  ready: string[];
  recap: RecapEvent[];
}

export interface Question {
  name: string;
  where?: string;
}
export interface Answer extends Spot {
  name: string;
  where: string;
  guesses: Record<string, Guess | null>;
}
export interface WhereaboutsTableView {
  players: string[];
  round: number;
  count: number;
  phase: 'ask' | 'show' | 'over';
  until: number;
  seconds: number;
  question: Question;
  /** Who has put their pin in. */
  pinned: string[];
  ready: string[];
  totals: Record<string, number>;
  answer: Answer | null;
}
export interface WhereaboutsPlayerView extends WhereaboutsTableView {
  me: string;
  mine: Spot | null;
}
export interface WhereaboutsReveal {
  answers: Answer[];
}

/** 1,000 for the right spot (or 25 km off, about a big city's width), falling away from there. */
export const pointsFor = (km: number): number =>
  Math.round(1000 * Math.exp(-Math.max(0, km - 25) / 1800));

export const kmText = (km: number): string => `${Math.round(km).toLocaleString('en-US')} km`;
export const miText = (km: number): string =>
  `${Math.round(km / 1.609344).toLocaleString('en-US')} mi`;

const POOLS: Record<WhereaboutsOptions['kind'], () => { row: Row; told: boolean }[]> = {
  cities: () => CITIES.map((row) => ({ row, told: true })),
  capitals: () => CAPITALS.map((row) => ({ row, told: true })),
  landmarks: () => LANDMARKS.map((row) => ({ row, told: false })),
  mix: () => [...POOLS.cities(), ...POOLS.landmarks(), ...POOLS.capitals()],
};
/** A capital named after its country, or the other way round, would answer itself twice. */
const toPlace = ({ row: [name, where, lat, lon], told }: { row: Row; told: boolean }): Place => ({
  name,
  where,
  lat,
  lon,
  told: told && !where.includes(name) && !name.includes(where),
});

/** Places in a random order, no two running close together, so nobody can leave their map be. */
export function choose(
  kind: WhereaboutsOptions['kind'],
  count: number,
  shuffle: <T>(items: readonly T[]) => T[],
): Place[] {
  const pool =
    kind === 'mix'
      ? // As many landmarks as cities and capitals together, whatever the lists' lengths.
        [
          ...shuffle(POOLS.landmarks()).slice(0, 40),
          ...shuffle(POOLS.cities()).slice(0, 28),
          ...shuffle(POOLS.capitals()).slice(0, 14),
        ]
      : POOLS[kind]();
  const out: Place[] = [];
  for (const p of shuffle(pool).map(toPlace)) {
    if (out.length === count) break;
    const last = out.at(-1);
    if (last && distance(last, p) < 1500) continue;
    if (out.some((o) => o.name === p.name || distance(o, p) < 300)) continue;
    out.push(p);
  }
  return out;
}

const totalsOf = (s: WhereaboutsState) =>
  Object.fromEntries(
    s.players.map((id) => [
      id,
      s.guesses.reduce(
        (n, g, r) => n + (r < s.round || s.phase !== 'ask' ? (g[id]?.points ?? 0) : 0),
        0,
      ),
    ]),
  );
const answerOf = (s: WhereaboutsState, r: number): Answer => {
  const { name, where, lat, lon } = s.places[r]!;
  return { name, where, lat, lon, guesses: s.guesses[r]! };
};

function tableView(s: WhereaboutsState): WhereaboutsTableView {
  const p = s.places[s.round]!;
  return {
    players: s.players,
    round: s.round,
    count: s.places.length,
    phase: s.phase,
    until: s.until,
    seconds: s.seconds,
    question: { name: p.name, ...(p.told ? { where: p.where } : {}) },
    pinned: Object.keys(s.guesses[s.round]!),
    ready: s.ready,
    totals: totalsOf(s),
    answer: s.phase === 'ask' ? null : answerOf(s, s.round),
  };
}

/** Everyone's in, or the time is up: put the answer on the map. */
function show(s: WhereaboutsState, now: number): WhereaboutsState {
  const p = s.places[s.round]!;
  const all = Object.fromEntries(s.players.map((id) => [id, s.guesses[s.round]![id] ?? null]));
  const order = s.players.filter((id) => all[id]).sort((a, b) => all[a]!.km - all[b]!.km);
  const best = order[0];
  return {
    ...s,
    phase: 'show',
    until: now + SHOW_MS,
    ready: [],
    guesses: [...s.guesses.slice(0, s.round), all],
    recap: [
      ...s.recap,
      {
        round: s.round + 1,
        ...(best ? { actor: best } : {}),
        text: best
          ? `${p.name}: {${best}} was ${s.players.length > 1 ? 'closest, ' : ''}${kmText(all[best]!.km)} away`
          : `${p.name}: nobody put a pin in`,
        tag: best ? `+${all[best]!.points}` : 'No pins',
        ...(best && all[best]!.km <= 25 ? { tone: 'good' as const, key: true } : {}),
        ...(best ? {} : { tone: 'bad' as const }),
      },
    ],
  };
}
function advance(s: WhereaboutsState, now: number): WhereaboutsState {
  if (s.round + 1 >= s.places.length) return { ...s, phase: 'over' };
  return {
    ...s,
    round: s.round + 1,
    phase: 'ask',
    until: now + s.seconds * 1000,
    ready: [],
    guesses: [...s.guesses, {}],
  };
}

function result(s: WhereaboutsState, early: boolean) {
  const rounds = s.phase === 'ask' ? s.round : s.round + 1;
  if (!rounds) return null;
  const done = s.guesses.slice(0, rounds);
  const total = (id: string) => done.reduce((n, g) => n + (g[id]?.points ?? 0), 0);
  const order = [...s.players].sort((a, b) => total(b) - total(a));
  const top = total(order[0]!);
  const solo = s.players.length === 1;
  const winners = top > 0 && (!solo || !early) ? order.filter((id) => total(id) === top) : [];
  const all = done.flatMap((g, r) =>
    s.players.flatMap((id) => (g[id] ? [{ id, r, ...g[id] }] : [])),
  );
  all.sort((a, b) => a.km - b.km);
  const near = all[0];
  const far = all.at(-1);
  const average = (id: string) => {
    const mine = all.filter((g) => g.id === id);
    return mine.length ? mine.reduce((n, g) => n + g.km, 0) / mine.length : null;
  };
  return {
    winners,
    summary: solo
      ? `${top.toLocaleString('en-US')} points of ${(rounds * 1000).toLocaleString('en-US')}`
      : top
        ? `${top.toLocaleString('en-US')} points over ${rounds} ${rounds === 1 ? 'place' : 'places'}${winners.length > 1 ? ', a tie' : ''}`
        : 'Nobody scored',
    reveal: {
      answers: done.map((_, r) => answerOf(s, r)),
    } satisfies WhereaboutsReveal,
    recap: s.recap,
    roundName: 'Place',
    standings: s.players.map((playerId) => ({
      playerId,
      outcome: winners.includes(playerId)
        ? winners.length === s.players.length && !solo
          ? ('draw' as const)
          : ('win' as const)
        : winners.length || solo
          ? ('loss' as const)
          : ('draw' as const),
    })),
    stats: {
      columns: ['Points', 'Average', 'Closest'],
      rows: order.map((playerId) => {
        const mean = average(playerId);
        const best = all.find((g) => g.id === playerId);
        return {
          playerId,
          values: [
            total(playerId).toLocaleString('en-US'),
            mean === null ? '-' : kmText(mean),
            best ? kmText(best.km) : '-',
          ],
        };
      }),
    },
    story: {
      headlines: [
        { label: 'Best score', value: top.toLocaleString('en-US'), playerId: order[0]! },
        ...(near
          ? [
              {
                label: 'Closest pin',
                value: kmText(near.km),
                detail: `{${near.id}}, ${s.places[near.r]!.name}`,
                playerId: near.id,
              },
            ]
          : []),
        ...(far && all.length > 1
          ? [
              {
                label: 'Furthest pin',
                value: kmText(far.km),
                detail: `{${far.id}}, ${s.places[far.r]!.name}`,
                playerId: far.id,
              },
            ]
          : []),
      ],
      charts: [
        {
          title: 'Points',
          xLabel: 'Place',
          series: s.players.map((playerId) => ({
            playerId,
            points: done.reduce<number[]>(
              (acc, g) => [...acc, acc.at(-1)! + (g[playerId]?.points ?? 0)],
              [0],
            ),
          })),
        },
      ],
    },
    ...(near && !solo
      ? {
          highlights: [
            {
              award: 'Closest pin',
              playerIds: [near.id],
              text: `${kmText(near.km)} from ${s.places[near.r]!.name}`,
              value: -near.km,
            },
          ],
        }
      : {}),
  };
}

const SPREAD: Record<BotLevel, number> = { easy: 26, normal: 11, hard: 3.5 };

export const whereabouts: GameModule<
  WhereaboutsState,
  WhereaboutsAction,
  WhereaboutsPlayerView,
  WhereaboutsTableView,
  WhereaboutsOptions
> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: () => ({ places: 7, kind: 'mix', seconds: 40 }),

  setup: ({ playerIds, options, rng, now }) => ({
    players: playerIds,
    places: choose(options.kind, options.places, (items) => rng.shuffle(items)),
    round: 0,
    phase: 'ask',
    until: now + options.seconds * 1000,
    seconds: options.seconds,
    guesses: [{}],
    ready: [],
    recap: [],
  }),

  getPlayerView(s, me) {
    const g = s.guesses[s.round]![me];
    return { ...tableView(s), me, mine: g ? { lat: g.lat, lon: g.lon } : null };
  },
  getTableView: tableView,

  applyAction(s, id, action, _rng, now) {
    if (s.phase === 'over') throw new GameError('GAME_OVER', 'This game is over.');
    if (!s.players.includes(id)) throw new GameError('NOT_A_PLAYER', "You're not in this game.");
    if (action.round !== s.round) throw new GameError('STALE', 'That place has gone.');
    if (action.type === 'next') {
      if (s.phase !== 'show' || s.ready.includes(id)) return s;
      const ready = [...s.ready, id];
      return ready.length === s.players.length ? advance(s, now) : { ...s, ready };
    }
    if (s.phase !== 'ask') throw new GameError('LATE', 'Time was up.');
    const now_ = s.guesses[s.round]!;
    if (now_[id]) throw new GameError('PINNED', 'Your pin is already in.');
    const spot = { lat: action.lat, lon: action.lon };
    const km = distance(spot, s.places[s.round]!);
    const guesses = [
      ...s.guesses.slice(0, s.round),
      { ...now_, [id]: { ...spot, km, points: pointsFor(km) } },
    ];
    const next = { ...s, guesses };
    return s.players.every((p) => guesses[s.round]![p]) ? show(next, now) : next;
  },

  nextTimer: (s) =>
    s.phase === 'over'
      ? null
      : { id: `${s.phase}${s.round}`, at: s.until + (s.phase === 'ask' ? GRACE_MS : 0) },
  onTimer(s, timer, _rng, now) {
    if (timer !== `${s.phase}${s.round}` || now < s.until) return s;
    return s.phase === 'ask' ? show(s, now) : s.phase === 'show' ? advance(s, now) : s;
  },
  waitingOn: (s) => (s.phase === 'ask' ? s.players.filter((id) => !s.guesses[s.round]![id]) : []),
  announce(prev, next) {
    if (!prev) return [`${next.places.length} places to find.`];
    if (next.phase === 'show' && prev.phase === 'ask') {
      const g = next.guesses[next.round]!;
      const best = next.players.filter((id) => g[id]).sort((a, b) => g[a]!.km - g[b]!.km)[0];
      return best && next.players.length > 1
        ? [`{${best}} was closest to ${next.places[next.round]!.name}, ${miText(g[best]!.km)} off.`]
        : [];
    }
    return [];
  },
  getResult: (s) => (s.phase === 'over' ? result(s, false) : null),
  partialResult: (s) => result(s, s.phase !== 'over'),

  botDelayMs: 1200,
  bot({ view, playerId, now, level, rng }) {
    if (view.phase === 'show')
      return view.ready.includes(playerId) ? null : { type: 'next', round: view.round };
    if (view.phase !== 'ask' || view.mine) return null;
    const fate = botFate(`${playerId}:${view.until}`);
    const started = view.until - view.seconds * 1000;
    if (now < started + view.seconds * 1000 * (0.15 + fate.next() * 0.4)) return null;
    const row = [...CITIES, ...CAPITALS, ...LANDMARKS].find((r) => r[0] === view.question.name)!;
    // Off by a bell curve's worth of degrees; now and then a bot has no idea at all.
    const off = () => (rng.next() + rng.next() + rng.next() - 1.5) * 1.6 * SPREAD[level];
    const lost = rng.next() < { easy: 0.12, normal: 0.04, hard: 0 }[level] ? 3 : 1;
    const lat = Math.max(-55, Math.min(75, row[2] + off() * lost));
    const lon =
      ((row[3] + (off() * lost) / Math.max(0.4, Math.cos((row[2] * Math.PI) / 180)) + 540) % 360) -
      180;
    return { type: 'pin', round: view.round, lat, lon };
  },
};
