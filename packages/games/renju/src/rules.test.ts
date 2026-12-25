import { exercise } from '@jackdaw/boards/testing';
import { createRng } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { CELLS, LETTERS, parsePoint, point, type Renju } from './board';
import { countFours, evalBlackMove, findWinLine, isForbidden } from './fouls';
import { renju } from './rules';

const { start, act } = exercise(renju, (p, rng) => {
  if (p.swapStage === 'choose1' || p.swapStage === 'choose2') {
    return { type: rng.next() < 0.5 ? 'agree' : 'pass' };
  }
  const legal = rng
    .shuffle(p.cells.map((_, i) => i))
    .find((i) => p.cells[i] === 0 && !p.forbidden.includes(i));
  return legal === undefined ? { type: 'pass' } : { type: 'move', to: legal };
});

function boardWith(black: string[], white: string[] = []): number[] {
  const cells = Array<number>(CELLS).fill(0);
  for (const label of black) cells[parsePoint(label)] = 1;
  for (const label of white) cells[parsePoint(label)] = -1;
  return cells;
}

describe('coordinates', () => {
  it('includes I in A-O and maps H8 to tengen (112)', () => {
    expect(LETTERS).toBe('ABCDEFGHIJKLMNO');
    expect(parsePoint('H8')).toBe(112);
    expect(point(112)).toBe('H8');
    expect(point(parsePoint('I8'))).toBe('I8');
    expect(point(parsePoint('O15'))).toBe('O15');
    expect(point(parsePoint('A1'))).toBe('A1');
  });
});

describe('tricky Renju foul and win positions', () => {
  it('1. exact 5 beats overline (legal win at H8)', () => {
    const cells = boardWith(['D8', 'E8', 'F8', 'G8', 'H4', 'H5', 'H6', 'H7', 'H9']);
    expect(evalBlackMove(cells, parsePoint('H8'))).toBe('win');
    expect(isForbidden(cells, parsePoint('H8'))).toBe(false);
  });

  it('2. exact 5 beats double-three (legal win at I8)', () => {
    const cells = boardWith(['E8', 'F8', 'G8', 'H8', 'I6', 'I7', 'G6', 'H7']);
    expect(evalBlackMove(cells, parsePoint('I8'))).toBe('win');
    expect(isForbidden(cells, parsePoint('I8'))).toBe(false);
  });

  it('3. single-line double-four is forbidden (4-4 at I8)', () => {
    const cells = boardWith(['E8', 'G8', 'H8', 'K8']);
    expect(evalBlackMove(cells, parsePoint('I8'))).toBe('double-four');
    expect(isForbidden(cells, parsePoint('I8'))).toBe(true);
  });

  it('4. straight four is NOT double-four (legal at I8)', () => {
    const cells = boardWith(['F8', 'G8', 'H8']);
    cells[parsePoint('I8')] = 1;
    expect(countFours(cells, parsePoint('I8'), 1, 0)).toBe(1);
    cells[parsePoint('I8')] = 0;
    expect(evalBlackMove(cells, parsePoint('I8'))).toBe('legal');
  });

  it('5. false 3-3 via recursive 4-4 redemption (legal at H8)', () => {
    const cells = boardWith(['G8', 'I8', 'H7', 'H9', 'D6', 'E6', 'F6', 'D10', 'E10', 'F10']);
    expect(evalBlackMove(cells, parsePoint('H8'))).toBe('legal');
  });

  it('6. overline-blocked pseudo-three (legal at H8)', () => {
    const cells = boardWith(['D8', 'G8', 'I8', 'L8', 'H7', 'H9']);
    expect(evalBlackMove(cells, parsePoint('H8'))).toBe('legal');
  });

  it('7. jump double-three is forbidden (3-3 at H8)', () => {
    const cells = boardWith(['F8', 'I8', 'H6', 'H9']);
    expect(evalBlackMove(cells, parsePoint('H8'))).toBe('double-three');
    expect(isForbidden(cells, parsePoint('H8'))).toBe(true);
  });

  it('8. four-three is legal for Black at H8', () => {
    const cells = boardWith(['E8', 'F8', 'G8', 'H7', 'H9']);
    expect(evalBlackMove(cells, parsePoint('H8'))).toBe('legal');
  });

  it('9. White overline wins and White double-three is legal', () => {
    const overline = boardWith([], ['D8', 'E8', 'F8', 'G8', 'I8']);
    overline[parsePoint('H8')] = -1;
    expect(findWinLine(overline, parsePoint('H8'), -1)).toHaveLength(6);

    const s = start();
    const cells = boardWith([], ['F8', 'I8', 'H6', 'H9']);
    const p: Renju = { ...s.p, cells, turn: -1 };
    const next = act({ ...s, p }, { type: 'move', to: parsePoint('H8') }, s.ids[1]!);
    expect(next.p.cells[parsePoint('H8')]).toBe(-1);
  });

  it('rejects forbidden Black move with a clear error message', () => {
    const s = start();
    const p: Renju = { ...s.p, cells: boardWith(['F8', 'I8', 'H6', 'H9']), turn: 1 };
    expect(() => act({ ...s, p }, { type: 'move', to: parsePoint('H8') }, s.ids[0]!)).toThrow(
      /double-three/i,
    );
  });
});

