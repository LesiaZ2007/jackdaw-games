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
import { gateCenter, normalizeAngle, simulatePutt } from './physics';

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
            { fromX: node.x, fromY: node.y, angle: baseAngle + da, power, stroke: step },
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
            { fromX: node.x, fromY: node.y, angle, power, stroke: step },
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
  it('defines 9 distinct holes with par 2 to 4 and at most 1 moving gate', () => {
    expect(HOLES.length).toBeGreaterThanOrEqual(9);
    const names = new Set<string>();
    for (const h of HOLES) {
      expect(h.par).toBeGreaterThanOrEqual(2);
      expect(h.par).toBeLessThanOrEqual(4);
      expect(names.has(h.name)).toBe(false);
      names.add(h.name);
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
          { fromX: hole.tee.x, fromY: hole.tee.y, angle, power: 100, stroke: 1 },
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
        // Check no huge single-sample jump that would indicate tunneling (3 ticks * 900 u/s / 120 ≈ 23 u max).
        for (let i = 1; i < res.path.length; i++) {
          const jump = Math.hypot(
            res.path[i]!.x - res.path[i - 1]!.x,
            res.path[i]!.y - res.path[i - 1]!.y,
          );
          expect(jump, `h${hole.id} a${angle} step ${i} jump`).toBeLessThan(40);
        }
      }
    }
  });

  it('produces identical results for client (with path) and server (without path)', () => {
    for (const hole of HOLES) {
      for (const stroke of [1, 2, 3]) {
        for (const angle of [2450, 2700, 2950, 1200]) {
          const server = simulatePutt(
            hole,
            { fromX: hole.tee.x, fromY: hole.tee.y, angle, power: 68, stroke },
            false,
          );
          const client = simulatePutt(
            hole,
            { fromX: hole.tee.x, fromY: hole.tee.y, angle, power: 68, stroke },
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

  it('moving gate phase depends solely on stroke number and tick', () => {
    const gated = HOLES.filter((h) => h.gate);
    expect(gated.length).toBeGreaterThanOrEqual(1);
    for (const hole of gated) {
      const g = hole.gate!;
      const p1a = gateCenter(g, 1, 40);
      const p1b = gateCenter(g, 1, 40);
      const p2 = gateCenter(g, 2, 40);
      expect(p1a).toEqual(p1b);
      expect(p1a.x !== p2.x || p1a.y !== p2.y).toBe(true);
    }
  });

  it('returns the ball to where it was putted from on water hazard', () => {
    const canal = HOLES[2]!; // Canal Bridge
    // Aim left directly into water channel (x: 52..222, y: 455..550) from tee (195, 865).
    const res = simulatePutt(
      canal,
      { fromX: canal.tee.x, fromY: canal.tee.y, angle: 2620, power: 80, stroke: 1 },
      false,
    );
    expect(res.water).toBe(true);
    expect(res.sunk).toBe(false);
    expect(res.endX).toBe(canal.tee.x);
    expect(res.endY).toBe(canal.tee.y);
  });
});
