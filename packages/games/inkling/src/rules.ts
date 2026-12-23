import { botFate, GameError, type BotLevel, type GameModule } from '@jackdaw/engine';
import { isWord } from '@jackdaw/game-wordhoard';
import {
  announceRun,
  boardOf,
  checkTurn,
  clock,
  closeRun,
  finishBoard,
  finished,
  plural,
  runResult,
  runTimer,
  runWaiting,
  sinceOf,
  startRun,
  type Run,
} from '@jackdaw/race';
import { z } from 'zod';
import { answersOf } from './answers';
import { fits, markGuess, strictProblem, type Mark } from './marks';
import { meta } from './meta';

/**
 * Inkling: find the hidden word in six guesses. Everyone gets the same words in the same order.
 * A word found on the first guess is worth 6 points, on the sixth 1, and a word missed 0; the
 * quicker run breaks a tie. The server holds the words and marks every guess, so a phone only
 * learns an answer once its own board is finished, and never another player's letters.
 */
export const TRIES = 6;
export const MAX_WORDS = 10;

export const optionsSchema = z.object({
  letters: z.enum(['4', '5', '6']).describe('Letters'),
  words: z.number().int().min(1).max(MAX_WORDS).describe('Words'),
  strict: z.boolean().describe('Strict clues'),
});
export type InklingOptions = z.infer<typeof optionsSchema>;

export const actionSchema = z.object({
  type: z.literal('guess'),
  /** Which word (0-based), so a late resend can't count against the next one. */
  board: z.number().int().min(0).max(MAX_WORDS),
  /** How many guesses were on the board when it was made: a resend is refused, not counted. */
  row: z.number().int().min(0).max(TRIES),
  word: z
    .string()
    .regex(/^[a-zA-Z]{4,6}$/)
    .transform((w) => w.toLowerCase()),
});
export type InklingAction = z.infer<typeof actionSchema>;

export interface Guess {
  word: string;
  marks: Mark[];
}

export interface InklingState {
  run: Run;
  letters: number;
  strict: boolean;
  /** Secret: the words, in order. */
  answers: string[];
  /** Secret from everyone else: each player's guesses on every board so far. */
  guesses: Record<string, Guess[][]>;
}

export interface InklingTableView {
  run: Run;
  letters: number;
  tries: number;
  strict: boolean;
  /** Everyone's marks on the word they're on: the pattern, never the letters. */
  patterns: Record<string, Mark[][]>;
  /** Each player's finished boards, as patterns. */
  past: Record<string, Mark[][][]>;
}

export interface InklingPlayerView extends InklingTableView {
  me: string;
  /** The word this player is on (0-based), or `count` once done. */
  board: number;
  since: number;
  guesses: Guess[];
  /** Their finished words, with the answers. */
  finished: { answer: string; guesses: Guess[] }[];
}

export interface InklingReveal {
  letters: number;
  words: { answer: string; tries: Record<string, number | null> }[];
}

const marksOnly = (rows: Guess[]): Mark[][] => rows.map((g) => g.marks);

function tableView(s: InklingState): InklingTableView {
  const at = (id: string) => boardOf(s.run, id);
  return {
    run: s.run,
    letters: s.letters,
    tries: TRIES,
    strict: s.strict,
    patterns: Object.fromEntries(
      s.run.players.map((id) => [id, marksOnly(s.guesses[id]![at(id)] ?? [])]),
    ),
    past: Object.fromEntries(
      s.run.players.map((id) => [id, s.guesses[id]!.slice(0, at(id)).map(marksOnly)]),
    ),
  };
}

export const pointsFor = (tries: number | null): number => (tries === null ? 0 : TRIES + 1 - tries);

