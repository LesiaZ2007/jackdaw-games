import {
  GameError,
  type GameModule,
  type GameResult,
  type GameStory,
  type Highlight,
  type RecapEvent,
  type Rng,
  type StoryBars,
  type StoryFact,
  type StoryHeadline,
  buildStory,
  raceStory,
} from '@jackdaw/engine';
import { z } from 'zod';
import { isRight, normalize } from './answer';
import { CATEGORIES, FINALS } from './bank';
import { buzzardBot } from './bot';
import {
  ANSWER_MAX,
  BUZZ_MS,
  COLS,
  CUCKOOS,
  FINAL_AFTER_MS,
  FINAL_BEAT_MS,
  FINAL_EXTRA_MS,
  FINAL_FLOOR,
  FINAL_STAKE_MS,
  GRACE_MS,
  LENGTHS,
  PACE,
  PICK_MS,
  REOPEN_MS,
  REVEAL_MS,
  REVEAL_WRONG_MS,
  ROWS,
  STAKE_MS,
  STEP,
  TIMES,
  cellKey,
  readMs,
  stakeLimit,
} from './constants';
import { meta } from './meta';

/**
 * Buzzard for 2 to 12 players: a quiz board. The columns are categories, the eggs in them are
 * clues, and bigger eggs are worth more. Whoever chose last right chooses the next egg; everyone
 * reads the clue, and when the buzzers open the quickest thumb answers. A cuckoo's egg hides on
 * the board: whoever finds it stakes points and answers alone. After the last egg everyone stakes
 * and writes an answer to one last clue.
 *
 * Fair buzzing over polling: the buzzers open at the same server time for everyone (`openAt`), a
 * buzz carries how long after that the thumb came down, and `BUZZ_MS` after the first one arrives
 * the shortest time answers. How fast a phone's connection is doesn't matter.
 *
 * The bank, the answers, where the cuckoo is, what bots plan, and everyone's last stake and answer
 * stay on the server until they're shown.
 */

export const optionsSchema = z.object({
  length: z.enum(LENGTHS).describe('Length'),
  time: z.enum(TIMES).describe('Thinking time'),
  penalty: z.boolean().describe('Wrong answers cost points'),
});
export type BuzzardOptions = z.infer<typeof optionsSchema>;

const n = z.number().int().min(1).max(99);
export const actionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('pick'),
    c: z.number().int().min(0).max(9),
    r: z.number().int().min(0).max(9),
  }),
  /** `ms`: how long after the buzzers opened the thumb came down. */
  z.object({ type: z.literal('buzz'), n, ms: z.number().min(0).max(60_000) }),
  /** A computer player says ahead of time when it will buzz (null: it won't). */
  z.object({ type: z.literal('plan'), n, ms: z.number().min(700).max(60_000).nullable() }),
  z.object({ type: z.literal('pass'), n }),
  z.object({ type: z.literal('stake'), amount: z.number().int().min(0).max(1_000_000) }),
  z.object({ type: z.literal('answer'), n, text: z.string().max(ANSWER_MAX) }),
  /** The table says a refused answer should count after all. */
  z.object({ type: z.literal('count'), n, id: z.string().max(80) }),
  z.object({ type: z.literal('ready'), n }),
]);
export type BuzzardAction = z.infer<typeof actionSchema>;

export type Phase =
  | 'pick'
  | 'stake'
  | 'clue'
  | 'answer'
  | 'reveal'
  | 'lastStake'
  | 'lastClue'
  | 'lastReveal'
  | 'over';

export interface Try {
  id: string;
  /** Empty when time ran out. */
  text: string;
  right: boolean;
  /** Points it won or cost. */
  delta: number;
  /** The table counted it. */
  counted?: boolean;
  /** How long after the buzzers opened they buzzed. */
  ms?: number;
}

interface Board {
  /** Index into CATEGORIES for each column. */
  cats: number[];
  cuckoos: string[];
}

interface Turn {
  c: number;
  r: number;
  value: number;
  cuckoo: boolean;
  picker: string;
  askedAt: number;
  openAt: number;
  closeAt: number;
  /** Buzzes since the buzzers last opened. */
  buzzes: { id: string; ms: number }[];
  buzzUntil: number;
  answering: string | null;
  answeringMs?: number;
  tries: Try[];
  passed: string[];
  plans: Record<string, number | null>;
}

export interface Done {
  n: number;
  board: number;
  cat: string;
  value: number;
  q: string;
  a: string;
  picker: string | null;
  cuckoo: boolean;
  last?: boolean;
  tries: Try[];
}

