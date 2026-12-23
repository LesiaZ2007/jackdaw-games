import { describe, expect, it } from 'vitest';
import { HOLES, reachableMoves } from './board';
import { flightMs, legs } from './flight';

const centre = HOLES.find((h) => Math.hypot(h.x, h.y) < 0.1)!.index;
const near = (x: number, y: number) => HOLES.find((h) => Math.hypot(h.x - x, h.y - y) < 0.1)!.index;

describe('how a move plays out', () => {
  it('rolls a step and hops over the stone in the way', () => {
    const board = HOLES.map(() => -1);
    board[centre] = 0;
    board[near(1, 0)] = 1;
    const reach = reachableMoves(board, centre);
    const [step] = legs(reach.get(near(-1, 0))!);
    expect(step).toMatchObject({ hop: false, over: null, start: 0 });
    const [hop] = legs(reach.get(near(2, 0))!);
    expect(hop).toMatchObject({ hop: true, over: near(1, 0) });
  });

  it('plays a chain one hop after another, and never takes long', () => {
    const there = [-3, -1, 1, 3].map((x) => near(x, 0));
    const chain = legs(there);
    for (let i = 1; i < chain.length; i++)
      expect(chain[i]!.start).toBeGreaterThan(chain[i - 1]!.start + chain[i - 1]!.ms);
    const long = Array.from({ length: 13 }, (_, i) => near(i % 2 ? 1 : -1, 0));
    expect(flightMs(long)).toBeLessThan(5000);
    expect(flightMs([])).toBe(0);
  });
});
