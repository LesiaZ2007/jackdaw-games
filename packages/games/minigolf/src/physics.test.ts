import { describe, it, expect } from 'vitest';
import { HOLES, type HoleDef } from './courses';
import { CLOCK_TICKS, moverBars, simulatePutt, rollDistance, safeLie } from './physics';
describe('putting', () => {
  it('has 18 distinct holes with safe tees and cups', () => {
    expect(new Set(HOLES.map((h) => h.name)).size).toBe(18);
    for (const h of HOLES) {
      expect(safeLie(h, h.tee), h.name).toBe(true);
      expect(safeLie(h, h.cup), h.name).toBe(true);
      expect(h.par).toBeGreaterThanOrEqual(2);
      expect(h.par).toBeLessThanOrEqual(5);
    }
  });
  it('gives a controllable tap and a medium roll at half power', () => {
    expect(rollDistance(1)).toBeLessThan(8);
    expect(rollDistance(50)).toBeGreaterThan(700);
    expect(rollDistance(50)).toBeLessThan(950);
  });
  it('produces identical results for client (with path) and server (without path)', () => {
    for (const hole of HOLES) {
      for (const stroke of [1, 2, 3]) {
        for (const angle of [2450, 2700, 2950, 1200]) {
          const server = simulatePutt(
            hole,
            { fromX: hole.tee.x, fromY: hole.tee.y, angle, power: 68, tick: stroke * 131 },
            false,
          );
          const client = simulatePutt(
            hole,
            { fromX: hole.tee.x, fromY: hole.tee.y, angle, power: 68, tick: stroke * 131 },
            true,
          );
          expect(client.endX).toBe(server.endX);
          expect(client.endY).toBe(server.endY);
          expect(client.sunk).toBe(server.sunk);
          expect(client.water).toBe(server.water);
          expect(client.ticks).toBe(server.ticks);
        }
      }
    }
  });

  it('moves obstacles by the shared clock alone, and comes round without a jump', () => {
    const movers = HOLES.flatMap((h) => h.movers ?? []);
    expect(movers.length).toBeGreaterThanOrEqual(5);
    for (const m of movers) {
      expect(CLOCK_TICKS % m.periodTicks).toBe(0);
      expect(moverBars(m, 40)).toEqual(moverBars(m, 40));
      expect(moverBars(m, 0)).toEqual(moverBars(m, CLOCK_TICKS));
      expect(moverBars(m, 40)).not.toEqual(moverBars(m, 80));
    }
  });

  it('has a moving gate knock a ball on faster than a still wall would', () => {
    const open: HoleDef = { ...HOLES[0]!, walls: [], bumpers: [], rough: [] };
    const gate = {
      kind: 'slide',
      x1: 300,
      y1: 400,
      x2: 300,
      y2: 700,
      halfLen: 60,
      axis: 'h',
      periodTicks: 240,
      thick: 10,
    } as const;
    const putt = { fromX: 300, fromY: 640, angle: 2700, power: 20 };
    const still = { ...open, walls: [{ x1: 240, y1: 550, x2: 360, y2: 550, thick: 10 }] };
    // Struck as the gate comes toward the ball at its quickest.
    const met = simulatePutt({ ...open, movers: [gate] }, { ...putt, tick: 40 });
    expect(met.endY).toBeGreaterThan(simulatePutt(still, putt).endY + 40);
  });

  it('drops a slow ball, takes a firm one through the middle and lets a hard one by', () => {
    const open: HoleDef = { ...HOLES[0]!, walls: [], bumpers: [], rough: [] };
    const from = { fromX: 300, fromY: open.cup.y + 200, angle: 2700 };
    expect(simulatePutt(open, { ...from, power: 38 }).sunk).toBe(true);
    expect(simulatePutt(open, { ...from, power: 100 }).path.length).toBeGreaterThan(40);
    expect(simulatePutt(open, { ...from, fromX: 318, power: 90 }).sunk).toBe(false);
    // A ball dying on the lip tips in.
    expect(simulatePutt(open, { ...from, fromY: open.cup.y + 29, power: 1 }).sunk).toBe(true);
  });

  it('eases out: the last tenth of the way takes far longer than the first', () => {
    const open: HoleDef = { ...HOLES[0]!, walls: [], bumpers: [], rough: [] };
    const { path } = simulatePutt(open, { fromX: 120, fromY: 880, angle: 2700, power: 38 });
    const went = (i: number) => (880 - path[i]!.y) / (880 - path[path.length - 1]!.y);
    const first = path.findIndex((_, i) => went(i) >= 0.1);
    const last = path.length - path.findIndex((_, i) => went(i) >= 0.9);
    expect(last).toBeGreaterThan(first * 4);
  });

  it('carries a ball from the pipe entrance toward the flag', () => {
    const h = HOLES[9]!,
      { entry, exit } = h.pipe!;
    const res = simulatePutt(h, { fromX: entry.x, fromY: entry.y + 160, angle: 2700, power: 30 });
    expect(res.path.some((p) => p.x === exit.x && p.y <= exit.y)).toBe(true);
  });
  it('rolls farther over ice and takes a boost only in the marked direction', () => {
    const h = { ...HOLES[0]!, walls: [], bumpers: [], rough: [] };
    const patch = { x: 0, y: 0, w: 600, h: 960 };
    const boost = { ...h, slopes: [{ ...patch, ay: -350, ax: 0, boost: true }] };
    const putt = { fromX: 200, fromY: 670, angle: 2700, power: 18 };
    const plain = simulatePutt(h, putt);
    expect(simulatePutt({ ...h, ice: [patch] }, putt).endY).toBeLessThan(plain.endY);
    expect(simulatePutt(boost, putt).endY).toBeLessThan(plain.endY);
    const reverse = { ...putt, angle: 900 };
    expect(simulatePutt(boost, reverse)).toEqual(simulatePutt(h, reverse));
  });
  it('reflects evenly off two faces without sticking', () => {
    const h = {
      ...HOLES[0]!,
      walls: [
        { x1: 50, y1: 50, x2: 500, y2: 50, thick: 10 },
        { x1: 50, y1: 50, x2: 50, y2: 500, thick: 10 },
      ],
      rough: [],
      bumpers: [],
    };
    const shot = simulatePutt(h, { fromX: 150, fromY: 150, angle: 2250, power: 30 });
    expect(shot.endX).toBeGreaterThan(150);
    expect(shot.endY).toBe(shot.endX);
  });
});