export interface BuzzardState {
  players: string[];
  rows: number[];
  boards: Board[];
  board: number;
  final: number;
  pace: (typeof PACE)[keyof typeof PACE];
  penalty: boolean;
  phase: Phase;
  /** Clue number, from 1; the last clue is `total`. */
  n: number;
  total: number;
  picker: string;
  turn: Turn | null;
  /** Eggs gone from this board, and who got each (null: nobody). */
  taken: Record<string, string | null>;
  scores: Record<string, number>;
  stakes: Record<string, number>;
  texts: Record<string, string>;
  ready: string[];
  /** Seats that have shown they're computer players, by planning a buzz. */
  bots: string[];
  history: Done[];
  /** When the phase in play ends, except while the buzzers are open. */
  actBy: number | null;
  since: number;
}

export interface Shown {
  a: string;
  tries: Try[];
  last?: boolean;
}

export interface BuzzardTableView {
  players: string[];
  bots: string[];
  penalty: boolean;
  phase: Phase;
  n: number;
  total: number;
  board: number;
  boards: number;
  cats: string[];
  values: number[];
  taken: Record<string, string | null>;
  picker: string;
  scores: Record<string, number>;
  cur: {
    c: number;
    r: number;
    value: number;
    cat: string;
    cuckoo: boolean;
    /** Null until the stake is in. */
    q: string | null;
    askedAt: number;
    openAt: number;
    closeAt: number;
    buzzed: string[];
    answering: string | null;
    tries: Try[];
    passed: string[];
  } | null;
  last: { cat: string; q: string | null; done: string[] } | null;
  shown: Shown | null;
  ready: string[];
  actBy: number | null;
  since: number;
}

export interface BuzzardPlayerView extends BuzzardTableView {
  me: string;
  myStake: number | null;
  myText: string | null;
  /** Already decided about this clue (computer players). */
  planned?: boolean;
}

const clueAt = (s: BuzzardState, t: { c: number; r: number }) =>
  CATEGORIES[s.boards[s.board]!.cats[t.c]!]!.clues[s.rows[t.r]!]!;
const catAt = (s: BuzzardState, c: number) => CATEGORIES[s.boards[s.board]!.cats[c]!]!.name;
const valueAt = (s: BuzzardState, r: number) => (s.rows[r]! + 1) * STEP * (s.board + 1);
const topValue = (s: BuzzardState) => valueAt(s, s.rows.length - 1);
const isBot = (s: BuzzardState, id: string) => s.bots.includes(id);
const people = (s: BuzzardState) => s.players.filter((id) => !isBot(s, id));

/** The most this player may stake right now. */
export const limitFor = (v: Pick<BuzzardTableView, 'phase' | 'scores' | 'values'>, id: string) =>
  stakeLimit(v.scores[id] ?? 0, v.phase === 'lastStake' ? FINAL_FLOOR : v.values.at(-1)!);

/** Categories for every board, none sharing an answer with another, and a last clue to match. */
function deal(rows: number[], cuckoos: number[], rng: Rng): { boards: Board[]; final: number } {
  const used = new Set<string>();
  const picked: number[] = [];
  for (const i of rng.shuffle(CATEGORIES.map((_, i) => i))) {
    if (picked.length === COLS * cuckoos.length) break;
    const answers = rows.map((r) => normalize(CATEGORIES[i]!.clues[r]!.a));
    if (answers.some((a) => used.has(a))) continue;
    answers.forEach((a) => used.add(a));
    picked.push(i);
  }
  const boards = cuckoos.map((count, b) => {
    // Never under the smallest eggs, where a stake would come too soon.
    const cells = rows.flatMap((_, r) =>
      r === 0 ? [] : Array.from({ length: COLS }, (_, c) => ({ c, r })),
    );
    const spots: { c: number; r: number }[] = [];
    for (const cell of rng.shuffle(cells)) {
      if (spots.length === count) break;
      if (!spots.some((x) => x.c === cell.c)) spots.push(cell);
    }
    return {
      cats: picked.slice(b * COLS, (b + 1) * COLS),
      cuckoos: spots.map((x) => cellKey(x.c, x.r)),
    };
  });
  const finals = FINALS.map((_, i) => i).filter((i) => !used.has(normalize(FINALS[i]!.a)));
  return { boards, final: rng.pick(finals) };
}

/** Who may still go for the clue on the table. */
const eligible = (s: BuzzardState, t: Turn) =>
  s.players.filter((id) => !t.passed.includes(id) && !t.tries.some((x) => x.id === id));

