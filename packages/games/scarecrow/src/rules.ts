import { botFate, GameError, type BotLevel, type GameModule, type Rng } from '@jackdaw/engine';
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
import { KINDS, phrasesOf, type Kind } from './bank';
import { meta } from './meta';
import {
  checkGuesser,
  checkSetter,
  closeTurn,
  guessersOf,
  HURRY_MS,
  openTurn,
  phraseProblem,
  startGuessing,
  tidy,
  turnsResult,
  type LastPhrase,
  type Setting,
} from './turns';

/**
 * Hangman, with crows: guess a phrase letter by letter. Everyone gets the same phrases in the same order. A
 * letter that isn't there brings a crow, and the seventh crow ends the phrase. A phrase found is
 * worth one point and one more for each crow that never came; the quicker run breaks a tie. The
 * server holds the phrases, so a phone only ever learns the letters it has found. The phrases come
 * from the bank, or the players take turns putting them in (turns.ts).
 */
export const CROWS = 7;
export const MAX_PHRASES = 10;

export const optionsSchema = z.object({
  /** Missing in lobbies saved before players could choose. */
  from: z.enum(['list', 'players']).default('list').describe('Phrases from'),
  turns: z.number().int().min(1).max(3).default(1).describe('Turns each'),
  phrases: z.number().int().min(1).max(MAX_PHRASES).describe('Phrases'),
  kind: z.enum(['any', 'animals', 'food', 'places', 'home', 'sayings']).describe('About'),
});
export type ScarecrowOptions = z.infer<typeof optionsSchema>;

/** Which phrase (0-based), so a late resend can't count against the next one. */
const board = z.number().int().min(0).max(60);
export const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('letter'), board, letter: z.string().regex(/^[a-z]$/) }),
  /** The setter's phrase; without one, the bank picks. */
  z.object({
    type: z.literal('set'),
    board,
    text: z.string().max(60).optional(),
    clue: z.string().max(40).optional(),
  }),
]);
export type ScarecrowAction = z.infer<typeof actionSchema>;

export interface Phrase {
  text: string;
  /** Missing for a phrase a player put in. */
  kind?: Kind;
}
export interface ScarecrowState {
  run: Run;
  /** Secret: the phrases, in order. */
  phrases: Phrase[];
  /** Secret from everyone else: the letters each player has tried on every phrase so far. */
  tried: Record<string, string[][]>;
  /** Set while players take turns putting in phrases. */
  setting?: Setting;
  last?: LastPhrase;
}

/** What the table may see of a player's phrase: which places are filled, never with what. */
export interface Progress {
  filled: boolean[][];
  crows: number;
}
export interface ScarecrowTableView {
  run: Run;
  progress: Record<string, Progress>;
  /** Taking turns: whose phrase it is, how far everyone is, and the phrase before it. */
  setting?: Setting & { n: number };
  last?: LastPhrase;
}
export interface PhraseView {
  /** The phrase, word by word; null where the letter hasn't been found. */
  words: (string | null)[][];
  kind: string;
  hits: string[];
  misses: string[];
  /** The whole phrase, once it's over. */
  answer?: string;
  won?: boolean;
}
export interface ScarecrowPlayerView extends ScarecrowTableView {
  me: string;
  board: number;
  since: number;
  /** The phrase this player is on, or null once done. */
  phrase: PhraseView | null;
  finished: PhraseView[];
}
export interface ScarecrowReveal {
  phrases: { text: string; kind: string; setter?: string; crows: Record<string, number | null> }[];
}

const missesIn = (text: string, tried: string[]) => tried.filter((c) => !text.includes(c));
const solved = (text: string, tried: string[]) =>
  [...text].every((c) => c === ' ' || tried.includes(c));

function phraseView(p: Phrase, tried: string[], over: boolean): PhraseView {
  const misses = missesIn(p.text, tried);
  return {
    words: p.text.split(' ').map((w) => [...w].map((c) => (tried.includes(c) ? c : null))),
    kind: p.kind ? KINDS[p.kind] : '',
    hits: tried.filter((c) => p.text.includes(c)),
    misses,
    ...(over ? { answer: p.text, won: misses.length < CROWS } : {}),
  };
}

