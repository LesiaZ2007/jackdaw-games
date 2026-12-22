import { it, expect } from 'vitest';
import { createRng } from '@jackdaw/engine';
import { exercise } from '@jackdaw/boards/testing';
import { chess } from './rules';
import { choose, looseQueen } from './bot';
import { fen, legal, make, insufficient } from './position';
const { start, act } = exercise(chess, (p, rng) => ({ type: 'move', ...rng.pick(legal(p)) }));
const play = (s: ReturnType<typeof start>, from: number, to: number) =>
  act(s, { type: 'move', from, to });
it('charges time and adds increments, even with a draw pending', () => {
  const s = act(start({ clock: '15+10' }), { type: 'move', from: 52, to: 36 }, 'Wren', 4200);
  expect(s.time).toEqual([905800, 900000]);
  const offer = act(s, { type: 'draw' });
  const timer = chess.nextTimer!(offer)!;
  expect(timer.at).toBe(904200);
  expect(chess.onTimer!(offer, timer.id, createRng(2), timer.at).rounds[0]?.winner).toBe(1);
});
it('detects mate and reports figurine notation', () => {
  const s = play(play(play(play(start(), 53, 45), 12, 28), 54, 38), 3, 39);
  expect(s.rounds[0]).toEqual({ winner: -1, reason: 'Checkmate' });
  expect(s.events.at(-1)?.text).toBe('♛h4#');
});
it('counts repetitions and the reversible halfmove limit', () => {
  let s = start();
  for (let i = 0; i < 2; i++) s = play(play(play(play(s, 62, 45), 6, 21), 45, 62), 21, 6);
  expect(s.rounds[0]?.reason).toBe('Threefold repetition');
  s = start();
  s.p.quiet = 99;
  expect(play(s, 62, 45).rounds[0]?.winner).toBe(0);
});
it('distinguishes stalemate, insufficient material and promotion choices', () => {
  const s = start();
  Object.assign(s.p, fen('k7/8/1QK5/8/8/8/8/8 w - - 0'));
  expect(play(s, 17, 10).rounds[0]?.reason).toBe('Stalemate');
  expect(insufficient(fen('k7/8/2K5/8/8/8/4B3/8 w - - 0'))).toBe(true);
  Object.assign(s.p, fen('k7/4P3/2K5/8/8/8/8/8 w - - 0'));
  expect(legal(s.p).filter((m) => m.promotion)).toHaveLength(4);
  expect(act(s, { type: 'move', from: 12, to: 4, promotion: 2 }).p.cells[4]).toBe(2);
});
it('hard protects a threatened queen', () => {
  const p = fen('4k3/8/8/2p5/3Q4/8/8/4K3 w - - 0');
  const a = choose(p, 'hard', createRng(2));
  if (a.type !== 'move') throw Error();
  expect(looseQueen(make(p, { from: a.from!, to: a.to }))).toBe(false);
});

it('moves both pieces when castling and removes an en passant victim', () => {
  let s = start();
  Object.assign(s.p, fen('4k3/8/8/8/8/8/8/R3K2R w KQ - 0'));
  expect(play(s, 60, 58).p.cells.slice(56)).toEqual([0, 0, 6, 4, 0, 0, 0, 4]);
  s = start();
  for (const [from, to] of [
    [52, 36],
    [8, 16],
    [36, 28],
    [11, 27],
    [28, 19],
  ] as const)
    s = play(s, from, to);
  expect(s.p.cells[27]).toBe(0);
  expect(s.p.taken).toBe('♟');
});
it('undo never gives time back', () => {
  let s = act(start({ clock: '15+10' }), { type: 'move', from: 52, to: 36 }, 'Wren', 60000);
  s = act(s, { type: 'undo' }, 'Wren', 61000);
  s = act(s, { type: 'accept' }, 'Rook', 90000);
  // White loses the increment, Black the thirty seconds spent deciding.
  expect(s.time).toEqual([850000, 870000]);
  expect(s.p.turn).toBe(1);
});