function leftOn(s: BuzzardState): { c: number; r: number }[] {
  return s.rows.flatMap((_, r) =>
    Array.from({ length: COLS }, (_, c) => ({ c, r })).filter(
      (x) => !(cellKey(x.c, x.r) in s.taken),
    ),
  );
}

function pickEgg(s: BuzzardState, c: number, r: number, now: number): BuzzardState {
  const key = cellKey(c, r);
  const cuckoo = s.boards[s.board]!.cuckoos.includes(key);
  const turn: Turn = {
    c,
    r,
    value: valueAt(s, r),
    cuckoo,
    picker: s.picker,
    askedAt: now,
    openAt: 0,
    closeAt: 0,
    buzzes: [],
    buzzUntil: 0,
    answering: null,
    tries: [],
    passed: [],
    plans: {},
  };
  const base = { ...s, turn, since: now };
  if (cuckoo) return { ...base, phase: 'stake', actBy: now + STAKE_MS };
  const openAt = now + readMs(clueAt(s, turn).q);
  return {
    ...base,
    phase: 'clue',
    turn: { ...turn, openAt, closeAt: openAt + s.pace.open },
    actBy: null,
  };
}

function toAnswer(s: BuzzardState, id: string, ms: number | undefined, now: number): BuzzardState {
  const extra = s.turn!.cuckoo ? readMs(clueAt(s, s.turn!).q) : 0;
  return {
    ...s,
    phase: 'answer',
    turn: { ...s.turn!, answering: id, answeringMs: ms },
    actBy: now + s.pace.answer + extra,
    since: now,
  };
}

/** Moves the clue on: finds who answers, or ends it when nobody can or wants to. */
function settleClue(s: BuzzardState, now: number): BuzzardState {
  if (s.phase !== 'clue') return s;
  let t = s.turn!;
  const open = eligible(s, t);
  const buzzed = (id: string) => t.buzzes.some((b) => b.id === id);
  const planned = open.filter((id) => typeof t.plans[id] === 'number' && !buzzed(id));
  const due = planned.filter((id) => t.openAt + t.plans[id]! <= now);
  // Nobody else is still thinking: the quickest computer player goes straight away.
  if (!t.buzzes.length && !due.length && now >= t.openAt && planned.length === open.length) {
    const next = [...planned].sort((a, b) => t.plans[a]! - t.plans[b]!)[0];
    if (next) due.push(next);
  }
  if (due.length) {
    const first = Math.min(...due.map((id) => t.openAt + t.plans[id]!));
    t = {
      ...t,
      buzzUntil: t.buzzes.length ? t.buzzUntil : first + BUZZ_MS,
      buzzes: [...t.buzzes, ...due.map((id) => ({ id, ms: t.plans[id]! }))],
    };
  }
  const next = t === s.turn ? s : { ...s, turn: t };
  if (!t.buzzes.length) {
    if (!open.length || now >= t.closeAt + GRACE_MS) return reveal(next, now);
    return next;
  }
  const rivals = open.some((id) => !buzzed(id) && !isBot(s, id));
  if (rivals && now < t.buzzUntil) return next;
  return nextBuzz(next, now);
}

/** The quickest buzz still waiting gets to answer. */
function nextBuzz(s: BuzzardState, now: number): BuzzardState {
  const t = s.turn!;
  const [first, ...rest] = [...t.buzzes].sort((a, b) => a.ms - b.ms);
  return toAnswer({ ...s, turn: { ...t, buzzes: rest } }, first!.id, first!.ms, now);
}

function applyAnswer(s: BuzzardState, text: string, now: number): BuzzardState {
  const t = s.turn!;
  const id = t.answering!;
  const right = isRight(text, clueAt(s, t));
  const worth = t.cuckoo ? (s.stakes[id] ?? t.value) : t.value;
  const delta = right ? worth : t.cuckoo || s.penalty ? -worth : 0;
  const one: Try = { id, text, right, delta, ...(t.cuckoo ? {} : { ms: t.answeringMs }) };
  const next: BuzzardState = {
    ...s,
    scores: { ...s.scores, [id]: (s.scores[id] ?? 0) + delta },
    turn: { ...t, answering: null, tries: [...t.tries, one] },
  };
  if (right || t.cuckoo) return reveal(next, now);
  if (t.buzzes.length) return nextBuzz(next, now);
  if (!eligible(next, next.turn!).length) return reveal(next, now);
  // The buzzers open again for everyone who hasn't tried. Bots come in sooner this time.
  const openAt = now + REOPEN_MS;
  const plans = Object.fromEntries(
    Object.entries(t.plans).map(([k, ms]) => [k, ms === null ? null : 700 + Math.round(ms * 0.4)]),
  );
  return {
    ...next,
    phase: 'clue',
    turn: { ...next.turn!, plans, openAt, closeAt: openAt + s.pace.open, buzzUntil: 0 },
    actBy: null,
    since: now,
  };
}

