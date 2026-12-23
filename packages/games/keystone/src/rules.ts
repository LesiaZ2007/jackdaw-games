import { botFate, GameError, type BotLevel, type GameModule } from '@jackdaw/engine';
import { z } from 'zod';
import { puzzles, type Puzzle } from './bank';
import { meta } from './meta';

/**
 * Keystone: seven letters, one of them the keystone. Everyone looks for words in the same letters at
 * the same time; each word needs four letters or more and the keystone in it. Phones know a hash of
 * every word, so they can say yes or no at once, and send what was found a few words at a time.
 */
export const MIN_LENGTH = 4;
/** What's found just before the end still counts for this long. */
export const GRACE_MS = 3_000;
const MOST = 80;

export const optionsSchema = z.object({
  minutes: z.union([z.literal(2), z.literal(4), z.literal(8)]).describe('Minutes'),
  double: z.boolean().describe('Double for words only you found'),
});
export type KeystoneOptions = z.infer<typeof optionsSchema>;

export const actionSchema = z.object({
  type: z.literal('words'),
  words: z
    .array(
      z
        .string()
        .min(MIN_LENGTH)
        .max(20)
        .regex(/^[a-z]+$/),
    )
    .min(1)
    .max(MOST),
});
export type KeystoneAction = z.infer<typeof actionSchema>;

export interface KeystoneState extends Puzzle {
  players: string[];
  phase: 'play' | 'over';
  startedAt: number;
  until: number;
  double: boolean;
  salt: string;
  /** In the order they were found. */
  found: Record<string, string[]>;
}
export interface KeystoneTableView {
  players: string[];
  letters: string;
  phase: 'play' | 'over';
  startedAt: number;
  until: number;
  double: boolean;
  /** The points in all the everyday words together. */
  goal: number;
  points: Record<string, number>;
  /** How long each word is, in the order found. The words themselves are secret until the end. */
  bricks: Record<string, number[]>;
  /** Which of those use all seven letters, by their place in that list. */
  sevens: Record<string, number[]>;
}
export interface KeystonePlayerView extends KeystoneTableView {
  me: string;
  mine: string[];
  salt: string;
  hashes: string[];
}
export interface KeystoneReveal {
  letters: string;
  /** Every everyday word, and the others somebody found, with who found it. */
  words: { word: string; by: string[] }[];
  double: boolean;
}

export const usesAll = (word: string): boolean => new Set(word).size === 7;
/** Four letters are worth 1, longer words a point a letter, and all seven letters 7 more. */
export const pointsFor = (word: string): number =>
  (word.length === MIN_LENGTH ? 1 : word.length) + (usesAll(word) ? 7 : 0);
export const sum = (words: readonly string[]): number =>
  words.reduce((n, w) => n + pointsFor(w), 0);