/** The phrase a player is on: their own pace through the bank, or the turn everyone shares. */
const boardFor = (s: ScarecrowState, id: string): number => boardOf(s.run, id);

function tableView(s: ScarecrowState): ScarecrowTableView {
  return {
    run: s.run,
    ...(s.setting ? { setting: { ...s.setting, n: boardFor(s, s.setting.setter) } } : {}),
    ...(s.last ? { last: s.last } : {}),
    progress: Object.fromEntries(
      s.run.players.map((id) => {
        // Once done, the last phrase stays up.
        const n = Math.min(boardOf(s.run, id), s.run.count - 1);
        const p = s.phrases[n];
        if (!p) return [id, { filled: [], crows: 0 }];
        const v = phraseView(p, s.tried[id]![n] ?? [], false);
        return [
          id,
          { filled: v.words.map((w) => w.map((c) => c !== null)), crows: v.misses.length },
        ];
      }),
    ),
  };
}

export const pointsFor = (crows: number): number => (crows >= CROWS ? 0 : 1 + CROWS - 1 - crows);

function result(s: ScarecrowState, early: boolean) {
  const seen = Math.max(0, ...s.run.players.map((id) => boardOf(s.run, id)));
  const phrases = s.phrases.slice(0, Math.max(seen, early ? 0 : s.run.count)).map((p, n) => ({
    text: p.text,
    kind: p.kind ? (KINDS[p.kind] as string) : '',
    ...(s.setting ? { setter: s.run.players[n % s.run.players.length]! } : {}),
    crows: Object.fromEntries(
      s.run.players.map((id) => [
        id,
        s.run.done[id]![n]?.won ? missesIn(p.text, s.tried[id]![n] ?? []).length : null,
      ]),
    ),
  }));
  // Nobody guesses their own phrase.
  for (const p of phrases) if (p.setter) delete p.crows[p.setter];
  const facts: { label: string; text: string; playerIds?: string[]; tone?: 'good' | 'bad' }[] = [];
  for (const p of phrases)
    for (const [id, crows] of Object.entries(p.crows))
      if (crows === 0)
        facts.push({
          label: 'Not a crow',
          text: `{${id}} spelled out “${p.text}” without a wrong letter.`,
          playerIds: [id],
          tone: 'good',
        });
  const wrong = new Map<string, number>();
  for (const id of s.run.players)
    s.tried[id]!.forEach((tried, n) =>
      missesIn(s.phrases[n]!.text, tried ?? []).forEach((c) =>
        wrong.set(c, (wrong.get(c) ?? 0) + 1),
      ),
    );
  const worst = [...wrong].sort((a, b) => b[1] - a[1])[0];
  if (worst && worst[1] > 2)
    facts.push({
      label: 'Crow bait',
      text: `${worst[0].toUpperCase()} brought ${worst[1]} crows, more than any other letter.`,
      tone: 'bad',
    });
  const base = runResult(s.run, {
    unit: 'phrase',
    early,
    reveal: { phrases } satisfies ScarecrowReveal,
    facts: facts.slice(0, 4),
    ...(s.run.players.length > 1
      ? {
          bars: [
            {
              title: 'Crows',
              rows: s.run.players.map((playerId) => ({
                playerId,
                value: s.tried[playerId]!.reduce(
                  (n, tried, i) => n + missesIn(s.phrases[i]!.text, tried ?? []).length,
                  0,
                ),
              })),
            },
          ],
        }
      : {}),
  });
  return s.setting ? turnsResult(s.run, base) : base;
}

/** Puts a phrase in play for everyone but the setter. */
const withPhrase = (s: ScarecrowState, p: Phrase, clue: string, now: number): ScarecrowState => ({
  ...s,
  phrases: [...s.phrases, p],
  setting: startGuessing(s.setting!, clue, now),
});

/** Ends the turn and hands it to the next player, unless that was the last one. */
function nextTurn(s: ScarecrowState, now: number): ScarecrowState {
  const n = boardFor(s, s.setting!.setter);
  const { run, last } = closeTurn(s.run, s.setting!, s.phrases[n]!.text, n, now, pointsFor);
  return { ...s, run, last, setting: run.over ? s.setting! : openTurn(run, n + 1, now) };
}

