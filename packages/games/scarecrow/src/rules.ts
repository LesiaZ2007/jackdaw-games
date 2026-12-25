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
  checkSwapGuess,
  checkWriter,
  closeSwap,
  handOver,
  openSwap,
  through,
  writerFor,
  writesFor,
  type LastSwap,
  type Swap,
} from './swap';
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
 * from the bank, the players take turns putting them in (turns.ts), or everyone writes one for
 * somebody else (swap.ts).
 */
export const CROWS = 7;
export const MAX_PHRASES = 10;

export const optionsSchema = z.object({
  /** Missing in lobbies saved before players could choose. */
  from: z.enum(['list', 'players', 'eachOther']).default('list').describe('Phrases from'),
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
  /** Set while everyone writes for each other. */
  swap?: Swap;
  /** Secret from everyone but its writer: the phrases each player was given, round by round. */
  given?: Record<string, Phrase[]>;
  lastSwap?: LastSwap;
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
  /** Writing for each other: the round, who is ready, and how the last one went. */
  swap?: Swap & { n: number };
  lastSwap?: LastSwap;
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
  /** Writing for each other: who I write for, who writes for me, and what I wrote. */
  pair?: { to: string; from: string; wrote?: string };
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

/** Player `id`'s phrase on board `n`: everyone's the same, unless they write for each other. */
const phraseFor = (s: ScarecrowState, id: string, n: number): Phrase | undefined =>
  s.given ? s.given[id]?.[n] : s.phrases[n];

function tableView(s: ScarecrowState): ScarecrowTableView {
  return {
    run: s.run,
    ...(s.setting ? { setting: { ...s.setting, n: boardFor(s, s.setting.setter) } } : {}),
    ...(s.last ? { last: s.last } : {}),
    ...(s.swap ? { swap: { ...s.swap, n: boardFor(s, s.run.players[0]!) } } : {}),
    ...(s.lastSwap ? { lastSwap: s.lastSwap } : {}),
    progress: Object.fromEntries(
      s.run.players.map((id) => {
        // Once done, the last phrase stays up.
        const n = Math.min(boardOf(s.run, id), s.run.count - 1);
        const p = phraseFor(s, id, n);
        // While they're being written, not even a phrase's length shows.
        if (!p || (s.swap?.stage === 'write' && !s.run.over)) return [id, { filled: [], crows: 0 }];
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
  const crowsOf = (id: string, text: string, n: number) =>
    s.run.done[id]![n]?.won ? missesIn(text, s.tried[id]![n] ?? []).length : null;
  const phrases: ScarecrowReveal['phrases'] = s.given
    ? Array.from({ length: seen }, (_, n) =>
        s.run.players.map((id) => {
          const p = s.given![id]![n]!;
          return {
            text: p.text,
            kind: p.kind ? (KINDS[p.kind] as string) : '',
            setter: writerFor(s.run.players, id, n),
            crows: { [id]: crowsOf(id, p.text, n) },
          };
        }),
      ).flat()
    : s.phrases.slice(0, Math.max(seen, early ? 0 : s.run.count)).map((p, n) => ({
        text: p.text,
        kind: p.kind ? (KINDS[p.kind] as string) : '',
        ...(s.setting ? { setter: s.run.players[n % s.run.players.length]! } : {}),
        crows: Object.fromEntries(s.run.players.map((id) => [id, crowsOf(id, p.text, n)])),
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
      missesIn(phraseFor(s, id, n)!.text, tried ?? []).forEach((c) =>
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
                  (n, tried, i) =>
                    n + missesIn(phraseFor(s, playerId, i)!.text, tried ?? []).length,
                  0,
                ),
              })),
            },
          ],
        }
      : {}),
  });
  return s.setting || s.swap ? turnsResult(s.run, base, s.swap?.earned) : base;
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

const bankPhrase = (s: ScarecrowState, rng: Rng): Phrase => {
  const used = [...s.phrases, ...Object.values(s.given ?? {}).flat()];
  return rng.pick(phrasesOf('any').filter((p) => !used.some((q) => q.text === p.text)));
};

/** Gives `id`'s phrase to the player they write for this round. */
function give(s: ScarecrowState, id: string, p: Phrase, clue: string, now: number): ScarecrowState {
  const n = boardFor(s, id);
  const to = writesFor(s.run.players, id, n);
  return {
    ...s,
    given: { ...s.given, [to]: [...s.given![to]!, p] },
    swap: handOver(s.run, s.swap!, id, n, clue, now),
  };
}

/** Ends the round for everyone, and has them write again unless that was the last. */
function nextRound(s: ScarecrowState, now: number): ScarecrowState {
  const n = boardFor(s, s.run.players[0]!);
  const text = (id: string) => s.given![id]![n]!.text;
  const { run, last, earned } = closeSwap(s.run, s.swap!, text, n, now, pointsFor);
  return {
    ...s,
    run,
    lastSwap: last,
    swap: run.over ? { ...s.swap!, earned } : openSwap(now, earned),
  };
}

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
    o.from !== 'list' && n < 2 ? 'Writing your own phrases needs at least two players.' : null,

  setup({ playerIds, options, rng, now }) {
    const tried = Object.fromEntries(playerIds.map((id) => [id, []]));
    if (options.from === 'players') {
      const run = startRun(rng.shuffle(playerIds), playerIds.length * options.turns, now);
      return { run, phrases: [], tried, setting: openTurn(run, 0, now) };
    }
    if (options.from === 'eachOther')
      return {
        run: startRun(rng.shuffle(playerIds), options.turns, now),
        phrases: [],
        tried,
        swap: openSwap(now),
        given: Object.fromEntries(playerIds.map((id) => [id, []])),
      };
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
    if (s.swap) {
      const p = s.swap.stage === 'guess' && !s.run.over ? phraseFor(s, me, board) : undefined;
      const inRun = s.run.players.includes(me) && !s.run.over;
      const to = inRun ? writesFor(s.run.players, me, board) : '';
      const wrote = s.swap.ready.includes(me) ? s.given![to]?.[board]?.text : undefined;
      return {
        ...tableView(s),
        me,
        board,
        since: s.swap.since,
        phrase: p ? phraseView(p, mine[board] ?? [], s.swap.out[me] !== undefined) : null,
        finished: [],
        ...(inRun
          ? { pair: { to, from: writerFor(s.run.players, me, board), ...(wrote ? { wrote } : {}) } }
          : {}),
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
      const stale = action.board !== boardFor(s, id);
      if (s.swap) checkWriter(s.run, s.swap, id, stale);
      else if (s.setting) checkSetter(s.run, s.setting, id, stale);
      else throw new GameError('NO_TURNS', 'The phrases come from the list this time.');
      const put = (p: Phrase, clue: string) =>
        s.swap ? give(s, id, p, clue, now) : withPhrase(s, p, clue, now);
      if (action.text === undefined) {
        const p = bankPhrase(s, rng);
        return put(p, KINDS[p.kind!]);
      }
      const text = tidy(action.text);
      const problem = phraseProblem(text);
      if (problem) throw new GameError('BAD_PHRASE', problem);
      return put({ text }, action.clue?.trim().replace(/\s+/g, ' ') ?? '');
    }
    if (s.swap) checkSwapGuess(s.run, s.swap, id, action.board !== boardFor(s, id));
    else if (s.setting) checkGuesser(s.run, s.setting, id, action.board !== boardFor(s, id));
    else checkTurn(s.run, id, action.board);
    const mine = s.tried[id]!;
    const before = mine[action.board] ?? [];
    if (before.includes(action.letter))
      throw new GameError('REPEAT', `You already tried ${action.letter.toUpperCase()}.`);
    const { text } = phraseFor(s, id, action.board)!;
    const next = [...before, action.letter];
    const tried = { ...s.tried, [id]: [...mine.slice(0, action.board), next] };
    const crows = missesIn(text, next).length;
    const won = solved(text, next);
    if (!won && crows < CROWS) return { ...s, tried };
    if (s.swap) {
      const swap = through(s.swap, id, won, crows, now);
      const on = { ...s, tried, swap };
      return s.run.players.every((x) => swap.out[x]) ? nextRound(on, now) : on;
    }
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
    s.swap
      ? s.run.over
        ? null
        : { id: `${s.swap.stage}${boardFor(s, s.run.players[0]!)}`, at: s.swap.limitAt }
      : s.setting
        ? s.run.over
          ? null
          : { id: `${s.setting.stage}${boardFor(s, s.setting.setter)}`, at: s.setting.limitAt }
        : runTimer(s.run),
  onTimer: (s, timer, rng, now) => {
    if (s.swap) {
      const due = `${s.swap.stage}${boardFor(s, s.run.players[0]!)}`;
      if (s.run.over || timer !== due || now < s.swap.limitAt) return s;
      if (s.swap.stage === 'guess') return nextRound(s, now);
      // Anyone still writing gets one from the list.
      return s.run.players
        .filter((id) => !s.swap!.ready.includes(id))
        .reduce((on, id) => {
          const p = bankPhrase(on, rng);
          return give(on, id, p, KINDS[p.kind!], now);
        }, s);
    }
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
    s.swap
      ? s.run.over
        ? []
        : s.run.players.filter((id) =>
            s.swap!.stage === 'write' ? !s.swap!.ready.includes(id) : !s.swap!.out[id],
          )
      : !s.setting
        ? runWaiting(s.run)
        : s.run.over
          ? []
          : s.setting.stage === 'write'
            ? [s.setting.setter]
            : guessersOf(s.run, s.setting).filter((id) => !s.setting!.out[id]),
  announce(prev, next) {
    if (next.swap)
      return prev?.swap
        ? []
        : [`Write a phrase for somebody else, then guess yours. ${CROWS} crows and it's lost.`];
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
    if (view.swap?.stage === 'write')
      return !view.swap.ready.includes(playerId) &&
        now > view.swap.since + botWait(level, `${playerId}:${view.swap.n}`)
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