function reveal(s: BuzzardState, now: number): BuzzardState {
  const t = s.turn!;
  const clue = clueAt(s, t);
  const right = t.tries.find((x) => x.right);
  const done: Done = {
    n: s.n,
    board: s.board,
    cat: catAt(s, t.c),
    value: t.value,
    q: clue.q,
    a: clue.a,
    picker: t.picker,
    cuckoo: t.cuckoo,
    tries: t.tries,
  };
  const wrong = t.tries.some((x) => !x.right && x.text);
  return {
    ...s,
    phase: 'reveal',
    picker: right?.id ?? s.picker,
    taken: { ...s.taken, [cellKey(t.c, t.r)]: right?.id ?? null },
    history: [...s.history, done],
    ready: [],
    actBy: now + (wrong ? REVEAL_WRONG_MS : REVEAL_MS),
    since: now,
  };
}

/** After a reveal: the next egg, the next board, or the last clue. */
function advance(s: BuzzardState, now: number): BuzzardState {
  if (s.phase === 'lastReveal') return { ...s, phase: 'over', actBy: null };
  const next: BuzzardState = {
    ...s,
    n: s.n + 1,
    turn: null,
    stakes: {},
    texts: {},
    ready: [],
    phase: 'pick',
    actBy: now + PICK_MS,
    since: now,
  };
  if (leftOn(s).length) return next;
  if (s.board + 1 < s.boards.length) {
    // Whoever is furthest behind opens the second board.
    const low = Math.min(...s.players.map((id) => s.scores[id]!));
    return {
      ...next,
      board: s.board + 1,
      taken: {},
      picker: s.players.find((id) => s.scores[id] === low)!,
    };
  }
  return { ...next, phase: 'lastStake', actBy: now + FINAL_STAKE_MS };
}

function toLastClue(s: BuzzardState, now: number): BuzzardState {
  return {
    ...s,
    phase: 'lastClue',
    actBy: now + readMs(FINALS[s.final]!.q) + s.pace.answer + FINAL_EXTRA_MS,
    since: now,
  };
}

function lastReveal(s: BuzzardState, now: number): BuzzardState {
  const clue = FINALS[s.final]!;
  const tries: Try[] = s.players.map((id) => {
    const text = s.texts[id] ?? '';
    const right = isRight(text, clue);
    const stake = s.stakes[id] ?? 0;
    return { id, text, right, delta: right ? stake : stake ? -stake : 0 };
  });
  const scores = { ...s.scores };
  for (const x of tries) scores[x.id] = scores[x.id]! + x.delta;
  const done: Done = {
    n: s.n,
    board: s.board,
    cat: clue.cat,
    value: 0,
    q: clue.q,
    a: clue.a,
    picker: null,
    cuckoo: false,
    last: true,
    tries,
  };
  return {
    ...s,
    phase: 'lastReveal',
    scores,
    history: [...s.history, done],
    ready: [],
    actBy: now + s.players.length * FINAL_BEAT_MS + FINAL_AFTER_MS,
    since: now,
  };
}

/** The table counts a refused answer: the points it cost come back, and it earns its own. */
function countIt(s: BuzzardState, by: string, id: string): BuzzardState {
  const done = s.history.at(-1)!;
  const one = done.tries.find((x) => x.id === id);
  if (!one || one.right || !one.text) return s;
  if (by === id && people(s).some((p) => p !== id))
    throw new GameError('OWN_ANSWER', 'Someone else has to count it for you.');
  const worth = done.last || done.cuckoo ? (s.stakes[id] ?? done.value) : done.value;
  const fixed: Try = { ...one, right: true, counted: true, delta: worth };
  const tries = done.tries.map((x) => (x.id === id ? fixed : x));
  const first = !done.last && !done.tries.some((x) => x.right);
  return {
    ...s,
    scores: { ...s.scores, [id]: s.scores[id]! - one.delta + worth },
    history: [...s.history.slice(0, -1), { ...done, tries }],
    ...(first ? { picker: id, taken: { ...s.taken, [cellKey(s.turn!.c, s.turn!.r)]: id } } : null),
  };
}

