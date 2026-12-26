import { describe, expect, it } from 'vitest';
import { HOLES, POINTS, reachableMoves } from '../board';
import { turned } from './turn';

const board = HOLES.map((h) => (h.point === 1 ? 0 : h.point === 4 ? 1 : -1));

describe('turning the star', () => {
  it('puts any point nearest, with its goal straight across', () => {
    for (let p = 0; p < 6; p++) {
      const t = turned({ board, homePoints: [p], targetPoints: [(p + 3) % 6], lastMove: null }, p);
      expect(t.homePoints).toEqual([0]);
      expect(t.targetPoints).toEqual([3]);
    }
  });
  it('keeps every stone and every move, and finds the way back', () => {
    const t = turned({ board, homePoints: [1, 4], targetPoints: [4, 1], lastMove: null }, 1);
    expect(POINTS[0]!.every((i) => t.board[i] === 0)).toBe(true);
    t.board.forEach((v, i) => expect(board[t.real(i)]).toBe(v));
    for (const i of POINTS[0]!)
      expect([...reachableMoves(t.board, i).keys()].map(t.real).sort()).toEqual(
        [...reachableMoves(board, t.real(i)).keys()].sort(),
      );
  });
});
