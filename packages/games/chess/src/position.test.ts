import { it, expect } from 'vitest';
import { fen, legal, start, perft } from './position';
it('counts all four plies from the initial position', () =>
  expect(perft(fen(start), 4)).toBe(197281));
it('counts three plies of Kiwipete', () =>
  expect(perft(fen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0'), 3)).toBe(
    97862,
  ));
it('never lets a pawn on a7 or h2 take off the edge of the board', () => {
  for (const [board, from] of [
    ['4k2r/P7/8/8/8/8/8/4K3 w - - 0', 8],
    ['4k3/8/8/8/8/8/7p/R3K3 b - - 0', 55],
  ] as const) {
    const moves = legal(fen(board)).filter((m) => m.from === from);
    expect(moves).toHaveLength(4);
    expect(moves.every((m) => m.to >= 0 && m.to < 64)).toBe(true);
  }
});