const bankPhrase = (s: ScarecrowState, rng: Rng): Phrase =>
  rng.pick(phrasesOf('any').filter((p) => !s.phrases.some((q) => q.text === p.text)));

/** Milliseconds a bot thinks before each letter. */
function botWait(level: BotLevel, key: string): number {
  const base: Record<BotLevel, number> = { easy: 5200, normal: 3900, hard: 2800 };
  return base[level] * (0.6 + botFate(key).next() * 0.9);
}
const COMMON = 'etaoinsrhldcumfpgwybvkxjqz';

export const scarecrow: GameModule<
  ScarecrowState,
  ScarecrowAction,
  ScarecrowPlayerView,
  ScarecrowTableView,
  ScarecrowOptions
> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: (n) => ({ from: 'list', turns: 1, phrases: n === 1 ? 1 : 3, kind: 'any' }),

  validateOptions: (o, n) =>
    o.from === 'players' && n < 2 ? 'Taking turns needs at least two players.' : null,

  setup({ playerIds, options, rng, now }) {
    const tried = Object.fromEntries(playerIds.map((id) => [id, []]));
    if (options.from === 'players') {
      const run = startRun(rng.shuffle(playerIds), playerIds.length * options.turns, now);
      return { run, phrases: [], tried, setting: openTurn(run, 0, now) };
    }
    return {
      run: startRun(playerIds, options.phrases, now, 90_000),
      phrases: rng.shuffle(phrasesOf(options.kind)).slice(0, options.phrases),
      tried,
    };
  },

  getPlayerView(s, me) {
    const board = boardOf(s.run, me);
    const mine = s.tried[me] ?? [];
    if (s.setting) {
      const p = s.phrases[board];
      // The setter sees their own phrase; a guesser sees it whole once they're through.
      const over = me === s.setting.setter || s.setting.out[me] !== undefined;
      return {
        ...tableView(s),
        me,
        board,
        since: s.setting.since,
        phrase: p && !s.run.over ? phraseView(p, mine[board] ?? [], over) : null,
        finished: [],
      };
    }
    return {
      ...tableView(s),
      me,
      board,
      since: sinceOf(s.run, me),
      phrase: finished(s.run, me) ? null : phraseView(s.phrases[board]!, mine[board] ?? [], false),
      finished: mine.slice(0, board).map((t, i) => phraseView(s.phrases[i]!, t, true)),
    };
  },
  getTableView: tableView,

  applyAction(s, id, action, rng, now) {
    if (action.type === 'set') {
      if (!s.setting) throw new GameError('NO_TURNS', 'The phrases come from the list this time.');
      checkSetter(s.run, s.setting, id, action.board !== boardFor(s, id));
      if (action.text === undefined) {
        const p = bankPhrase(s, rng);
        return withPhrase(s, p, KINDS[p.kind!], now);
      }
      const text = tidy(action.text);
      const problem = phraseProblem(text);
      if (problem) throw new GameError('BAD_PHRASE', problem);
      return withPhrase(s, { text }, action.clue?.trim().replace(/\s+/g, ' ') ?? '', now);
    }
    if (s.setting) checkGuesser(s.run, s.setting, id, action.board !== boardFor(s, id));
    else checkTurn(s.run, id, action.board);
    const mine = s.tried[id]!;
    const before = mine[action.board] ?? [];
    if (before.includes(action.letter))
      throw new GameError('REPEAT', `You already tried ${action.letter.toUpperCase()}.`);
    const { text } = s.phrases[action.board]!;
    const next = [...before, action.letter];
    const tried = { ...s.tried, [id]: [...mine.slice(0, action.board), next] };
    const crows = missesIn(text, next).length;
    const won = solved(text, next);
    if (!won && crows < CROWS) return { ...s, tried };
    if (s.setting) {
      const out = { ...s.setting.out, [id]: { won, crows, at: now } };
      const limitAt = Math.min(s.setting.limitAt, now + HURRY_MS);
      const on = { ...s, tried, setting: { ...s.setting, out, limitAt } };
      return guessersOf(s.run, s.setting).every((x) => out[x]) ? nextTurn(on, now) : on;
    }
    const n = action.board + 1;
    return {
      ...s,
      tried,
      run: finishBoard(
        s.run,
        id,
        { won, points: pointsFor(won ? crows : CROWS), note: won ? plural(crows, 'crow') : 'Lost' },
        now,
        {
          unit: 'phrase',
          text: won
            ? `{${id}} got phrase ${n} with ${crows === 0 ? 'no crows' : plural(crows, 'crow')} (${clock(now - sinceOf(s.run, id))})`
            : `{${id}} lost phrase ${n} to the crows`,
          tag: won ? plural(crows, 'crow') : 'Lost',
          tone: won ? (crows <= 1 ? 'good' : undefined) : 'bad',
        },
      ),
    };
  },

  nextTimer: (s) =>
    s.setting
      ? s.run.over
        ? null
        : { id: `${s.setting.stage}${boardFor(s, s.setting.setter)}`, at: s.setting.limitAt }
      : runTimer(s.run),
  onTimer: (s, timer, rng, now) => {
    if (s.setting) {
      const due = `${s.setting.stage}${boardFor(s, s.setting.setter)}`;
      if (s.run.over || timer !== due || now < s.setting.limitAt) return s;
      if (s.setting.stage === 'guess') return nextTurn(s, now);
      const p = bankPhrase(s, rng);
      return withPhrase(s, p, KINDS[p.kind!], now);
    }
    const run = closeRun(s.run, timer, now);
    return run === s.run ? s : { ...s, run };
  },
  waitingOn: (s) =>
    !s.setting
      ? runWaiting(s.run)
      : s.run.over
        ? []
        : s.setting.stage === 'write'
          ? [s.setting.setter]
          : guessersOf(s.run, s.setting).filter((id) => !s.setting!.out[id]),
  announce(prev, next) {
    if (next.setting)
      return prev?.setting ? [] : [`Take turns putting in a phrase. ${CROWS} crows and it's lost.`];
    return announceRun(
      prev?.run ?? null,
      next.run,
      `${plural(next.run.count, 'phrase')} to find before ${CROWS} crows land.`,
    );
  },
  getResult: (s) => (s.run.over ? result(s, false) : null),
  partialResult: (s) => result(s, !s.run.over),

  // Everyone races on their own board, so each computer player keeps its own clock.
  realTime: true,
  botDelayMs: 1200,
  bot({ view, playerId, now, level, rng }) {
    const p = view.phrase;
    if (view.run.over) return null;
    const turn = view.setting;
    if (turn?.stage === 'write')
      return turn.setter === playerId && now > turn.since + botWait(level, `${playerId}:${turn.n}`)
        ? { type: 'set', board: view.board }
        : null;
    if (!p || p.answer !== undefined) return null;
    const tried = [...p.hits, ...p.misses];
    let due = view.since;
    for (let i = 0; i <= tried.length; i++)
      due += botWait(level, `${playerId}:${view.run.startedAt}:${view.board}:${i}`);
    if (now < due) return null;
    // A sharp bot thinks of phrases that fit what it can see; a dull one goes by common letters.
    const knows = rng.next() < { easy: 0.15, normal: 0.55, hard: 0.95 }[level];
    const count = new Map<string, number>();
    if (knows)
      for (const { text } of phrasesOf('any')) {
        const words = text.split(' ');
        const fits =
          words.length === p.words.length &&
          words.every(
            (w, i) =>
              w.length === p.words[i]!.length &&
              [...w].every((c, j) =>
                p.words[i]![j] === null ? !tried.includes(c) : p.words[i]![j] === c,
              ),
          );
        if (fits)
          for (const c of new Set(text.replaceAll(' ', '')))
            if (!tried.includes(c)) count.set(c, (count.get(c) ?? 0) + 1);
      }
    const best = [...count].sort(
      (a, b) => b[1] - a[1] || COMMON.indexOf(a[0]) - COMMON.indexOf(b[0]),
    );
    const left = [...COMMON].filter((c) => !tried.includes(c));
    const letter = best[0]?.[0] ?? left[Math.floor(rng.next() * Math.min(3, left.length))];
    return letter ? { type: 'letter', board: view.board, letter } : null;
  },
};
