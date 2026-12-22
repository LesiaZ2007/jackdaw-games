import { it, expect } from 'vitest';
import { fen, start, perft } from './position';
it('counts all four plies from the initial position', () =>
  expect(perft(fen(start), 4)).toBe(197281));
it('counts three plies of Kiwipete', () =>
  expect(perft(fen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0'), 3)).toBe(
    97862,
  ));
