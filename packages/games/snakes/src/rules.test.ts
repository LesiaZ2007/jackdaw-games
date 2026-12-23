import { createRng } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { GOAL, JUMPS, LADDERS, SNAKES, boardCells, squareCoords } from './board';
import { actionSchema, snakes } from './rules';

describe('snakes board', () => {
  it('has 100 unique boustrophedon squares with at least one snake in the top row', () => {
    const cells = boardCells();
    expect(cells).toHaveLength(100);
    expect(new Set(cells).size).toBe(100);
    expect(squareCoords(1)).toEqual({ row: 9, col: 0 });
    expect(squareCoords(10)).toEqual({ row: 9, col: 9 });
    expect(squareCoords(11)).toEqual({ row: 8, col: 9 });
    expect(squareCoords(20)).toEqual({ row: 8, col: 0 });
    expect(squareCoords(100)).toEqual({ row: 0, col: 0 });
    expect(SNAKES.some((s) => s.from >= 91 && s.from <= 99)).toBe(true);
  });

  it('has unique endpoints and valid jump directions', () => {
    const used = JUMPS.flatMap((j) => [j.from, j.to]);
    expect(new Set(used).size).toBe(used.length);
    for (const l of LADDERS) expect(l.to).toBeGreaterThan(l.from);
    for (const s of SNAKES) expect(s.to).toBeLessThan(s.from);
    expect(used.every((sq) => sq >= 2 && sq <= 99)).toBe(true);
  });
});

describe('snakes rules', () => {
  it('strictly validates actions and refuses out-of-turn or finished rolls', () => {
    expect(actionSchema.safeParse({ type: 'roll' }).success).toBe(true);
    expect(actionSchema.safeParse({ type: 'roll', die: 6 }).success).toBe(false);

    const rng = createRng(10);
    const s = snakes.setup({
      playerIds: ['a', 'b'],
      options: snakes.defaultOptions(2),
      rng,
      now: 0,
    });
    expect(snakes.waitingOn?.(s)).toEqual(['a']);
    expect(() => snakes.applyAction(s, 'b', { type: 'roll' }, rng, 1)).toThrow();
    expect(snakes.partialResult?.(s)).toBeNull();
  });

  it('handles exact finish bounce-back when enabled', () => {
    const rng = { ...createRng(1), int: () => 4 };
    let s = snakes.setup({
      playerIds: ['a', 'b'],
      options: { exactFinish: true, sixAgain: false },
      rng,
      now: 0,
    });
    s = { ...s, positions: { a: 97, b: 10 } };
    const next = snakes.applyAction(s, 'a', { type: 'roll' }, rng, 1);
    expect(next.lastMove?.bounce).toBe(true);
    expect(next.lastMove?.landed).toBe(98);
    expect(next.positions.a).toBe(98);
  });

  it('handles forgiving finish when exactFinish is off', () => {
    const rng = { ...createRng(1), int: () => 4 };
    let s = snakes.setup({
      playerIds: ['a', 'b'],
      options: { exactFinish: false, sixAgain: true },
      rng,
      now: 0,
    });
    s = { ...s, positions: { a: 97, b: 10 } };
    const next = snakes.applyAction(s, 'a', { type: 'roll' }, rng, 1);
    expect(next.positions.a).toBe(GOAL);
    expect(snakes.getResult(next)?.winners).toEqual(['a']);
  });

  it('completes full all-bot games with story, stats, standings and reveal', () => {
    for (const seed of [1, 2, 3, 4]) {
      const rng = createRng(seed);
      const ids = ['p1', 'p2', 'p3', 'p4'];
      let s = snakes.setup({
        playerIds: ids,
        options: snakes.defaultOptions(ids.length),
        rng,
        now: 0,
      });
      let steps = 0;
      while (!snakes.getResult(s) && steps < 2000) {
        const who = (snakes.waitingOn?.(s) ?? [])[0]!;
        const move = snakes.bot?.({
          playerId: who,
          playerIds: ids,
          view: snakes.getPlayerView(s, who),
          tableView: snakes.getTableView(s),
          rng,
          now: steps * 1000,
          level: 'normal',
        });
        expect(move).not.toBeNull();
        s = snakes.applyAction(s, who, move!, rng, steps * 1000);
        steps++;
      }
      const res = snakes.getResult(s);
      expect(res).not.toBeNull();
      expect(res!.winners).toHaveLength(1);
      expect(res!.standings).toHaveLength(4);
      expect(res!.stats?.rows).toHaveLength(4);
      expect(res!.story?.charts?.length).toBeGreaterThan(0);
      expect(() => snakes.applyAction(s, 'p1', { type: 'roll' }, rng, 999999)).toThrow();
    }
  });

  it('a double tap never spends the extra roll of a six', () => {
    let s = snakes.setup({
      playerIds: ['a', 'b'],
      options: { ...snakes.defaultOptions(2), sixAgain: true },
      rng: createRng(1),
      now: 0,
    });
    const six = { int: () => 5 } as unknown as ReturnType<typeof createRng>;
    s = snakes.applyAction(s, 'a', { type: 'roll', seq: 0 }, six, 1);
    expect(snakes.getTableView(s).turn).toBe('a');
    expect(() => snakes.applyAction(s, 'a', { type: 'roll', seq: 0 }, six, 2)).toThrow('already');
  });
});