/** Who the game is waiting on. */
function pending(s: BuzzardState): string[] {
  const t = s.turn;
  switch (s.phase) {
    case 'pick':
    case 'stake':
      return [s.picker];
    case 'clue':
      return eligible(s, t!).filter((id) => !t!.buzzes.some((b) => b.id === id));
    case 'answer':
      return [t!.answering!];
    case 'lastStake':
      return s.players.filter((id) => !(id in s.stakes));
    case 'lastClue':
      return s.players.filter((id) => !(id in s.texts));
    default:
      return [];
  }
}

function tableView(s: BuzzardState): BuzzardTableView {
  const t = s.turn;
  const last = s.phase === 'lastStake' || s.phase === 'lastClue' || s.phase === 'lastReveal';
  const final = FINALS[s.final]!;
  const done = s.history.at(-1);
  return {
    players: s.players,
    bots: s.bots,
    penalty: s.penalty,
    phase: s.phase,
    n: s.n,
    total: s.total,
    board: s.board,
    boards: s.boards.length,
    cats: s.boards[s.board]!.cats.map((i) => CATEGORIES[i]!.name),
    values: s.rows.map((_, r) => valueAt(s, r)),
    taken: s.taken,
    picker: s.picker,
    scores: s.scores,
    cur: t && {
      c: t.c,
      r: t.r,
      value: t.value,
      cat: catAt(s, t.c),
      cuckoo: t.cuckoo,
      q: s.phase === 'stake' ? null : clueAt(s, t).q,
      askedAt: t.askedAt,
      openAt: t.openAt,
      closeAt: t.closeAt,
      buzzed: t.buzzes.map((b) => b.id),
      answering: t.answering,
      tries: s.phase === 'reveal' ? done!.tries : t.tries,
      passed: t.passed,
    },
    last: last
      ? {
          cat: final.cat,
          q: s.phase === 'lastStake' ? null : final.q,
          done: s.players.filter((id) => id in (s.phase === 'lastStake' ? s.stakes : s.texts)),
        }
      : null,
    shown:
      done && (s.phase === 'reveal' || s.phase === 'lastReveal' || s.phase === 'over')
        ? { a: done.a, tries: done.tries, last: done.last }
        : null,
    ready: s.ready,
    actBy: s.actBy,
    since: s.since,
  };
}

const pts = (v: number) => v.toLocaleString('en-US').replace('-', '−');
const signed = (v: number) => (v > 0 ? `+${pts(v)}` : pts(v));
const quote = (x: Try) => (x.text ? `“${x.text}”` : 'nothing in time');
const names = (ids: string[]) => {
  const w = ids.map((id) => `{${id}}`);
  return w.length < 2 ? (w[0] ?? '') : `${w.slice(0, -1).join(', ')} and ${w.at(-1)}`;
};

function recapOf(s: BuzzardState): RecapEvent[] {
  return s.history.flatMap((h): RecapEvent[] => {
    const right = h.tries.filter((x) => x.right);
    const where = h.last ? `Last clue, ${h.cat}` : `${h.cat}, ${pts(h.value)}`;
    const head: RecapEvent = {
      round: h.n,
      actor: (h.last ? undefined : (right[0]?.id ?? h.picker)) ?? undefined,
      text: `${where}: ${h.q} ${h.a}.`,
      tag: right.length
        ? h.last
          ? `${right.length} right`
          : `+${pts(right[0]!.delta)}`
        : 'Nobody',
      tone: right.length ? 'good' : 'bad',
      key: h.cuckoo || h.last,
    };
    const rest = h.tries
      .filter((x) => h.last || h.cuckoo || !x.right || x.counted)
      .map((x): RecapEvent => ({
        round: h.n,
        actor: x.id,
        text: `{${x.id}} ${h.cuckoo ? 'found the cuckoo’s egg and ' : ''}said ${quote(x)}${x.counted ? ', and the table counted it' : ''}.`,
        tag: signed(x.delta),
        tone: x.right ? 'good' : 'bad',
        key: h.cuckoo,
      }));
    return [head, ...rest];
  });
}

interface Tally {
  right: number;
  wrong: number;
  best: number;
  fastest: number | null;
}
function tallies(s: BuzzardState): Record<string, Tally> {
  const out: Record<string, Tally> = Object.fromEntries(
    s.players.map((id) => [id, { right: 0, wrong: 0, best: 0, fastest: null }]),
  );
  for (const h of s.history)
    for (const x of h.tries) {
      const t = out[x.id]!;
      if (x.right) {
        t.right++;
        t.best = Math.max(t.best, x.delta);
        if (x.ms !== undefined) t.fastest = Math.min(t.fastest ?? Infinity, x.ms);
      } else t.wrong++;
    }
  return out;
}