describe('openings and draws', () => {
  it('enforces Pro opening placement bounds on moves 1-3', () => {
    let s = start({ opening: 'Pro', showFouls: true });
    expect(() => act(s, { type: 'move', to: parsePoint('G8') })).toThrow(/H8/);
    s = act(s, { type: 'move', to: parsePoint('H8') });
    expect(() => act(s, { type: 'move', to: parsePoint('F6') })).toThrow(/G7–I9/);
    s = act(s, { type: 'move', to: parsePoint('I9') });
    expect(() => act(s, { type: 'move', to: parsePoint('J10') })).toThrow(/F6–J10/);
    s = act(s, { type: 'move', to: parsePoint('K10') });
    expect(s.p.moves).toBe(3);
  });

  it('supports Swap2 color swap and extra-two-stone path', () => {
    // Path 1: Seat 1 takes Black directly.
    let s = start({ opening: 'Swap2', showFouls: true });
    s = act(s, { type: 'move', to: parsePoint('H8') }, s.ids[0]!);
    s = act(s, { type: 'move', to: parsePoint('I8') }, s.ids[0]!);
    s = act(s, { type: 'move', to: parsePoint('H9') }, s.ids[0]!);
    expect(s.p.swapStage).toBe('choose1');
    s = act(s, { type: 'agree' }, s.ids[1]!);
    expect(s.p.black).toBe(-1);
    expect(s.p.swapStage).toBe('play');
    expect(s.p.turn).toBe(1); // Seat 0 (now White) plays next.

    // Path 2: Seat 1 adds White + Black, Seat 0 chooses White.
    let s2 = start({ opening: 'Swap2', showFouls: true });
    s2 = act(s2, { type: 'move', to: parsePoint('H8') }, s2.ids[0]!);
    s2 = act(s2, { type: 'move', to: parsePoint('I8') }, s2.ids[0]!);
    s2 = act(s2, { type: 'move', to: parsePoint('H9') }, s2.ids[0]!);
    s2 = act(s2, { type: 'move', to: parsePoint('G7') }, s2.ids[1]!);
    expect(s2.p.swapStage).toBe('place2b');
    s2 = act(s2, { type: 'move', to: parsePoint('J10') }, s2.ids[1]!);
    expect(s2.p.swapStage).toBe('choose2');
    s2 = act(s2, { type: 'pass' }, s2.ids[0]!); // Seat 0 picks White.
    expect(s2.p.black).toBe(-1);
    expect(s2.p.swapStage).toBe('play');
    expect(s2.p.turn).toBe(1); // Seat 0 (White) moves next.
  });

  it('draws after two consecutive passes', () => {
    let s = start();
    s = act(s, { type: 'pass' });
    s = act(s, { type: 'pass' });
    expect(s.rounds).toHaveLength(1);
    expect(s.rounds[0]?.winner).toBe(0);
  });

  it('draws on a full board without five in a row', () => {
    const s = start();
    // Create a checkerboard-like pattern on 224 cells with zero 5-in-a-row runs.
    const cells = Array<number>(CELLS).fill(0);
    for (let y = 0; y < 15; y++) {
      for (let x = 0; x < 15; x++) {
        const i = y * 15 + x;
        if (i === 224) continue;
        // Alternating pairs keep max run length <= 2 across rows/cols and <= 3 diagonally.
        const block = (Math.floor(x / 2) + y) % 2;
        cells[i] = block === 0 ? 1 : -1;
      }
    }
    const next = act(
      { ...s, p: { ...s.p, cells, moves: 224, turn: -1 } },
      { type: 'move', to: 224 },
    );
    expect(next.rounds).toHaveLength(1);
    expect(next.rounds[0]?.winner).toBe(0);
  });
});

describe('bots', () => {
  it('completes legal moves across all difficulty levels and Swap2', () => {
    const rng = createRng(19);
    for (const level of ['easy', 'normal', 'hard'] as const) {
      let s = start({ opening: level === 'hard' ? 'Swap2' : 'Free', showFouls: true });
      let steps = 0;
      while (!s.rounds.length && steps++ < 40) {
        const id = renju.waitingOn!(s)[0]!;
        const a = renju.bot!({
          playerId: id,
          view: renju.getPlayerView(s, id),
          rng,
          level,
        } as never)!;
        s = act(s, a as never, id);
      }
      expect(steps, level).toBeGreaterThan(0);
      expect(s.p.moves, level).toBeGreaterThan(0);
    }
  });
});
