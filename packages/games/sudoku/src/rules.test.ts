import { createRng } from '@jackdaw/engine';
import { finished } from '@jackdaw/race';
import { describe, expect, it } from 'vitest';
import { BANK } from './bank';
import { clashes, countEmpty, EMPTY, put, solve, units, type Size } from './grid';
import { actionSchema, dress, sudoku, type SudokuOptions, type SudokuState } from './rules';

const start = (ids: string[], options: Partial<SudokuOptions> = {}, seed = 1) =>
  sudoku.setup({
    playerIds: ids,
    options: { ...sudoku.defaultOptions(ids.length), ...options },
    rng: createRng(seed),
    now: 0,
  });
const send = (s: SudokuState, id: string, grid: string, now: number, board = 0) =>
  sudoku.applyAction(s, id, { type: 'grid', board, grid }, createRng(2), now);
const firstEmpty = (s: SudokuState) => s.puzzles[0]!.clues.indexOf(EMPTY);

/** Full grids these clues allow, up to two. */
function answers(clues: string): number {
  const one = solve(clues)!;
  // A second answer must differ from the first in some open square.
  for (let i = 0; i < clues.length; i++) {
    if (clues[i] !== EMPTY) continue;
    for (let d = 1; d <= (clues.length === 36 ? 6 : 9); d++) {
      if (String(d) === one[i]) continue;
      const other = put(clues, i, String(d));
      if (!clashes(other).size && solve(other)) return 2;
    }
  }
  return 1;
}

describe('the bank', () => {
  it.each([6, 9] as Size[])('%i: every puzzle has exactly the answer it carries', (size) => {
    for (const list of Object.values(BANK[size]))
      for (const [i, source] of list.entries()) {
        const { clues, answer } = dress(source, createRng(i));
        expect(clues).toHaveLength(size * size);
        expect(clashes(answer).size).toBe(0);
        expect(countEmpty(answer)).toBe(0);
        expect(solve(clues)).toBe(answer);
        if (i < 4) expect(answers(clues)).toBe(1);
      }
  });
  it('gives a different look each game', () => {
    const looks = new Set([1, 2, 3, 4, 5].map((n) => dress(BANK[9].easy[0]!, createRng(n)).clues));
    expect(looks.size).toBe(5);
  });
  it('knows its rows, columns and boxes', () => {
    expect(units(6)[12]).toEqual([0, 1, 2, 6, 7, 8]);
    expect(units(9)[26]).toEqual([60, 61, 62, 69, 70, 71, 78, 79, 80]);
  });
});

describe('a race', () => {
  it('finishes on a right grid, gives the rest three minutes, then ends', () => {
    let s = start(['a', 'b']);
    s = send(s, 'a', s.puzzles[0]!.answer, 90_000);
    expect(finished(s.run, 'a')).toBe(true);
    expect(sudoku.nextTimer!(s)).toEqual({ id: 'close', at: 270_000 });
    s = sudoku.onTimer!(s, 'close', createRng(1), 270_000);
    const r = sudoku.getResult(s)!;
    expect(r.winners).toEqual(['a']);
    expect(r.standings).toEqual([
      { playerId: 'a', outcome: 'win' },
      { playerId: 'b', outcome: 'loss' },
    ]);
  });
  it('keeps going on a full grid with a mistake in it', () => {
    let s = start(['a']);
    const { answer } = s.puzzles[0]!;
    const i = firstEmpty(s);
    const wrong = put(answer, i, answer[i] === '1' ? '2' : '1');
    expect(clashes(wrong).has(i)).toBe(true);
    s = send(s, 'a', wrong, 1000);
    expect(s.run.over).toBe(false);
    s = send(s, 'a', answer, 2000);
    expect(s.run.over).toBe(true);
  });
  it('moves on to a clean grid, and refuses the last one sent again', () => {
    let s = start(['a', 'b'], { boards: 2 });
    s = send(s, 'a', s.puzzles[0]!.answer, 5000);
    expect(s.grids['a']).toBe(s.puzzles[1]!.clues);
    expect(() => send(s, 'a', s.puzzles[0]!.answer, 6000)).toThrow();
  });
  it('never lets a clue change, or a grid of the wrong size in', () => {
    const s = start(['a']);
    const { clues } = s.puzzles[0]!;
    const i = [...clues].findIndex((d) => d !== EMPTY);
    expect(() => send(s, 'a', put(clues, i, EMPTY), 1)).toThrow();
    expect(() => send(s, 'a', EMPTY.repeat(36), 1)).toThrow();
    expect(actionSchema.safeParse({ type: 'grid', board: 0, grid: 'x'.repeat(81) }).success).toBe(
      false,
    );
  });
  it('hints put a mistake right first, only for someone alone', () => {
    let s = start(['a']);
    const { clues, answer } = s.puzzles[0]!;
    const i = firstEmpty(s);
    const wrong = put(clues, i, answer[i] === '1' ? '2' : '1');
    const hint = { type: 'hint', board: 0, grid: wrong } as const;
    s = sudoku.applyAction(s, 'a', hint, createRng(1), 1);
    expect(s.grids['a']![i]).toBe(answer[i]);
    expect(sudoku.getPlayerView(s, 'a').hinted).toEqual([i]);
    expect(() => sudoku.applyAction(start(['a', 'b']), 'a', hint, createRng(1), 1)).toThrow();
  });
});

it("never sends an answer, or another player's digits", () => {
  let s = start(['a', 'b'], { boards: 2 });
  const { clues, answer } = s.puzzles[0]!;
  const i = firstEmpty(s);
  s = send(s, 'a', put(clues, i, answer[i]!), 1000);
  const seen = JSON.stringify([sudoku.getPlayerView(s, 'b'), sudoku.getTableView(s)]);
  expect(seen).not.toContain(answer);
  expect(seen).not.toContain(put(clues, i, answer[i]!));
  expect(seen).not.toContain(s.puzzles[1]!.clues);
  expect(sudoku.getTableView(s).progress['a']!.squares).toMatch(/^[cx.]+$/);
});

it('bots cross on their own, the better ones sooner', () => {
  const time = (level: 'easy' | 'hard') => {
    let s = start(['x', 'y'], {}, 7);
    for (let now = 0; now < 1_500_000; now += 4000) {
      const timer = sudoku.nextTimer!(s);
      if (timer && now >= timer.at) s = sudoku.onTimer!(s, timer.id, createRng(1), now);
      if (s.run.over) return s.run.done['x']![0]?.at ?? now;
      for (const id of ['x', 'y']) {
        const action = sudoku.bot!({
          playerId: id,
          playerIds: ['x', 'y'],
          view: sudoku.getPlayerView(s, id),
          tableView: sudoku.getTableView(s),
          rng: createRng(now),
          now,
          level,
        });
        if (action) s = sudoku.applyAction(s, id, action, createRng(1), now);
        if (s.run.over) break;
      }
    }
    return Infinity;
  };
  const hard = time('hard');
  expect(hard).toBeLessThan(time('easy'));
  expect(hard).toBeGreaterThan(60_000);
});

it('a hint on a solved grid is refused, not a crash', () => {
  const s = start(['a'], {}, 7);
  const grid = s.puzzles[0]!.answer;
  expect(() =>
    sudoku.applyAction(s, 'a', { type: 'hint', board: 0, grid }, createRng(1), 1000),
  ).toThrow('Every square is right.');
});
