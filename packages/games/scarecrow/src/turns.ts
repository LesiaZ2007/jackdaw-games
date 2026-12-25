import { GameError, type GameResult } from '@jackdaw/engine';
import { plural, pointsOf, type Run, type RunEntry } from '@jackdaw/race';

/**
 * Taking turns: one player puts in a phrase and everyone else guesses it at the same time. A
 * guesser scores as usual. The setter scores the crows an average guesser drew, but nothing when
 * nobody finds it, so a hard phrase pays and an impossible one doesn't.
 */
export const WRITE_MS = 90_000;
export const GUESS_MS = 180_000;
/** Once one player is through, the rest have this long. */
export const HURRY_MS = 60_000;
export const MAX_LETTERS = 24;
export const MAX_WORD = 13;

export interface Setting {
  setter: string;
  stage: 'write' | 'guess';
  since: number;
  limitAt: number;
  /** Public: the setter's clue, if they gave one. */
  clue: string;
  /** Guessers who are through with this phrase. */
  out: Record<string, { won: boolean; crows: number; at: number }>;
}
/** The phrase just played, for everyone to see. */
export interface LastPhrase {
  text: string;
  clue: string;
  setter: string;
  points: number;
  crows: Record<string, number | null>;
}

/** Tidies what someone typed: lowercase, single spaces. */
export const tidy = (text: string): string => text.toLowerCase().trim().replace(/\s+/g, ' ');

/** Why a phrase can't be used, or null when it can. */
export function phraseProblem(text: string): string | null {
  if (!/^[a-z ]*$/.test(text)) return 'Letters and spaces only.';
  if (text.replaceAll(' ', '').length < 3) return 'Use at least three letters.';
  if (text.length > MAX_LETTERS) return `Keep it to ${MAX_LETTERS} letters.`;
  if (text.split(' ').some((w) => w.length > MAX_WORD))
    return `Keep each word to ${MAX_WORD} letters.`;
  return null;
}

export const openTurn = (run: Run, n: number, now: number): Setting => ({
  setter: run.players[n % run.players.length]!,
  stage: 'write',
  since: now,
  limitAt: now + WRITE_MS,
  clue: '',
  out: {},
});

export const startGuessing = (s: Setting, clue: string, now: number): Setting => ({
  ...s,
  stage: 'guess',
  clue,
  since: now,
  limitAt: now + GUESS_MS,
});

export const guessersOf = (run: Run, s: Setting): string[] =>
  run.players.filter((id) => id !== s.setter);

export function checkSetter(run: Run, s: Setting, id: string, stale: boolean): void {
  if (run.over) throw new GameError('GAME_OVER', 'This game is over.');
  if (stale || s.stage !== 'write') throw new GameError('STALE', 'That phrase is already set.');
  if (id !== s.setter) throw new GameError('NOT_YOUR_TURN', "It isn't your turn to choose.");
}
export function checkGuesser(run: Run, s: Setting, id: string, stale: boolean): void {
  if (run.over) throw new GameError('GAME_OVER', 'This game is over.');
  if (!run.players.includes(id)) throw new GameError('NOT_A_PLAYER', "You're not in this game.");
  if (id === s.setter) throw new GameError('SETTER', 'This phrase is yours.');
  if (stale || s.stage !== 'guess' || s.out[id])
    throw new GameError('STALE', 'That phrase was already counted.');
}

/** Counts a finished phrase for everyone at once, so no one is ahead on time. */
export function closeTurn(
  run: Run,
  s: Setting,
  text: string,
  n: number,
  now: number,
  pointsFor: (crows: number) => number,
): { run: Run; last: LastPhrase } {
  const guessers = guessersOf(run, s);
  const found = guessers.filter((id) => s.out[id]?.won);
  const drawn = guessers.reduce((sum, id) => sum + (s.out[id]?.crows ?? 0), 0);
  const earned = found.length ? Math.round(drawn / guessers.length) : 0;
  const entry = (id: string): RunEntry => {
    if (id === s.setter) return { at: now, won: true, points: earned, note: 'Set it' };
    const o = s.out[id];
    return o?.won
      ? { at: now, won: true, points: pointsFor(o.crows), note: plural(o.crows, 'crow') }
      : { at: now, won: false, points: 0, note: 'Lost' };
  };
  const round = Math.floor(n / run.players.length) + 1;
  return {
    run: {
      ...run,
      done: Object.fromEntries(run.players.map((id) => [id, [...run.done[id]!, entry(id)]])),
      over: n + 1 >= run.count,
      recap: [
        ...run.recap,
        {
          round,
          actor: s.setter,
          text: found.length
            ? `{${s.setter}} set “${text}”; ${found.map((id) => `{${id}}`).join(', ')} found it`
            : `{${s.setter}} set “${text}” and nobody found it`,
          tag: found.length ? `${found.length} of ${guessers.length}` : 'Nobody',
          tone: found.length ? 'good' : 'bad',
        },
      ],
    },
    last: {
      text,
      clue: s.clue,
      setter: s.setter,
      points: earned,
      crows: Object.fromEntries(
        guessers.map((id) => [id, s.out[id]?.won ? s.out[id]!.crows : null]),
      ),
    },
  };
}

/** Everyone plays each turn together, so the shared result's times say nothing here. */
export function turnsResult(
  run: Run,
  base: GameResult | null,
  /** Writing for each other: what each player's phrases earned. */
  earned?: Record<string, number>,
): GameResult | null {
  if (!base) return null;
  const top = Math.max(...run.players.map((id) => pointsOf(run, id)));
  const { highlights: _quickest, ...rest } = base;
  const found = (id: string) => run.done[id]!.filter((e) => e.won && e.note !== 'Set it').length;
  return {
    ...rest,
    summary: base.winners.length
      ? `${plural(top, 'point')}${base.winners.length > 1 ? ', a tie' : ''}`
      : 'Nobody scored',
    roundName: earned ? 'Round' : 'Lap',
    ...(base.story
      ? { story: { ...base.story, headlines: base.story.headlines?.slice(0, 1) } }
      : {}),
    stats: {
      columns: ['Points', 'Found', 'For their phrases'],
      rows: (base.stats?.rows ?? []).map(({ playerId }) => ({
        playerId,
        values: [
          String(pointsOf(run, playerId)),
          String(found(playerId)),
          String(
            earned?.[playerId] ??
              run.done[playerId]!.filter((e) => e.note === 'Set it').reduce(
                (n, e) => n + e.points,
                0,
              ),
          ),
        ],
      })),
    },
  };
}
