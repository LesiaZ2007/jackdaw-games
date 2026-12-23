import { createRng, type Rng } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { PIECES, TOTAL_SQUARES, transformCells, uniqueOrientations } from './pieces';
import {
  blocks4,
  boardSizeFor,
  checkPlacement,
  getCornerAnchors,
  scoreOf,
  type Blocks4State,
} from './rules';

const seeded = (word: string): Rng =>
  createRng(
    [...word.padEnd(16, '.')].map((c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join(''),
  );

const setup = (playerIds: string[]): Blocks4State =>
  blocks4.setup({
    playerIds,
    options: {},
    rng: seeded('blocks4'),
    now: 0,
  } as Parameters<typeof blocks4.setup>[0]);

describe('Cornerstones pieces and geometry', () => {
  it('defines all 21 unique polyomino pieces summing to 89 squares', () => {
    expect(PIECES).toHaveLength(21);
    expect(new Set(PIECES.map((p) => p.id)).size).toBe(21);
    expect(TOTAL_SQUARES).toBe(89);
    // Size distribution: 1, 1, 2, 5, 12
    expect(PIECES.filter((p) => p.size === 1)).toHaveLength(1);
    expect(PIECES.filter((p) => p.size === 2)).toHaveLength(1);
    expect(PIECES.filter((p) => p.size === 3)).toHaveLength(2);
    expect(PIECES.filter((p) => p.size === 4)).toHaveLength(5);
    expect(PIECES.filter((p) => p.size === 5)).toHaveLength(12);
  });

  it('computes correct unique orientations', () => {
    expect(uniqueOrientations('I1')).toHaveLength(1);
    expect(uniqueOrientations('O4')).toHaveLength(1);
    expect(uniqueOrientations('X5')).toHaveLength(1);
    expect(uniqueOrientations('I2')).toHaveLength(2);
    expect(uniqueOrientations('F5')).toHaveLength(8);
    const rotated = transformCells(
      [
        [0, 0],
        [1, 0],
        [2, 0],
      ],
      1,
      false,
    );
    expect(rotated).toEqual([
      [0, 0],
      [0, 1],
      [0, 2],
    ]);
  });
});

describe('Cornerstones rules', () => {
  it('uses 14x14 for 2 players and 20x20 for 3-4 players', () => {
    expect(boardSizeFor(2)).toBe(14);
    expect(boardSizeFor(3)).toBe(20);
    expect(boardSizeFor(4)).toBe(20);

    const s2 = setup(['a', 'b']);
    expect(s2.size).toBe(14);
    expect(s2.starts).toEqual([
      [4, 4],
      [9, 9],
    ]);
    const s4 = setup(['a', 'b', 'c', 'd']);
    expect(s4.size).toBe(20);
    expect(s4.starts).toEqual([
      [0, 0],
      [19, 0],
      [19, 19],
      [0, 19],
    ]);
  });

  it('enforces start point, corner-only contact, and no edge contact', () => {
    let s = setup(['a', 'b']);
    const rng = seeded('rules');

    // First piece must cover (4,4)
    expect(checkPlacement(s, 0, 'I2', 0, false, 0, 0).legal).toBe(false);
    expect(checkPlacement(s, 0, 'I2', 0, false, 4, 4).legal).toBe(true);

    s = blocks4.applyAction(
      s,
      'a',
      { type: 'place', seq: s.seq, pieceId: 'I2', rotation: 0, flipped: false, x: 4, y: 4 },
      rng,
      1,
    );
    // Player b covers (9,9)
    s = blocks4.applyAction(
      s,
      'b',
      { type: 'place', seq: s.seq, pieceId: 'I1', rotation: 0, flipped: false, x: 9, y: 9 },
      rng,
      2,
    );

    // Player a cannot touch edge at (4,5) or floating at (1,1)
    expect(checkPlacement(s, 0, 'I1', 0, false, 4, 5).legal).toBe(false);
    expect(checkPlacement(s, 0, 'I1', 0, false, 1, 1).legal).toBe(false);
    // Player a CAN touch diagonally at (3,3) or (6,5)
    expect(checkPlacement(s, 0, 'I1', 0, false, 3, 3).legal).toBe(true);
    expect(checkPlacement(s, 0, 'I1', 0, false, 6, 5).legal).toBe(true);

    const anchors = getCornerAnchors(s.board, s.size, 0, s.starts[0]!, true);
    expect(anchors).toContainEqual([3, 3]);
    expect(anchors).toContainEqual([6, 5]);
    expect(anchors).not.toContainEqual([4, 5]);
  });

  it('scores remaining squares, +15 bonus, and +20 Unit finish bonus', () => {
    expect(scoreOf(['I2', 'V3'], null)).toBe(-5);
    expect(scoreOf([], 'I2')).toBe(15);
    expect(scoreOf([], 'I1')).toBe(20);
  });

  it.each([
    [2, 'easy'],
    [2, 'hard'],
    [3, 'normal'],
    [4, 'normal'],
  ] as const)('simulates %d-player %s bots to completion', (count, level) => {
    const ids = Array.from({ length: count }, (_, i) => `p${i + 1}`);
    let s = setup(ids);
    const rng = seeded(`sim-${count}-${level}`);
    let turns = 0;
    while (!s.over && turns < 120) {
      const view = blocks4.getPlayerView(s, s.turn);
      const act = blocks4.bot!({
        view,
        playerId: s.turn,
        level,
        rng,
        now: turns * 1000,
      } as Parameters<NonNullable<typeof blocks4.bot>>[0]);
      expect(act).not.toBeNull();
      s = blocks4.applyAction(s, s.turn, act!, rng, turns * 1000);
      turns++;
    }
    expect(s.over).toBe(true);
    expect(s.log.length).toBeGreaterThan(count * 5);
    const res = blocks4.getResult(s)!;
    expect(res.winners.length).toBeGreaterThanOrEqual(1);
    expect(res.standings).toHaveLength(count);
    expect(res.story).toBeDefined();
  });
});

describe('everybody level', () => {
  it('is a draw with no winners', () => {
    const s = setup(['a', 'b']);
    const log = [{ seq: 1, by: 'a', seat: 0, pieceId: 'I1', size: 1, cells: [] }];
    const res = blocks4.getResult({ ...s, over: true, log })!;
    expect(res.winners).toEqual([]);
    expect(res.standings!.every((x) => x.outcome === 'draw')).toBe(true);
  });
});