/** Enough to keep the words out of sight; the server has the last word. */
export function hash(salt: string, word: string): string {
  let h = 2166136261;
  for (const c of `${salt}:${word}:${salt}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0).toString(36);
}

const findersOf = (s: KeystoneState, word: string) =>
  s.players.filter((id) => s.found[id]!.includes(word));
/** Everyone's points at the end, when words nobody else found can be worth double. */
export function finalPoints(s: KeystoneState): Record<string, number> {
  const twice = s.double && s.players.length > 1;
  return Object.fromEntries(
    s.players.map((id) => [
      id,
      s.found[id]!.reduce(
        (n, w) => n + pointsFor(w) * (twice && findersOf(s, w).length === 1 ? 2 : 1),
        0,
      ),
    ]),
  );
}

const tableView = (s: KeystoneState): KeystoneTableView => ({
  players: s.players,
  letters: s.letters,
  phase: s.phase,
  startedAt: s.startedAt,
  until: s.until,
  double: s.double && s.players.length > 1,
  goal: sum(s.common),
  points: Object.fromEntries(s.players.map((id) => [id, sum(s.found[id]!)])),
  bricks: Object.fromEntries(s.players.map((id) => [id, s.found[id]!.map((w) => w.length)])),
  sevens: Object.fromEntries(
    s.players.map((id) => [id, s.found[id]!.flatMap((w, i) => (usesAll(w) ? [i] : []))]),
  ),
});

function result(s: KeystoneState, early: boolean) {
  const points = finalPoints(s);
  const order = [...s.players].sort((a, b) => points[b]! - points[a]!);
  const top = points[order[0]!]!;
  const solo = s.players.length === 1;
  if (early && !top) return null;
  const goal = sum(s.common);
  // Alone, half of what's there is a win.
  const winners = solo
    ? top * 2 >= goal
      ? order
      : []
    : top > 0
      ? order.filter((id) => points[id] === top)
      : [];
  const every = [...new Set(s.players.flatMap((id) => s.found[id]!))];
  const best = every.sort(
    (a, b) => pointsFor(b) - pointsFor(a) || findersOf(s, a).length - findersOf(s, b).length,
  )[0];
  const alone = (id: string) => s.found[id]!.filter((w) => findersOf(s, w).length === 1).length;
  const loner = [...s.players].sort((a, b) => alone(b) - alone(a))[0]!;
  const finder = best ? findersOf(s, best)[0]! : null;
  const seven = s.common.filter(usesAll)[0];
  return {
    winners,
    summary: solo
      ? `${top} points of ${goal}, ${s.found[order[0]!]!.length} words`
      : top
        ? `${top} points${winners.length > 1 ? ', a tie' : ''}`
        : 'Nobody found a word',
    reveal: {
      letters: s.letters,
      double: s.double && !solo,
      words: [...new Set([...s.common, ...every])]
        .sort((a, b) => pointsFor(b) - pointsFor(a) || a.localeCompare(b))
        .map((word) => ({ word, by: findersOf(s, word) })),
    } satisfies KeystoneReveal,
    recap: [],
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
      columns: solo ? ['Points', 'Words'] : ['Points', 'Words', 'Only theirs'],
      rows: order.map((playerId) => ({
        playerId,
        values: [
          String(points[playerId]),
          String(s.found[playerId]!.length),
          ...(solo ? [] : [String(alone(playerId))]),
        ],
      })),
    },
    story: {
      headlines: [
        ...(best && finder
          ? [
              {
                label: 'Best word',
                value: best,
                detail: `{${finder}}, ${pointsFor(best)} points`,
                playerId: finder,
              },
            ]
          : []),
        ...(!solo && alone(loner)
          ? [{ label: 'Words nobody else found', value: String(alone(loner)), playerId: loner }]
          : []),
        ...(seven && !every.some(usesAll)
          ? [{ label: 'Uses all seven', value: seven, detail: 'Nobody found it' }]
          : []),
      ],
    },
    ...(best && finder && usesAll(best) && !solo
      ? {
          highlights: [
            {
              award: 'All seven letters',
              playerIds: findersOf(s, best),
              text: `Found “${best}”`,
              value: pointsFor(best),
            },
          ],
        }
      : {}),
  };
}

const SHARE: Record<BotLevel, number> = { easy: 0.22, normal: 0.42, hard: 0.72 };

export const keystone: GameModule<
  KeystoneState,
  KeystoneAction,
  KeystonePlayerView,
  KeystoneTableView,
  KeystoneOptions
> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: () => ({ minutes: 4, double: true }),

  setup: ({ playerIds, options, rng, now }) => ({
    ...rng.shuffle(puzzles())[0]!,
    players: playerIds,
    phase: 'play',
    startedAt: now,
    until: now + options.minutes * 60_000,
    double: options.double,
    salt: Math.floor(rng.next() * 2 ** 32).toString(36),
    found: Object.fromEntries(playerIds.map((id) => [id, []])),
  }),

  getPlayerView: (s, me) => ({
    ...tableView(s),
    me,
    mine: s.found[me] ?? [],
    salt: s.salt,
    // Sorted, so the order says nothing about the words.
    hashes: [...s.common, ...s.rare].map((w) => hash(s.salt, w)).sort(),
  }),
  getTableView: tableView,

  applyAction(s, id, action, _rng, now) {
    if (s.phase === 'over') throw new GameError('GAME_OVER', 'This game is over.');
    const mine = s.found[id];
    if (!mine) throw new GameError('NOT_A_PLAYER', "You're not in this game.");
    if (now > s.until + GRACE_MS) throw new GameError('LATE', 'Time was up.');
    const fresh = [...new Set(action.words)].filter(
      (w) => !mine.includes(w) && (s.common.includes(w) || s.rare.includes(w)),
    );
    // Words sent twice are fine: the phone wasn't sure they arrived.
    return fresh.length ? { ...s, found: { ...s.found, [id]: [...mine, ...fresh] } } : s;
  },

  nextTimer: (s) => (s.phase === 'over' ? null : { id: 'end', at: s.until + GRACE_MS }),
  onTimer: (s, _timer, _rng, now) =>
    s.phase === 'play' && now >= s.until + GRACE_MS ? { ...s, phase: 'over' } : s,
  waitingOn: () => [],
  announce: (prev, next) =>
    prev ? [] : [`Seven letters. Every word needs the ${next.letters[0]!.toUpperCase()}.`],
  getResult: (s) => (s.phase === 'over' ? result(s, false) : null),
  partialResult: (s) => result(s, true),

  // Everyone plays at once, so each bot keeps its own time.
  realTime: true,
  botDelayMs: 6000,
  bot({ view, playerId, now, level }) {
    if (view.phase === 'over' || now > view.until) return null;
    const puzzle = puzzles().find((p) => p.letters === view.letters);
    if (!puzzle) return null;
    // Each bot has its own order to find words in, short ones mostly first.
    const fate = botFate(`${playerId}:${view.salt}`);
    const luck = 0.8 + fate.next() * 0.4;
    const order = puzzle.common
      .map((w) => ({ w, at: w.length + fate.next() * 6 }))
      .sort((a, b) => a.at - b.at)
      .map((x) => x.w);
    const time = (view.until - view.startedAt) / 60_000;
    const gone = (now - view.startedAt) / (view.until - view.startedAt);
    const goal = order.length * Math.min(0.95, SHARE[level] * luck * (0.6 + time / 10));
    const due = Math.floor(goal * Math.max(0, gone) ** 0.75);
    if (view.mine.length >= due) return null;
    return { type: 'words', words: order.slice(view.mine.length, due) };
  },
};
