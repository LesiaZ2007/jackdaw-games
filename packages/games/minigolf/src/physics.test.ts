import { describe, expect, it } from 'vitest';
import {
  BALL_R,
  HOLES,
  PLAY_MAX_X,
  PLAY_MAX_Y,
  PLAY_MIN_X,
  PLAY_MIN_Y,
  type HoleDef,
} from './courses';
import { CLOCK_TICKS, moverBars, normalizeAngle, simulatePutt } from './physics';

/** Simple beam/greedy putt search proving a hole is reachable within par + 2. */
function solveHole(hole: HoleDef, maxStrokes: number): number | null {
  interface Node {
    x: number;
    y: number;
    strokes: number;
    dist: number;
  }
  const startDist = Math.hypot(hole.cup.x - hole.tee.x, hole.cup.y - hole.tee.y);
  let frontier: Node[] = [{ x: hole.tee.x, y: hole.tee.y, strokes: 0, dist: startDist }];

  for (let step = 1; step <= maxStrokes; step++) {
    const nextFrontier: Node[] = [];
    for (const node of frontier) {
      // Precision direct-to-cup sweep first.
      const baseAngle = normalizeAngle(
        Math.round((Math.atan2(hole.cup.y - node.y, hole.cup.x - node.x) * 1800) / Math.PI),
      );
      for (let da = -90; da <= 90; da += 45) {
        for (const power of [22, 42, 65, 88]) {
          const res = simulatePutt(
            hole,
            { fromX: node.x, fromY: node.y, angle: baseAngle + da, power, tick: step * 97 },
            false,
          );
          if (res.sunk) return step;
          if (res.water) continue;
          const d = Math.hypot(hole.cup.x - res.endX, hole.cup.y - res.endY);
          nextFrontier.push({ x: res.endX, y: res.endY, strokes: step, dist: d });
        }
      }
      // Broader fan to route around walls, fountains, and canals.
      for (let ai = 0; ai < 24; ai++) {
        const angle = ai * 150;
        for (const power of [40, 72, 98]) {
          const res = simulatePutt(
            hole,
            { fromX: node.x, fromY: node.y, angle, power, tick: step * 97 },
            false,
          );
          if (res.sunk) return step;
          if (res.water) continue;
          const d = Math.hypot(hole.cup.x - res.endX, hole.cup.y - res.endY);
          nextFrontier.push({ x: res.endX, y: res.endY, strokes: step, dist: d });
        }
      }
    }
    nextFrontier.sort((a, b) => a.dist - b.dist);
    const pruned: Node[] = [];
    for (const cand of nextFrontier) {
      if (pruned.every((p) => Math.hypot(p.x - cand.x, p.y - cand.y) > 40)) {
        pruned.push(cand);
        if (pruned.length >= 6) break;
      }
    }
    frontier = pruned;
  }
  return null;
}