const secs = (ms: number) => `${(ms / 1000).toFixed(2)}s`;

function storyOf(s: BuzzardState, winners: string[]): GameStory | undefined {
  if (!s.history.length) return undefined;
  const by = tallies(s);
  const race =
    s.history.length > 1
      ? raceStory({
          series: s.players.map((id) => ({
            playerId: id,
            points: s.history.reduce(
              (acc, h) => [...acc, acc.at(-1)! + (h.tries.find((x) => x.id === id)?.delta ?? 0)],
              [0],
            ),
          })),
          winners,
          step: 'clue',
          title: 'Score',
          unit: ' points',
        })
      : undefined;
  const headlines: StoryHeadline[] = [];
  const facts: StoryFact[] = [];

  let quick: { id: string; ms: number; a: string } | null = null;
  let big: { id: string; delta: number; a: string; cuckoo: boolean } | null = null;
  for (const h of s.history)
    for (const x of h.tries) {
      if (x.right && x.ms !== undefined && x.ms < (quick?.ms ?? Infinity))
        quick = { id: x.id, ms: x.ms, a: h.a };
      if (x.right && !h.last && x.delta > (big?.delta ?? 0))
        big = { id: x.id, delta: x.delta, a: h.a, cuckoo: h.cuckoo };
      if (h.cuckoo)
        facts.push({
          label: 'Cuckoo’s egg',
          text: x.right
            ? `{${x.id}} staked ${pts(x.delta)} on a cuckoo’s egg and got it: ${h.a}.`
            : `{${x.id}} staked ${pts(-x.delta)} on a cuckoo’s egg and lost it. The answer was ${h.a}.`,
          playerIds: [x.id],
          tone: x.right ? 'good' : 'bad',
        });
    }
  if (quick) {
    headlines.push({
      label: 'Quickest buzz',
      value: secs(quick.ms),
      detail: `{${quick.id}}, ${quick.a}`,
      playerId: quick.id,
    });
  }
  if (big)
    facts.push({
      label: 'Biggest egg',
      text: `{${big.id}} took ${pts(big.delta)} for ${big.a}.`,
      playerIds: [big.id],
      tone: 'good',
    });
  const stumped = s.history.filter((h) => !h.tries.some((x) => x.right));
  if (stumped.length)
    facts.push({
      label: 'Stumped',
      text:
        stumped.length === 1
          ? `Nobody got “${stumped[0]!.q}” It was ${stumped[0]!.a}.`
          : `${stumped.length} of the ${s.history.length} clues beat everyone, among them ${stumped[0]!.a} and ${stumped[1]!.a}.`,
      tone: 'bad',
    });
  const last = s.history.at(-1)!;
  if (last.last) {
    const got = last.tries.filter((x) => x.right).map((x) => x.id);
    facts.push({
      label: 'The last clue',
      text: got.length
        ? `${names(got)} got the last clue: ${last.a}.`
        : `Nobody got the last clue. It was ${last.a}.`,
      playerIds: got,
      tone: got.length ? 'good' : 'bad',
    });
  }
  const sharp = s.players.filter((id) => by[id]!.right >= 4 && by[id]!.wrong === 0);
  if (sharp.length)
    facts.push({
      label: 'Never wrong',
      text: `${names(sharp)} didn’t give a single wrong answer.`,
      playerIds: sharp,
      tone: 'good',
    });

  const bars: StoryBars[] = [];
  const rows = s.players
    .map((playerId) => ({ playerId, value: by[playerId]!.right }))
    .sort((a, b) => b.value - a.value);
  if (rows[0]!.value) bars.push({ title: 'Clues answered', rows });
  return buildStory({ race, headlines, facts, bars });
}

