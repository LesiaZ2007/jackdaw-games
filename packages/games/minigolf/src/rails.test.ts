import { it, expect } from 'vitest';
import { HOLES, BALL_R, PIPE_R, inside } from './courses';
import { safeLie, simulatePutt } from './physics';

it.each(HOLES)(
  'keeps all 360 full-power shots inside the rails on $name',
  (h) => {
    const rails = h.walls.map((w) => ({
      ...w,
      dx: w.x2 - w.x1,
      dy: w.y2 - w.y1,
      left: Math.min(w.x1, w.x2) - 25,
      right: Math.max(w.x1, w.x2) + 25,
      top: Math.min(w.y1, w.y2) - 25,
      bottom: Math.max(w.y1, w.y2) + 25,
    }));
    for (let degree = 0; degree < 360; degree++) {
      let lastX = h.tee.x,
        lastY = h.tee.y,
        lastEnergy = Infinity;
      const result = simulatePutt(
        h,
        { fromX: lastX, fromY: lastY, angle: degree * 10, power: 100, tick: degree },
        false,
        (mx, my, vx, vy, powered, transit) => {
          const x = mx / 1000,
            y = my / 1000;
          const energy = vx * vx + vy * vy;
          if (!powered && energy > lastEnergy) throw Error('Energy gain at ' + degree);
          lastEnergy = energy;
          // A segment cannot cross a rail when it is shorter than the clearance
          // of its endpoints. Only a verified pipe transfer can break continuity.
          if (transit) {
            const { entry, exit } = h.pipe!;
            if (
              Math.hypot(lastX - entry.x, lastY - entry.y) > PIPE_R + 5 ||
              x !== exit.x ||
              y !== exit.y
            )
              throw Error('Bad transfer');
          } else if ((x - lastX) ** 2 + (y - lastY) ** 2 > 12 ** 2)
            throw Error('Jump at ' + degree);
          lastX = x;
          lastY = y;
          for (const w of rails) {
            if (x < w.left || x > w.right || y < w.top || y > w.bottom) continue;
            const t = Math.max(
              0,
              Math.min(1, ((x - w.x1) * w.dx + (y - w.y1) * w.dy) / (w.dx * w.dx + w.dy * w.dy)),
            );
            if (
              (x - w.x1 - t * w.dx) ** 2 + (y - w.y1 - t * w.dy) ** 2 <
              (w.thick + BALL_R - 0.05) ** 2
            )
              throw Error('Rail penetration at ' + degree + ' near ' + x + ',' + y);
          }
        },
      );
      expect(safeLie(h, { x: result.endX, y: result.endY }), String(degree)).toBe(true);
      expect(inside(h, result.endX, result.endY), String(degree)).toBe(true);
    }
  },
  10000,
);