function result(s: InklingState, early: boolean) {
  const tries = (id: string, n: number): number | null => {
    const e = s.run.done[id]![n];
    return e?.won ? s.guesses[id]![n]!.length : null;
  };
  const seen = Math.max(0, ...s.run.players.map((id) => boardOf(s.run, id)));
  const words = s.answers.slice(0, Math.max(seen, early ? 0 : s.run.count)).map((answer, n) => ({
    answer,
    tries: Object.fromEntries(s.run.players.map((id) => [id, tries(id, n)])),
  }));
  const facts = [];
  // The word that gave the table the most trouble, and any lucky first or second guess.
  const hard = words
    .map((w) => {
      const all = Object.values(w.tries);
      const played = s.run.players.filter((id) => boardOf(s.run, id) > words.indexOf(w)).length;
      return { w, missed: played - all.filter((t) => t !== null).length, played };
    })
    .filter((x) => x.played > 1 && x.missed > 0)
    .sort((a, b) => b.missed - a.missed)[0];
  if (hard)
    facts.push({
      label: 'Stumper',
      text: `${hard.w.answer.toUpperCase()} got away from ${hard.missed} of ${plural(hard.played, 'player')}.`,
      tone: 'bad' as const,
    });
  for (const w of words)
    for (const [id, t] of Object.entries(w.tries))
      if (t !== null && t <= 2)
        facts.push({
          label: t === 1 ? 'First try' : 'Two guesses',
          text: `{${id}} had an inkling: ${w.answer.toUpperCase()} in ${t}.`,
          playerIds: [id],
          tone: 'good' as const,
        });
  return runResult(s.run, {
    unit: 'word',
    early,
    reveal: { letters: s.letters, words } satisfies InklingReveal,
    facts: facts.slice(0, 4),
    ...(s.run.players.length > 1
      ? {
          bars: [
            {
              title: 'Guesses used',
              rows: s.run.players.map((playerId) => ({
                playerId,
                value: s.guesses[playerId]!.reduce((n, g) => n + g.length, 0),
              })),
            },
          ],
        }
      : {}),
  });
}

/** Milliseconds a bot thinks before each guess. */
function botWait(level: BotLevel, key: string): number {
  const base: Record<BotLevel, number> = { easy: 14_000, normal: 10_000, hard: 7_000 };
  return base[level] * (0.6 + botFate(key).next() * 0.9);
}

export const inkling: GameModule<
  InklingState,
  InklingAction,
  InklingPlayerView,
  InklingTableView,
  InklingOptions
> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: (n) => ({ letters: '5', words: n === 1 ? 1 : 3, strict: false }),

  setup: ({ playerIds, options, rng, now }) => {
    const letters = Number(options.letters);
    return {
      run: startRun(playerIds, options.words, now, 150_000),
      letters,
      strict: options.strict,
      answers: rng.shuffle(answersOf(letters)).slice(0, options.words),
      guesses: Object.fromEntries(playerIds.map((id) => [id, []])),
    };
  },

  getPlayerView(s, me) {
    const board = boardOf(s.run, me);
    const mine = s.guesses[me] ?? [];
    return {
      ...tableView(s),
      me,
      board,
      since: sinceOf(s.run, me),
      guesses: finished(s.run, me) ? [] : (mine[board] ?? []),
      finished: mine.slice(0, board).map((guesses, i) => ({ answer: s.answers[i]!, guesses })),
    };
  },
  getTableView: tableView,

  applyAction(s, id, action, _rng, now) {
    checkTurn(s.run, id, action.board);
    const mine = s.guesses[id]!;
    const rows = mine[action.board] ?? [];
    if (action.row !== rows.length) throw new GameError('STALE', 'That guess was already counted.');
    if (action.word.length !== s.letters)
      throw new GameError('LENGTH', `Guesses are ${s.letters} letters long.`);
    if (rows.some((g) => g.word === action.word))
      throw new GameError('REPEAT', 'You already tried that word.');
    const answer = s.answers[action.board]!;
    if (action.word !== answer && !isWord(action.word))
      throw new GameError('NOT_A_WORD', `${action.word.toUpperCase()} isn't in the word list.`);
    const strict = s.strict ? strictProblem(action.word, rows) : null;
    if (strict) throw new GameError('STRICT', strict);

    const next = [...rows, { word: action.word, marks: markGuess(action.word, answer) }];
    const guesses = { ...s.guesses, [id]: [...mine.slice(0, action.board), next] };
    const won = action.word === answer;
    if (!won && next.length < TRIES) return { ...s, guesses };
    const n = action.board + 1;
    return {
      ...s,
      guesses,
      run: finishBoard(
        s.run,
        id,
        {
          won,
          points: pointsFor(won ? next.length : null),
          note: won ? plural(next.length, 'guess').replace('guesss', 'guesses') : 'Missed',
        },
        now,
        {
          unit: 'word',
          text: won
            ? `{${id}} found word ${n} in ${next.length === 1 ? 'one guess' : `${next.length} guesses`} (${clock(now - sinceOf(s.run, id))})`
            : `{${id}} ran out of guesses on word ${n}`,
          tag: won ? `${next.length}/${TRIES}` : 'Missed',
          tone: won ? (next.length <= 3 ? 'good' : undefined) : 'bad',
        },
      ),
    };
  },

  nextTimer: (s) => runTimer(s.run),
  onTimer: (s, timer, _rng, now) => {
    const run = closeRun(s.run, timer, now);
    return run === s.run ? s : { ...s, run };
  },
  waitingOn: (s) => runWaiting(s.run),
  announce: (prev, next) =>
    announceRun(
      prev?.run ?? null,
      next.run,
      `${plural(next.run.count, 'word')} of ${next.letters} letters, ${TRIES} guesses each.`,
    ),
  getResult: (s) => (s.run.over ? result(s, false) : null),
  partialResult: (s) => result(s, !s.run.over),

  // Everyone races on their own board, so each computer player keeps its own clock.
  realTime: true,
  botDelayMs: 1500,
  bot({ view, playerId, now, level, rng }) {
    if (view.run.over || view.board >= view.run.count) return null;
    const row = view.guesses.length;
    // Each guess has its own moment, measured from when this board began.
    let due = view.since;
    for (let i = 0; i <= row; i++)
      due += botWait(level, `${playerId}:${view.run.startedAt}:${view.board}:${i}`);
    if (now < due) return null;
    const list = answersOf(view.letters);
    const left = list.filter(
      (w) => fits(w, view.guesses) && !view.guesses.some((g) => g.word === w),
    );
    const slip = { easy: 0.45, normal: 0.15, hard: 0 }[level];
    // A slip is a word that only keeps the letters in their right places.
    const loose =
      rng.next() < slip
        ? list.filter(
            (w) =>
              !view.guesses.some((g) => g.word === w) &&
              view.guesses.every((g) =>
                g.marks.every((m, i) => m !== 'right' || w[i] === g.word[i]),
              ) &&
              (!view.strict || strictProblem(w, view.guesses) === null),
          )
        : left;
    const pool = loose.length ? loose : left;
    if (!pool.length) return null;
    let word = pool[Math.floor(rng.next() * pool.length)]!;
    if (level === 'hard') word = bestGuess(pool, rng.next());
    return { type: 'guess', board: view.board, row, word };
  },
};

/** The word that splits what's left most evenly, looking at a sample to stay quick. */
function bestGuess(pool: string[], luck: number): string {
  if (pool.length <= 2) return pool[Math.floor(luck * pool.length)]!;
  const step = Math.max(1, Math.floor(pool.length / 24));
  const from = Math.floor(luck * step);
  const sample = pool.filter((_, i) => i % step === from).slice(0, 24);
  const against = pool.filter((_, i) => i % Math.max(1, Math.floor(pool.length / 80)) === 0);
  let best = sample[0]!;
  let score = Infinity;
  for (const w of sample) {
    const buckets = new Map<string, number>();
    for (const a of against) {
      const k = markGuess(w, a).join('');
      buckets.set(k, (buckets.get(k) ?? 0) + 1);
    }
    const size = [...buckets.values()].reduce((sum, n) => sum + n * n, 0);
    if (size < score) {
      score = size;
      best = w;
    }
  }
  return best;
}
