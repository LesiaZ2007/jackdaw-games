import { createRng } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { makeBoard } from '../../board';
import { layout } from '../../geometry';
import { makeSeaBoard } from '../../sea';
import { inside } from './project';
import { sceneOf } from './scene';

const boards = [
  ['classic', makeBoard('classic', 'Balanced', createRng(3))],
  ['big', makeBoard('big', 'Balanced', createRng(3))],
  ['sea', makeSeaBoard('classic', createRng(3))],
  ['big sea', makeSeaBoard('big', createRng(3))],
] as const;

describe.each(
  boards.flatMap(([name, board]) =>
    [true, false].map((wide) => [name, wide ? 'laptop' : 'phone', board, wide] as const),
  ),
)('the scene (%s, %s)', (_, __, board, wide) => {
  const L = layout(board.map ?? board.size);
  const s = sceneOf(L, board, wide);
  const [x, y, w, h] = s.box;
  const fits = (p: { x: number; y: number }, r = 0) =>
    p.x - r >= x && p.x + r <= x + w && p.y - r >= y && p.y + r <= y + h;

  it('fits every tile, piece and harbor inside its box', () => {
    L.tiles.forEach((_, i) => expect(s.hex(i, 1).every((p) => fits(p))).toBe(true));
    L.cornerIds.forEach((c) => expect(fits(s.corner(c))).toBe(true));
    L.edgeIds.forEach((e) => expect(fits(s.mid(e))).toBe(true));
    s.harbours.forEach((q) => expect(fits(q.at, s.v.disc * q.at.k)).toBe(true));
  });

  it('keeps each number on its own land, clear of the roads round it', () => {
    board.tiles.forEach((t, i) => {
      if (!t.number) return;
      expect(inside(s.tile(i, 0, 0.07), s.hex(i, 0.7))).toBe(true);
    });
  });

  it('has a plaque for every harbor, none on top of another', () => {
    expect(s.harbours).toHaveLength(board.harbours.length);
    s.harbours.forEach((a, i) =>
      s.harbours.slice(i + 1).forEach((b) => {
        const gap = Math.hypot(a.at.x - b.at.x, a.at.y - b.at.y);
        expect(gap).toBeGreaterThan(s.v.disc * (a.at.k + b.at.k));
      }),
    );
  });

  it('berths no ship behind the plaque of the harbor next door', () => {
    L.edgeIds.forEach((e) => {
      const p = s.berth(e);
      s.harbours.forEach((q) => {
        if (q.edge === e || Math.abs(p.y - q.at.y) >= 0.5 * q.at.k) return;
        expect(Math.abs(p.x - q.at.x)).toBeGreaterThan(s.v.disc * q.at.k);
      });
    });
  });
});
