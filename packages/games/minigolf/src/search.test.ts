import { it, expect } from 'vitest';
import { HOLES, type HoleDef } from './courses';
import { normalizeAngle, simulatePutt, rollDistance } from './physics';
/** Simple beam/greedy putt search proving a hole is reachable within par. */
function solveHole(hole: HoleDef, maxStrokes: number): number | null {
  interface Node {
    x: number;
    y: number;

    dist: number;
  }
  const startDist = Math.hypot(hole.cup.x - hole.tee.x, hole.cup.y - hole.tee.y);
  let frontier: Node[] = [{ x: hole.tee.x, y: hole.tee.y, dist: startDist }];

  for (let step = 1; step <= maxStrokes; step++) {
    const nextFrontier: Node[] = [];
    for (const node of frontier) {
      // Precision direct-to-cup sweep first.
      const baseAngle = normalizeAngle(
        Math.round((Math.atan2(hole.cup.y - node.y, hole.cup.x - node.x) * 1800) / Math.PI),
      );
      let ideal = 1;
      while (ideal < 100 && rollDistance(ideal) < node.dist + 45) ideal++;
      for (const da of [0, -45, 45, -90, 90]) {
        for (const power of [ideal, 25, 45, 65]) {
          const res = simulatePutt(
            hole,
            {
              fromX: node.x,
              fromY: node.y,
              angle: normalizeAngle(baseAngle + da),
              power,
              tick: step * 1200 + 97,
            },
            false,
          );
          if (res.sunk) return step;
          if (res.water) continue;
          const d = Math.hypot(hole.cup.x - res.endX, hole.cup.y - res.endY);
          nextFrontier.push({ x: res.endX, y: res.endY, dist: d });
        }
      }
      // Broader fan to route around walls, fountains, and canals.
      for (let ai = 0; ai < 24; ai++) {
        const angle = ai * 150;
        for (const power of [32, 48, 75]) {
          const res = simulatePutt(
            hole,
            { fromX: node.x, fromY: node.y, angle, power, tick: step * 1200 + 97 },
            false,
          );
          if (res.sunk) return step;
          if (res.water) continue;
          const d = Math.hypot(hole.cup.x - res.endX, hole.cup.y - res.endY);
          nextFrontier.push({ x: res.endX, y: res.endY, dist: d });
        }
      }
    }
    nextFrontier.sort((a, b) => a.dist - b.dist);
    const pruned: Node[] = [];
    for (const cand of nextFrontier) {
      if (pruned.every((p) => Math.hypot(p.x - cand.x, p.y - cand.y) > 40)) {
        pruned.push(cand);
        if (pruned.length >= 4) break;
      }
    }
    frontier = pruned;
  }
  return null;
}

it.each(HOLES)(
  'finds a legal route within par on $name',
  (hole) => {
    expect(solveHole(hole, hole.par)).not.toBeNull();
  },
  10000,
);
