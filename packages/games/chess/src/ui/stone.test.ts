import { createRng } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { fen as parse, type Chess } from '../position';
import { chess } from '../rules';
import { drape, look, mul, place, type Point } from '@jackdaw/boards/solid';
import { plan, type Setting, type Step } from './moves';
import { topple } from './scene';

const at = (s: string) => (8 - Number(s[1])) * 8 + s.charCodeAt(0) - 97;
const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const setting = (p: Chess, revision: number): Setting => ({
  cells: p.cells,
  turn: p.turn,
  last: p.last,
  companion: p.companion,
  check: p.check,
  revision,
  over: false,
  moving: true,
});
const fen = (s: string): Chess => ({ ...parse(s), taken: '', check: false });
/** The position after a move made through the game itself. */
function made(p: Chess, move: string, promotion?: number): Chess {
  const rng = createRng(3),
    playerIds = ['Wren', 'Rook'];
  const s = chess.setup({ playerIds, rng, now: 0, options: chess.defaultOptions(2) });
  const mover = s.ids[p.turn > 0 ? 0 : 1]!;
  const action = { type: 'move' as const, from: at(move.slice(0, 2)), to: at(move.slice(2)) };
  const next = chess.applyAction({ ...s, p }, mover, { ...action, promotion }, rng, 1);
  return next.p;
}
/** The board the steps leave behind. */
function after(cells: number[], steps: Step[]) {
  const next = [...cells],
    lifted = steps.map((s) => ('from' in s ? cells[s.from]! : 0));
  for (const s of steps) next['from' in s ? s.from : s.cell] = 0;
  steps.forEach((s, i) => {
    if (s.kind === 'put') next[s.cell] = s.v;
    else if ('to' in s) next[s.to] = s.crown ?? lifted[i]!;
  });
  return next;
}
function told(p: Chess, move: string, promotion?: number) {
  const q = made(p, move, promotion);
  const steps = plan(setting(p, 1), setting(q, 2))!;
  expect(after(p.cells, steps)).toEqual(q.cells);
  return steps;
}

describe('how a move is told', () => {
  it('moves one piece, and knights hop', () => {
    expect(told(fen(start), 'e2e4')).toMatchObject([
      { kind: 'move', from: at('e2'), to: at('e4'), hop: false },
    ]);
    expect(told(fen(start), 'g1f3')).toMatchObject([{ kind: 'move', hop: true }]);
  });
  it('takes the piece that stood there', () => {
    expect(told(fen('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1'), 'e4d5')).toMatchObject([
      { kind: 'take', cell: at('d5'), by: at('e4') },
      { kind: 'move' },
    ]);
  });
  it('takes the passed pawn beside, not on, the square', () => {
    expect(told(fen('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1'), 'e5d6')).toMatchObject([
      { kind: 'take', cell: at('d5') },
      { kind: 'move', to: at('d6') },
    ]);
  });
  it('castles with the rook going over', () => {
    const p = fen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    for (const [move, from, to] of [
      ['e1g1', 'h1', 'f1'],
      ['e1c1', 'a1', 'd1'],
    ] as const)
      expect(told(p, move)).toMatchObject([
        { kind: 'move', to: at(move.slice(2)) },
        { kind: 'castle', from: at(from), to: at(to), hop: true },
      ]);
  });
  it('castles in Chess960 when king and rook swap squares', () => {
    const p = { ...fen(start), cells: Array<number>(64).fill(0) };
    p.cells[at('f1')] = 6;
    p.cells[at('g1')] = 4;
    const q: Chess = { ...p, cells: Array<number>(64).fill(0) };
    q.cells[at('g1')] = 6;
    q.cells[at('f1')] = 4;
    q.last = { from: at('f1'), to: at('g1') };
    q.companion = { from: at('g1'), to: at('f1') };
    const steps = plan(setting(p, 1), setting(q, 2))!;
    expect(steps.map((s) => s.kind)).toEqual(['move', 'castle']);
    expect(after(p.cells, steps)).toEqual(q.cells);
  });
  it('crowns a pawn where it lands, taking or not', () => {
    const p = fen('1n5k/P7/8/8/8/8/8/K7 w - - 0 1');
    expect(told(p, 'a7a8', 5)).toMatchObject([{ kind: 'move', crown: 5 }]);
    expect(told(p, 'a7b8', 2)).toMatchObject([{ kind: 'take' }, { kind: 'move', crown: 2 }]);
  });
  it('glides back for a move undone, and catches up on moves missed', () => {
    const p = fen('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1'),
      q = made(p, 'e4d5'),
      r = made(q, 'e8d7');
    for (const [a, b] of [
      [setting(q, 2), setting(p, 1)],
      [setting(p, 1), setting(r, 3)],
    ] as const)
      expect(after(a.cells, plan(a, b)!)).toEqual(b.cells);
  });
  it('says nothing for the same position, and gives up on a new board', () => {
    const p = setting(fen(start), 1);
    expect(plan(p, p)).toEqual([]);
    expect(plan(undefined, p)).toBeNull();
    expect(plan({ ...p, cells: p.cells.map(() => 0) }, { ...p, revision: 9 })).toBeNull();
  });
});

