import { GameError } from '@jackdaw/engine';
import { plural, type Run, type RunEntry } from '@jackdaw/race';
import { GUESS_MS, HURRY_MS, WRITE_MS } from './turns';

/**
 * Words for each other: everyone writes a phrase for another player at the same time, then
 * everyone guesses the one they were given. A guesser scores as usual, and whoever wrote the phrase
 * scores a point for each crow it drew, but nothing when it's never found. Each round you write for
 * somebody new.
 */
export interface Swap {
  stage: 'write' | 'guess';
  since: number;
  limitAt: number;
  /** Who has handed theirs over. */
  ready: string[];
  /** Public: the clue on each player's phrase, by guesser. */
  clues: Record<string, string>;
  /** Guessers who are through with this round's phrase. */
  out: Record<string, { won: boolean; crows: number; at: number }>;
  /** Points each player's phrases have earned so far. */
  earned: Record<string, number>;
}
/** The round just played: each guesser's phrase, for everyone to see. */
export type LastSwap = Record<
  string,
  { text: string; from: string; crows: number | null; earned: number }
>;

/** Who this player writes for in round n (0-based): each round, the next one round the table. */
export function writesFor(players: string[], id: string, n: number): string {
  const far = 1 + (n % (players.length - 1));
  return players[(players.indexOf(id) + far) % players.length]!;
}
export const writerFor = (players: string[], id: string, n: number): string =>
  players.find((p) => writesFor(players, p, n) === id)!;

export const openSwap = (now: number, earned: Record<string, number> = {}): Swap => ({
  stage: 'write',
  since: now,
  limitAt: now + WRITE_MS,
  ready: [],
  clues: {},
  out: {},
  earned,
});

/** One player's phrase is in. The guessing starts once everyone's is. */
export function handOver(run: Run, s: Swap, id: string, n: number, clue: string, now: number) {
  const ready = [...s.ready, id];
  const next = { ...s, ready, clues: { ...s.clues, [writesFor(run.players, id, n)]: clue } };
  return ready.length < run.players.length
    ? next
    : { ...next, stage: 'guess' as const, since: now, limitAt: now + GUESS_MS };
}

export function checkWriter(run: Run, s: Swap, id: string, stale: boolean): void {
  if (run.over) throw new GameError('GAME_OVER', 'This game is over.');
  if (!run.players.includes(id)) throw new GameError('NOT_A_PLAYER', "You're not in this game.");
  if (stale || s.stage !== 'write' || s.ready.includes(id))
    throw new GameError('STALE', 'Yours is already in.');
}
export function checkSwapGuess(run: Run, s: Swap, id: string, stale: boolean): void {
  if (run.over) throw new GameError('GAME_OVER', 'This game is over.');
  if (!run.players.includes(id)) throw new GameError('NOT_A_PLAYER', "You're not in this game.");
  if (stale || s.stage !== 'guess' || s.out[id])
    throw new GameError('STALE', 'That phrase was already counted.');
}

export const through = (s: Swap, id: string, won: boolean, crows: number, now: number): Swap => ({
  ...s,
  out: { ...s.out, [id]: { won, crows, at: now } },
  limitAt: Math.min(s.limitAt, now + HURRY_MS),
});

/** Counts a finished round for everyone at once. */
export function closeSwap(
  run: Run,
  s: Swap,
  textFor: (id: string) => string,
  n: number,
  now: number,
  pointsFor: (crows: number) => number,
): { run: Run; last: LastSwap; earned: Record<string, number> } {
  const last: LastSwap = Object.fromEntries(
    run.players.map((id) => {
      const o = s.out[id];
      const crows = o?.won ? o.crows : null;
      return [
        id,
        { text: textFor(id), from: writerFor(run.players, id, n), crows, earned: crows ?? 0 },
      ];
    }),
  );
  const forWriting = (id: string) => last[writesFor(run.players, id, n)]!.earned;
  const entry = (id: string): RunEntry => {
    const { crows } = last[id]!;
    return {
      at: now,
      won: crows !== null,
      points: (crows === null ? 0 : pointsFor(crows)) + forWriting(id),
      note: crows === null ? 'Lost' : plural(crows, 'crow'),
    };
  };
  return {
    last,
    earned: Object.fromEntries(run.players.map((id) => [id, (s.earned[id] ?? 0) + forWriting(id)])),
    run: {
      ...run,
      done: Object.fromEntries(run.players.map((id) => [id, [...run.done[id]!, entry(id)]])),
      over: n + 1 >= run.count,
      recap: [
        ...run.recap,
        ...run.players.map((id) => {
          const { text, from, crows } = last[id]!;
          return {
            round: n + 1,
            actor: id,
            text:
              crows === null
                ? `{${id}} lost “${text}”, from {${from}}, to the crows`
                : `{${id}} found “${text}”, from {${from}}`,
            tag: crows === null ? 'Lost' : plural(crows, 'crow'),
            tone: crows === null ? ('bad' as const) : ('good' as const),
          };
        }),
      ],
    },
  };
}