describe('minigolf physics invariants', () => {
  it('defines 9 distinct holes with par 2 to 4 and at most two moving obstacles', () => {
    expect(HOLES.length).toBeGreaterThanOrEqual(9);
    const names = new Set<string>();
    for (const h of HOLES) {
      expect(h.par).toBeGreaterThanOrEqual(2);
      expect(h.par).toBeLessThanOrEqual(4);
      expect(names.has(h.name)).toBe(false);
      names.add(h.name);
      expect(h.movers?.length ?? 0).toBeLessThanOrEqual(2);
      // Tee and cup sit comfortably inside playable border.
      expect(h.tee.x).toBeGreaterThanOrEqual(PLAY_MIN_X + BALL_R);
      expect(h.tee.x).toBeLessThanOrEqual(PLAY_MAX_X - BALL_R);
      expect(h.cup.y).toBeGreaterThanOrEqual(PLAY_MIN_Y + BALL_R);
      expect(h.cup.y).toBeLessThanOrEqual(PLAY_MAX_Y - BALL_R);
    }
  });

  it('proves every hole can be finished within par + 2 by a simple search', () => {
    for (const hole of HOLES) {
      const found = solveHole(hole, hole.par + 2);
      expect(
        found,
        `Hole ${hole.id} (${hole.name}, par ${hole.par}) solvable <= par+2`,
      ).not.toBeNull();
      expect(found!).toBeLessThanOrEqual(hole.par + 2);
    }
  }, 30_000);

  it('never leaves the course or tunnels through walls at full power from many angles', () => {
    for (const hole of HOLES) {
      for (let angle = 0; angle < 3600; angle += 100) {
        const res = simulatePutt(
          hole,
          { fromX: hole.tee.x, fromY: hole.tee.y, angle, power: 100, tick: 0 },
          true,
        );
        expect(res.endX, `h${hole.id} a${angle} endX`).toBeGreaterThanOrEqual(PLAY_MIN_X + BALL_R);
        expect(res.endX, `h${hole.id} a${angle} endX`).toBeLessThanOrEqual(PLAY_MAX_X - BALL_R);
        expect(res.endY, `h${hole.id} a${angle} endY`).toBeGreaterThanOrEqual(PLAY_MIN_Y + BALL_R);
        expect(res.endY, `h${hole.id} a${angle} endY`).toBeLessThanOrEqual(PLAY_MAX_Y - BALL_R);
        for (const p of res.path) {
          expect(p.x, `h${hole.id} a${angle} path x`).toBeGreaterThanOrEqual(PLAY_MIN_X);
          expect(p.x, `h${hole.id} a${angle} path x`).toBeLessThanOrEqual(PLAY_MAX_X);
          expect(p.y, `h${hole.id} a${angle} path y`).toBeGreaterThanOrEqual(PLAY_MIN_Y);
          expect(p.y, `h${hole.id} a${angle} path y`).toBeLessThanOrEqual(PLAY_MAX_Y);
        }
        // Check no huge single-sample jump that would indicate tunneling (1200 u/s / 120 = 10 u, plus a push out).
        for (let i = 1; i < res.path.length; i++) {
          const jump = Math.hypot(
            res.path[i]!.x - res.path[i - 1]!.x,
            res.path[i]!.y - res.path[i - 1]!.y,
          );
          expect(jump, `h${hole.id} a${angle} step ${i} jump`).toBeLessThan(40);
        }
      }
    }
  }, 30_000);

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
    expect(simulatePutt(open, { ...from, fromX: 318, power: 70 }).sunk).toBe(false);
    // A ball dying on the lip tips in.
    expect(simulatePutt(open, { ...from, fromY: open.cup.y + 29, power: 1 }).sunk).toBe(true);
  });

  it('eases out: the last tenth of the way takes far longer than the first', () => {
    const open: HoleDef = { ...HOLES[0]!, walls: [], bumpers: [], rough: [] };
    const { path } = simulatePutt(open, { fromX: 120, fromY: 880, angle: 2700, power: 60 });
    const went = (i: number) => (880 - path[i]!.y) / (880 - path[path.length - 1]!.y);
    const first = path.findIndex((_, i) => went(i) >= 0.1);
    const last = path.length - path.findIndex((_, i) => went(i) >= 0.9);
    expect(last).toBeGreaterThan(first * 4);
  });

  it('returns the ball to where it was putted from on water hazard', () => {
    const canal = HOLES[2]!; // Canal Bridge
    // Aim left directly into water channel (x: 52..222, y: 455..550) from tee (195, 865).
    const res = simulatePutt(
      canal,
      { fromX: canal.tee.x, fromY: canal.tee.y, angle: 2620, power: 80 },
      false,
    );
    expect(res.water).toBe(true);
    expect(res.sunk).toBe(false);
    expect(res.endX).toBe(canal.tee.x);
    expect(res.endY).toBe(canal.tee.y);
  });
});