describe('the view', () => {
  const canvas = { w: 390, h: 790 },
    box = { left: 10, top: 120, width: 370, height: 370 };
  const corners: Point[] = [
    [-4, 0, -4],
    [4, 0, -4],
    [4, 0, 4],
    [-4, 0, 4],
  ];
  for (const [side, turn] of [
    ['White', 0],
    ['Black', Math.PI],
  ] as const) {
    const lens = look({ turn, tilt: 0.46 }, canvas, box, corners);
    it('finds every square again from ' + side + "'s side", () => {
      for (let x = -3.5; x < 4; x++)
        for (let z = -3.5; z < 4; z++) {
          const [px, py] = lens.spot([x, 0, z]),
            [ux, uz] = lens.under(px, py);
          expect(ux).toBeCloseTo(x, 4);
          expect(uz).toBeCloseTo(z, 4);
          expect(px).toBeGreaterThan(box.left);
          expect(px).toBeLessThan(box.left + box.width);
          expect(py).toBeGreaterThan(box.top);
          expect(py).toBeLessThan(box.top + box.height);
        }
    });
    it('draws a point where it says it is from ' + side + "'s side", () => {
      const p: Point = [1.5, 0.7, -2.5],
        m = mul(lens.matrix, place([0, 1, 0], 0, p));
      const [px, py] = lens.spot(p);
      expect(((m[12]! / m[15]! + 1) / 2) * canvas.w).toBeCloseTo(px, 2);
      expect(((1 - m[13]! / m[15]!) / 2) * canvas.h).toBeCloseTo(py, 2);
    });
    it('has their own back rank nearest from ' + side + "'s side", () => {
      const near = turn ? -3.5 : 3.5;
      expect(lens.spot([0, 0, near])[1]).toBeGreaterThan(lens.spot([0, 0, -near])[1]);
    });
    it('lays the buttons over the squares from ' + side + "'s side", () => {
      const s = turn ? -4 : 4;
      const css = drape(
        640,
        640,
        [
          [-s, -s],
          [s, -s],
          [s, s],
          [-s, s],
        ].map(([x, z]) => lens.spot([x!, 0, z!]).slice(0, 2) as [number, number]),
      );
      const m = css.slice(9, -1).split(',').map(Number);
      for (const [col, row] of [
        [0, 0],
        [4, 6],
        [7, 7],
        [2, 3],
      ] as const) {
        const u = col * 80 + 40,
          v = row * 80 + 40,
          w = m[3]! * u + m[7]! * v + m[15]!;
        const [px, py] = lens.spot([(col - 3.5) * (s / 4), 0, (row - 3.5) * (s / 4)]);
        expect((m[0]! * u + m[4]! * v + m[12]!) / w).toBeCloseTo(px, 1);
        expect((m[1]! * u + m[5]! * v + m[13]!) / w).toBeCloseTo(py, 1);
      }
    });
  }
});

it('topples from standing to lying', () => {
  expect(topple(0)).toBe(0);
  expect(topple(1)).toBeCloseTo(1);
  for (let u = 0; u < 1; u += 0.05) expect(topple(u)).toBeLessThanOrEqual(1);
});
