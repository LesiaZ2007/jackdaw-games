import { it, expect } from 'vitest';
import { createRng } from '@jackdaw/engine';
import { exercise } from '@jackdaw/boards/testing';
import { chess } from './rules';
import { choose, looseQueen } from './bot';
import { fen, legal, make, insufficient } from './position';
const { start, act } = exercise(chess, (p, rng) => ({ type: 'move', ...rng.pick(legal(p)) }));
const play = (s: ReturnType<typeof start>, from: number, to: number) =>
  act(s, { type: 'move', from, to });
it('starts after each side opens, credits increments and keeps running through offers', () => {
  const initial = start({ clock: 'Blitz 3+2' });
  expect(chess.nextTimer!(initial)).toBeNull();
  const first = act(initial, { type: 'move', from: 52, to: 36 }, 'Wren', 300000);
  expect(first.time).toEqual([182000, 180000]);
  expect(chess.nextTimer!(first)).toBeNull();
  expect(() => act(first, { type: 'undo' })).toThrow();
  const both = act(first, { type: 'move', from: 12, to: 28 }, 'Rook', 600000);
  expect(chess.nextTimer!(both)?.at).toBe(782000);
  const next = act(both, { type: 'move', from: 62, to: 45 }, 'Wren', 607000);
  expect(next.time).toEqual([177000, 182000]);
  expect(chess.getTableView(next).canUndo).toBe(false);
  const offer = act(next, { type: 'draw' }, 'Wren', 610000);
  const timer = chess.nextTimer!(offer)!;
  expect(timer.at).toBe(789000);
  expect(chess.onTimer!(offer, 'clock', createRng(2), timer.at - 1)).toBe(offer);
  const end = chess.onTimer!(offer, 'clock', createRng(2), timer.at);
  expect(end.rounds[0]?.winner).toBe(1);
  expect(end.time).toEqual([177000, 0]);
  expect(act(offer, { type: 'accept' }, 'Rook', timer.at)).toEqual(end);
  expect(chess.onTimer!(end, 'clock', createRng(2), timer.at + 1)).toBe(end);
});
it('offers the specified time controls', () => {
  expect(start().time).toEqual([]);
  for (const [clock, minutes, seconds] of [
    ['Bullet 1+0', 1, 0],
    ['Blitz 3+2', 3, 2],
    ['Blitz 5+0', 5, 0],
    ['Rapid 10+5', 10, 5],
    ['Classical 30+0', 30, 0],
  ] as const) {
    const s = start({ clock });
    expect(s.time).toEqual([minutes * 60000, minutes * 60000]);
    expect(s.inc).toBe(seconds * 1000);
  }
});
it('draws on a flag if the other side lacks mating material', () => {
  const s = play(play(start({ clock: 'Bullet 1+0' }), 52, 36), 12, 28);
  for (const [row, winner] of [
    ['4k3', 0],
    ['2b1k3', 0],
    ['1n2k3', 0],
    ['1n2k1n1', -1],
    ['r3k3', -1],
  ] as const) {
    const p = { ...s.p, ...fen(row + '/8/8/8/8/8/8/3QK3 w - - 0') };
    expect(chess.onTimer!({ ...s, p }, 'clock', createRng(2), 60000).rounds[0]?.winner).toBe(
      winner,
    );
  }
});
it('paces bullet bots within their budget', () => {
  let s = start({ clock: 'Bullet 1+0', variant: 'Chess960' });
  const rng = createRng(19);
  for (let i = 0; i < 800 && !s.pauseUntil; i++) {
    const playerId = chess.waitingOn!(s)[0]!,
      view = chess.getTableView(s);
    const pace = chess.botDelayMs!;
    const now = s.since + Math.ceil(1.8 * (typeof pace === 'function' ? pace(s) : pace)) + 30;
    const move = chess.bot!({
      view,
      tableView: view,
      playerId,
      playerIds: s.ids,
      level: 'easy',
      rng,
      now,
    })!;
    s = act(s, move, playerId, now);
  }
  expect(s.pauseUntil).toBeDefined();
  expect(s.rounds[0]?.reason).not.toBe('Time ran out');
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
it('castles onto the rook in Chess960 without capturing it', () => {
  const s = start({ clock: 'No clock', variant: 'Chess960' });
  Object.assign(s.p, fen('4k3/8/8/8/8/8/8/1R3KR1 w KQ - 0'), { rookFiles: [6, 1] });
  const q = play(s, 61, 62);
  expect(q.p.cells.slice(61)).toEqual([4, 6, 0]);
  expect(q.p.taken).toBe('');
  expect(q.events[0]?.text).toBe('O-O');
  expect(q.p.companion).toEqual({ from: 62, to: 61 });
  expect(q.p.rights).toBe(0);
  expect(play(s, 57, 49).p.rights).toBe(1);
});
