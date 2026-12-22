import { createRng, type BotLevel } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import {
  HOLE_COUNT,
  HOLES,
  OPPOSITE_POINT,
  POINTS,
  hasWon,
  reachableMoves,
  seatsForCount,
} from './board';
import { actionSchema, stars } from './rules';

describe('stars geometry', () => {
  it('builds the exact 121-hole six-pointed star', () => {
    expect(HOLE_COUNT).toBe(121);
    for (let pt = 0; pt < 6; pt++) {
      expect(POINTS[pt]).toHaveLength(10);
      expect(OPPOSITE_POINT[OPPOSITE_POINT[pt]!]).toBe(pt);
    }
    expect(seatsForCount(5)).toBeNull();
    expect(stars.validateOptions?.({}, 5)).toMatch(/2, 3, 4 or 6/);
    expect(stars.validateOptions?.({}, 2)).toBeNull();
    expect(stars.validateOptions?.({}, 3)).toBeNull();
    expect(stars.validateOptions?.({}, 4)).toBeNull();
    expect(stars.validateOptions?.({}, 6)).toBeNull();
  });

  it('finds single steps and chained hops accurately', () => {
    const empty = Array<number>(HOLE_COUNT).fill(-1);
    const start = HOLES.find((h) => h.q === 0 && h.r === 0)!.index;
    const mid1 = HOLES.find((h) => h.q === 0 && h.r === -1)!.index;
    const mid2 = HOLES.find((h) => h.q === 0 && h.r === -3)!.index;
    const land2 = HOLES.find((h) => h.q === 0 && h.r === -4)!.index;
    empty[start] = 0;
    empty[mid1] = 1;
    empty[mid2] = 1;
    const reach = reachableMoves(empty, start);
    expect(reach.has(land2)).toBe(true);
    expect(reach.get(land2)).toHaveLength(3); // start -> (0,-2) -> (0,-4)
  });

  it('enforces the standard anti-blocking win rule', () => {
    const board = Array<number>(HOLE_COUNT).fill(-1);
    const target = POINTS[3]!;
    // All occupied by opponent (seat 1): NOT a win for seat 0.
    for (const idx of target) board[idx] = 1;
    expect(hasWon(board, 0, 3)).toBe(false);
    // Replace one stone with seat 0's: NOW a win for seat 0!
    board[target[0]!] = 0;
    expect(hasWon(board, 0, 3)).toBe(true);
  });
});

describe('stars rules and bots', () => {
  it('strictly validates actions and refuses illegal moves', () => {
    expect(actionSchema.safeParse({ type: 'move', from: 0, to: 1 }).success).toBe(true);
    expect(actionSchema.safeParse({ type: 'move', from: 0, to: 1, extra: true }).success).toBe(
      false,
    );
    const rng = createRng(5);
    const s = stars.setup({ playerIds: ['a', 'b'], options: {}, rng, now: 0 });
    expect(() => stars.applyAction(s, 'b', { type: 'move', from: 0, to: 1 }, rng, 1)).toThrow();
    expect(() => stars.applyAction(s, 'a', { type: 'move', from: 0, to: 1 }, rng, 1)).toThrow();
    expect(() =>
      stars.setup({ playerIds: ['a', 'b', 'c', 'd', 'e'], options: {}, rng, now: 0 }),
    ).toThrow();
  });

  it.each([2, 3, 4, 6])('finishes an all-bot %i-player game cleanly', (count) => {
    const rng = createRng(100 + count);
    const ids = Array.from({ length: count }, (_, i) => `p${i + 1}`);
    const levels: BotLevel[] = ['easy', 'normal', 'hard'];
    let s = stars.setup({ playerIds: ids, options: {}, rng, now: 0 });
    let steps = 0;
    while (!stars.getResult(s) && steps < 900) {
      const who = (stars.waitingOn?.(s) ?? [])[0]!;
      const level = levels[ids.indexOf(who) % 3]!;
      const move = stars.bot?.({
        playerId: who,
        playerIds: ids,
        view: stars.getPlayerView(s, who),
        tableView: stars.getTableView(s),
        rng,
        now: steps * 1000,
        level,
      });
      expect(move).not.toBeNull();
      s = stars.applyAction(s, who, move!, rng, steps * 1000);
      steps++;
    }
    const res = stars.getResult(s);
    expect(res).not.toBeNull();
    expect(res!.winners).toHaveLength(1);
    expect(res!.standings).toHaveLength(count);
    expect(res!.stats?.rows).toHaveLength(count);
    expect(res!.story?.charts?.length).toBeGreaterThan(0);
  });

  it('hard bots beat easy bots consistently in 2-player self-play', () => {
    let hardWins = 0;
    const games = 6;
    for (let g = 0; g < games; g++) {
      const rng = createRng(700 + g);
      const ids = g % 2 === 0 ? ['hard', 'easy'] : ['easy', 'hard'];
      let s = stars.setup({ playerIds: ids, options: {}, rng, now: 0 });
      let steps = 0;
      while (!stars.getResult(s) && steps < 400) {
        const who = (stars.waitingOn?.(s) ?? [])[0]!;
        const move = stars.bot?.({
          playerId: who,
          playerIds: ids,
          view: stars.getPlayerView(s, who),
          tableView: stars.getTableView(s),
          rng,
          now: steps * 1000,
          level: who === 'hard' ? 'hard' : 'easy',
        });
        s = stars.applyAction(s, who, move!, rng, steps * 1000);
        steps++;
      }
      if (stars.getResult(s)?.winners[0] === 'hard') hardWins++;
    }
    expect(hardWins).toBeGreaterThanOrEqual(4);
  });
});
