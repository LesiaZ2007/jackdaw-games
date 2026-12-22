import { it, expect } from 'vitest';
import { fen, legal, start, perft, shuffled, make } from './position';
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

it('generates all 960 ranks and castles on both wings in either color', () => {
  const seen = new Set<string>();
  for (let i = 0; i < 960; i++) {
    const p = shuffled(i),
      rank = p.cells.slice(56);
    seen.add(rank.join(''));
    expect(p.cells.slice(0, 8)).toEqual(rank.map((x) => -x));
    expect(rank.slice().sort()).toEqual([2, 2, 3, 3, 4, 4, 5, 6]);
    expect((rank.indexOf(3) + rank.lastIndexOf(3)) % 2).toBe(1);
    const [right, left] = p.rookFiles!,
      k = rank.indexOf(6);
    expect(left < k && k < right).toBe(true);
    for (const turn of [1, -1])
      for (const f of [right, left]) {
        const base = turn === 1 ? 56 : 0,
          cells = Array<number>(64).fill(0);
        cells[base + k] = 6 * turn;
        cells[base + f] = 4 * turn;
        cells[56 - base + (f === 0 ? 7 : 0)] = -6 * turn;
        const q = { ...p, cells, turn };
        const m = legal(q).find((m) => m.castle)!;
        expect(m.to).toBe(base + f);
        const after = make(q, m);
        expect(after.cells[base + (f === right ? 6 : 2)]).toBe(turn * 6);
        expect(after.cells[base + (f === right ? 5 : 3)]).toBe(turn * 4);
        expect(after.cells.filter(Boolean)).toHaveLength(3);
      }
  }
  expect(seen.size).toBe(960);
});
it('rejects blocked, attacked and rook-shielded castles', () => {
  for (const rows of [
    '4k3/8/8/8/8/8/8/1R2K1NR',
    'k4r2/8/8/8/8/8/8/1N2K2R',
    '4k3/8/8/8/8/8/8/rR2K3',
    'k5r1/8/8/8/8/8/8/4K2R',
  ]) {
    const p = { ...fen(rows + ' w KQ - 0'), rookFiles: [7, 1] as [number, number] };
    expect(legal(p).some((m) => m.castle && (rows.endsWith('K3') || m.to === 63))).toBe(false);
  }
});
