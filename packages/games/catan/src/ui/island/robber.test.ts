import { createRng } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { makeBoard } from '../../board';
import { layout } from '../../geometry';
import { robberAt, robberSide } from './pieces';
import { sceneOf } from './scene';

describe('where the robber stands', () => {
  const board = makeBoard('classic', 'Balanced', createRng(3));
  const L = layout('classic');
  const s = sceneOf(L, board, false);

  it('takes the empty side, and steps out in front when both are built on', () => {
    L.tiles.forEach((t, i) => {
      const right = t.corners[2]!;
      const left = t.corners[4]!;
      const side = (...built: string[]) => robberSide(s, i, (c) => built.includes(c));
      expect(side()).toBe(1);
      expect(side(left)).toBe(1);
      expect(side(right)).toBe(-1);
      expect(side(left, right)).toBe(0);
      for (const numbered of [true, false]) {
        const front = robberAt(s, i, 0, numbered).y;
        expect(front).toBeGreaterThan(s.corner(right).y);
        expect(front).toBeGreaterThan(s.corner(left).y);
      }
    });
  });
});
