import { BALL_R, CUP_R, PIPE_R, type HoleDef, type Point, type WallSeg } from '../courses';
import { moverBars } from '../physics';

/** Cast the center of a ball against the expanded faces and round ends of each rail. */
export function sight(hole: HoleDef, from: Point, angle: number, tick: number) {
  const rad = (angle * Math.PI) / 1800;
  const bars = [...hole.walls, ...hole.movers.flatMap((m) => moverBars(m, tick))];
  function cast(origin: Point, ux: number, uy: number, reach: number) {
    let nx = 0,
      ny = 0;
    function hit(d: number, x = 0, y = 0) {
      if (d < -0.8 || d >= reach) return;
      reach = Math.max(0, d);
      nx = x;
      ny = y;
    }
    function circle(x: number, y: number, r: number, solid: boolean) {
      const dx = x - origin.x,
        dy = y - origin.y;
      const along = ux * dx + uy * dy;
      const gap = r * r - (uy * dx - ux * dy) ** 2;
      if (gap <= 0) return;
      const d = along - Math.sqrt(gap);
      if (solid) hit(d, (ux * d - dx) / r, (uy * d - dy) / r);
      else hit(d);
    }
    function face(w: WallSeg, r: number) {
      const dx = w.x2 - w.x1,
        dy = w.y2 - w.y1;
      const len = Math.hypot(dx, dy);
      const normal = (ux * dy - uy * dx) / len;
      if (!normal) return;
      const side = normal < 0 ? 1 : -1;
      const x = origin.x - w.x1,
        y = origin.y - w.y1;
      const d = (side * r - (x * dy - y * dx) / len) / normal;
      const t = (x + ux * d) * dx + (y + uy * d) * dy;
      if (t >= 0 && t <= len * len) hit(d, r ? (side * dy) / len : 0, r ? (-side * dx) / len : 0);
    }
    for (const w of bars) {
      const r = BALL_R + w.thick;
      face(w, r);
      circle(w.x1, w.y1, r, true);
      circle(w.x2, w.y2, r, true);
    }
    for (const b of hole.bumpers) circle(b.x, b.y, b.r + BALL_R, true);
    for (const b of hole.waterCircles) circle(b.x, b.y, b.r, false);
    for (const { x, y, w, h } of hole.water) {
      for (const edge of [x, x + w]) face({ x1: edge, x2: edge, y1: y, y2: y + h, thick: 0 }, 0);
      for (const edge of [y, y + h]) face({ x1: x, x2: x + w, y1: edge, y2: edge, thick: 0 }, 0);
    }
    circle(hole.cup.x, hole.cup.y, CUP_R, false);
    if (hole.pipe) circle(hole.pipe.entry.x, hole.pipe.entry.y, PIPE_R, false);
    const dot = 2 * (nx * ux + ny * uy);
    return {
      point: { x: origin.x + reach * ux, y: origin.y + reach * uy },
      rx: ux - dot * nx,
      ry: uy - dot * ny,
      bounce: dot !== 0,
    };
  }
  const first = cast(from, Math.cos(rad), Math.sin(rad), 1800);
  return {
    to: first.point,
    bank: first.bounce ? cast(first.point, first.rx, first.ry, 138).point : null,
  };
}