function resultOf(s: BuzzardState, early: boolean): GameResult {
  const top = Math.max(...s.players.map((id) => s.scores[id]!));
  const winners = s.players.filter((id) => s.scores[id] === top);
  const order = [...s.players].sort((a, b) => s.scores[b]! - s.scores[a]!);
  const by = tallies(s);
  const highlights: Highlight[] = [];
  const best = Math.max(...s.players.map((id) => by[id]!.right));
  if (best > 0)
    highlights.push({
      award: 'Know-it-all',
      playerIds: s.players.filter((id) => by[id]!.right === best),
      text: `${best} ${best === 1 ? 'clue' : 'clues'} answered`,
      value: best,
    });
  const stake = s.history
    .flatMap((h) => (h.cuckoo || h.last ? h.tries.filter((x) => x.right) : []))
    .sort((a, b) => b.delta - a.delta)[0];
  if (stake && stake.delta > 0)
    highlights.push({
      award: 'Nerve',
      playerIds: [stake.id],
      text: `staked ${pts(stake.delta)} and won it`,
      value: stake.delta,
    });
  return {
    winners,
    summary: `${names(winners)} ${early ? 'led' : 'won'} with ${pts(top)}`,
    reveal: { scores: s.scores },
    recap: recapOf(s),
    roundName: 'Clue',
    story: storyOf(s, winners),
    highlights,
    stats: {
      columns: ['Points', 'Right', 'Wrong', 'Quickest'],
      rows: order.map((playerId) => {
        const t = by[playerId]!;
        return {
          playerId,
          values: [
            s.scores[playerId]!,
            t.right,
            t.wrong,
            t.fastest === null ? '–' : secs(t.fastest),
          ],
        };
      }),
    },
    standings: s.players.map((playerId) => ({
      playerId,
      outcome:
        winners.length === s.players.length ? 'draw' : winners.includes(playerId) ? 'win' : 'loss',
    })),
  };
}

export const defaultOptions = (): BuzzardOptions => ({
  length: 'One board',
  time: 'Normal',
  penalty: true,
});

export const buzzard: GameModule<
  BuzzardState,
  BuzzardAction,
  BuzzardPlayerView,
  BuzzardTableView,
  BuzzardOptions
> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions,

  setup({ playerIds, options, rng, now }) {
    const rows = ROWS[options.length];
    const { boards, final } = deal(rows, CUCKOOS[options.length], rng);
    return {
      players: playerIds,
      rows,
      boards,
      board: 0,
      final,
      pace: PACE[options.time],
      penalty: options.penalty,
      phase: 'pick',
      n: 1,
      total: boards.length * rows.length * COLS + 1,
      picker: rng.pick(playerIds),
      turn: null,
      taken: {},
      scores: Object.fromEntries(playerIds.map((id) => [id, 0])),
      stakes: {},
      texts: {},
      ready: [],
      bots: [],
      history: [],
      actBy: now + PICK_MS,
      since: now,
    };
  },

  getTableView: tableView,
  getPlayerView(s, me) {
    return {
      ...tableView(s),
      me,
      myStake: s.stakes[me] ?? null,
      myText: s.texts[me] ?? null,
      ...(s.turn && me in s.turn.plans ? { planned: true } : null),
    };
  },

  applyAction(s, me, action, _rng, now) {
    if (s.phase === 'over') throw new GameError('GAME_OVER', 'The game is over.');
    if (!s.players.includes(me)) throw new GameError('NOT_A_PLAYER', 'You’re not in this game.');
    const t = s.turn;
    // A move about an earlier clue that arrived late.
    if ('n' in action && action.n !== s.n) return s;

    switch (action.type) {
      case 'pick': {
        if (s.phase !== 'pick') return s;
        if (me !== s.picker) throw new GameError('NOT_YOURS', 'Someone else is choosing.');
        const { c, r } = action;
        if (c >= COLS || r >= s.rows.length || cellKey(c, r) in s.taken)
          throw new GameError('BAD_EGG', 'That egg is gone.');
        return pickEgg(s, c, r, now);
      }

      case 'stake': {
        const last = s.phase === 'lastStake';
        if (!last && s.phase !== 'stake') return s;
        if (!last && me !== s.picker) throw new GameError('NOT_YOURS', 'It isn’t your egg.');
        if (me in s.stakes) return s;
        const most = stakeLimit(s.scores[me]!, last ? FINAL_FLOOR : topValue(s));
        if (action.amount > most || action.amount < (last ? 0 : STEP) || action.amount % STEP)
          throw new GameError('BAD_STAKE', `Stake up to ${pts(most)}.`);
        const next = { ...s, stakes: { ...s.stakes, [me]: action.amount } };
        if (!last) return toAnswer(next, me, undefined, now);
        return pending(next).length ? next : toLastClue(next, now);
      }

      case 'buzz': {
        if (s.phase !== 'clue' || !t) return s;
        if (!eligible(s, t).includes(me) || t.buzzes.some((b) => b.id === me)) return s;
        const since = now - t.openAt;
        if (since < -GRACE_MS) throw new GameError('TOO_SOON', 'The buzzers aren’t open yet.');
        // Never later than now, and never sooner than a thumb could be.
        const ms = Math.round(Math.max(80, Math.min(action.ms, Math.max(since, 80))));
        return settleClue(
          {
            ...s,
            turn: {
              ...t,
              buzzes: [...t.buzzes, { id: me, ms }],
              buzzUntil: t.buzzes.length ? t.buzzUntil : now + BUZZ_MS,
            },
          },
          now,
        );
      }

      case 'plan': {
        if (s.phase !== 'clue' || !t || me in t.plans) return s;
        return settleClue(
          {
            ...s,
            bots: isBot(s, me) ? s.bots : [...s.bots, me],
            turn: {
              ...t,
              plans: { ...t.plans, [me]: action.ms },
              passed: action.ms === null ? [...t.passed, me] : t.passed,
            },
          },
          now,
        );
      }

      case 'pass': {
        if (s.phase !== 'clue' || !t || !eligible(s, t).includes(me)) return s;
        if (t.buzzes.some((b) => b.id === me)) return s;
        return settleClue({ ...s, turn: { ...t, passed: [...t.passed, me] } }, now);
      }

      case 'answer': {
        const text = action.text.replace(/\s+/g, ' ').trim();
        if (s.phase === 'lastClue') {
          if (me in s.texts) return s;
          const next = { ...s, texts: { ...s.texts, [me]: text } };
          return pending(next).length ? next : lastReveal(next, now);
        }
        if (s.phase !== 'answer') return s;
        if (t!.answering !== me) throw new GameError('NOT_YOURS', 'Someone else is answering.');
        return applyAnswer(s, text, now);
      }

      case 'count':
        if (s.phase !== 'reveal' && s.phase !== 'lastReveal') return s;
        return countIt(s, me, action.id);

      case 'ready': {
        if (s.phase !== 'reveal' && s.phase !== 'lastReveal') return s;
        if (s.ready.includes(me)) return s;
        const next = { ...s, ready: [...s.ready, me] };
        return people(s).every((id) => next.ready.includes(id)) ? advance(next, now) : next;
      }
    }
  },

  waitingOn: pending,

  nextTimer(s) {
    const t = s.turn;
    if (s.phase === 'clue' && t) {
      if (t.buzzes.length) return { id: 'buzz', at: t.buzzUntil };
      const plans = eligible(s, t).flatMap((id) => t.plans[id] ?? []);
      return { id: 'clue', at: Math.min(t.closeAt + GRACE_MS, ...plans.map((p) => t.openAt + p)) };
    }
    const grace = s.phase === 'answer' || s.phase === 'lastClue' ? GRACE_MS : 0;
    return s.actBy === null ? null : { id: s.phase, at: s.actBy + grace };
  },

  onTimer(s, _id, rng, now) {
    switch (s.phase) {
      case 'pick': {
        const { c, r } = rng.pick(leftOn(s));
        return pickEgg(s, c, r, now);
      }
      case 'stake':
        return toAnswer({ ...s, stakes: { [s.picker]: s.turn!.value } }, s.picker, undefined, now);
      case 'clue':
        return settleClue(s, now);
      case 'answer':
        return applyAnswer(s, '', now);
      case 'reveal':
      case 'lastReveal':
        return advance(s, now);
      case 'lastStake':
        return toLastClue(s, now);
      case 'lastClue':
        return lastReveal(s, now);
      default:
        return s;
    }
  },

  announce(prev, next) {
    if (!prev) return [];
    const out: string[] = [];
    if (prev.phase === 'pick' && next.phase === 'stake')
      out.push(`{${next.picker}} found a cuckoo’s egg.`);
    if (next.board > prev.board) out.push('Second board: everything counts double.');
    if (prev.phase !== 'lastReveal' && next.phase === 'lastReveal')
      out.push(`The last answer was “${next.history.at(-1)!.a}”.`);
    return out;
  },

  // A bot decides about a clue while everyone reads it, then the rest follow in the same breath.
  botDelayMs(s) {
    const t = s.turn;
    if (s.phase === 'clue' && t)
      return Object.keys(t.plans).length ? 40 : Math.round((t.openAt - t.askedAt) * 0.45);
    if (s.phase === 'lastStake') return Object.keys(s.stakes).length ? 300 : 3_000;
    if (s.phase === 'lastClue') return Object.keys(s.texts).length ? 300 : 6_000;
    return s.phase === 'pick' ? 1_800 : 2_600;
  },
  bot: buzzardBot,
  // Every phase has a clock, and knowing the answers for someone who's away would be cheating.
  playForAway: false,

  partialResult: (s) => (s.phase === 'over' || !s.history.length ? null : resultOf(s, true)),
  getResult: (s) => (s.phase === 'over' ? resultOf(s, false) : null),
};
