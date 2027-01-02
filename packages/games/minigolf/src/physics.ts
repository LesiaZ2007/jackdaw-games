/**
 * Deterministic fixed-step putting physics shared by server and client.
 *
 * Uses integer-scaled coordinates (1 course unit = 1000 integer units) and pure
 * integer arithmetic inside the substep loop so results agree identically across
 * every browser and server runtime.
 *
 * No Math.random, no Date. A putt carries the clock tick it was struck at, and that alone says
 * where the gates and paddle wheels are while it rolls.
 */

import {
  BALL_R,
  CUP_R,
  PIPE_R,
  inside,
  type Rect,
  type HoleDef,
  type Mover,
  type Point,
  type WallSeg,
} from './courses';

/** 1 course unit = 1000 integer micro-units. */
const U = 1000;
/** Trig table scale: cos/sin in [-10000, 10000]. */
const TRIG = 10000;

export const TICKS_PER_SEC = 120;
export const SUBSTEPS = 4;
export const MAX_TICKS = 8 * TICKS_PER_SEC;
/** The obstacles' clock comes round every five minutes; every period divides it. */
export const CLOCK_TICKS = 300 * TICKS_PER_SEC;

/** The clock tick at a moment in (server) time. */
export const clockTick = (nowMs: number): number =>
  Math.floor((nowMs * TICKS_PER_SEC) / 1000) % CLOCK_TICKS;

/** Angle is bounded integer tenths of a degree [0, 3599]. 0 = +X, 900 = +Y, 2700 = -Y. */
export const ANGLE_MIN = 0;
export const ANGLE_MAX = 3599;
/** Power is bounded integer [1, 100]. */
export const POWER_MIN = 1;
export const POWER_MAX = 100;

const BALL_RI = BALL_R * U;
const CUP_RI = CUP_R * U;
const HZ = TICKS_PER_SEC * SUBSTEPS;
const MAX_SPEED = 2000 * U; // At most 4.17 units per substep against a 24-unit contact radius.
const launchSpeed = (power: number) => 30000 + 14500 * power + 30 * power * power;

/** Integral of speed under turf drag (180 + 0.46v). Only used to choose shots. */
export function rollDistance(power: number) {
  const v = launchSpeed(power) / U;
  return v / 0.46 - (180 / 0.46 ** 2) * Math.log(1 + (0.46 * v) / 180);
}

/** Precomputed integer cos/sin table for 0..3599 tenths of a degree. */
const COS_Q: Int16Array = (() => {
  const arr = new Int16Array(3600);
  for (let i = 0; i < 3600; i++) {
    arr[i] = Math.round(Math.cos((i * Math.PI) / 1800) * TRIG);
  }
  return arr;
})();

const SIN_Q: Int16Array = (() => {
  const arr = new Int16Array(3600);
  for (let i = 0; i < 3600; i++) {
    arr[i] = Math.round(Math.sin((i * Math.PI) / 1800) * TRIG);
  }
  return arr;
})();

/** Pure integer square root (floor). */
function isqrt(n: number): number {
  if (n <= 0) return 0;
  let x = Math.floor(Math.sqrt(n));
  // Refine so it's exact across every runtime.
  while ((x + 1) * (x + 1) <= n) x++;
  while (x * x > n) x--;
  return x;
}

/** Normalize angle into [0, 3599]. */
export function normalizeAngle(angle: number): number {
  const a = Math.round(angle) % 3600;
  return a < 0 ? a + 3600 : a;
}

interface Bar {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thick: number;
}

/** A mover's bars at a clock tick, in micro-units. */
function barsInt(m: Mover, tick: number): Bar[] {
  const at = ((tick % m.periodTicks) + m.periodTicks) % m.periodTicks;
  const turn = Math.floor((at * 3600) / m.periodTicks);
  if (m.kind === 'slide') {
    // Half a cosine each way, so the gate slows into each end.
    const t = TRIG - COS_Q[turn]!;
    const cx = Math.round(m.x1 * U + ((m.x2 - m.x1) * U * t) / (2 * TRIG));
    const cy = Math.round(m.y1 * U + ((m.y2 - m.y1) * U * t) / (2 * TRIG));
    const [hx, hy] = m.axis === 'h' ? [m.halfLen * U, 0] : [0, m.halfLen * U];
    return [{ x1: cx - hx, y1: cy - hy, x2: cx + hx, y2: cy + hy, thick: m.thick * U }];
  }
  return [0, 900].map((quarter) => {
    const a = normalizeAngle((m.reverse ? -turn : turn) + quarter);
    const dx = Math.round((m.arm * U * COS_Q[a]!) / TRIG);
    const dy = Math.round((m.arm * U * SIN_Q[a]!) / TRIG);
    const [x, y] = [m.x * U, m.y * U];
    return { x1: x - dx, y1: y - dy, x2: x + dx, y2: y + dy, thick: m.thick * U };
  });
}

/** A mover's bars at a clock tick, in course units. */
export const moverBars = (m: Mover, tick: number): WallSeg[] =>
  barsInt(m, tick).map((b) => ({
    x1: b.x1 / U,
    y1: b.y1 / U,
    x2: b.x2 / U,
    y2: b.y2 / U,
    thick: b.thick / U,
  }));

export interface PuttInput {
  fromX: number;
  fromY: number;
  angle: number;
  power: number;
  /** The clock tick the ball was struck at, which places the moving obstacles. */
  tick?: number;
}

export interface PuttResult {
  endX: number;
  endY: number;
  sunk: boolean;
  water: boolean;
  ticks: number;
  /** Where the ball was at every tick, in course units (empty unless asked for). */
  path: Point[];
}

interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

const speedOf = (s: Body) => isqrt(s.vx * s.vx + s.vy * s.vy);
function scaleTo(s: Body, speed: number, target: number) {
  if (speed <= 0 || target <= 0) {
    s.vx = s.vy = 0;
    return;
  }
  s.vx = Math.round((s.vx * target) / speed);
  s.vy = Math.round((s.vy * target) / speed);
}

/** Reflect in the surface frame. Damping both axes equally preserves the bank angle. */
function bounce(s: Body, dx: number, dy: number, r: number, kick = false, wx = 0, wy = 0) {
  const d2 = dx * dx + dy * dy;
  if (d2 >= r * r) return false;
  const d = isqrt(d2);
  if (!d) {
    dx = 0;
    dy = 1;
  }
  const len = d || 1;
  s.x += Math.round((dx * (r - d + 1)) / len);
  s.y += Math.round((dy * (r - d + 1)) / len);
  const vx = s.vx - wx,
    vy = s.vy - wy;
  const normal = Math.round((vx * dx + vy * dy) / len);
  if (normal >= 0) return false;
  const impulse = 2 * normal - (kick ? 260 * U : 0);
  s.vx = wx + Math.round(((vx - Math.round((impulse * dx) / len)) * 89) / 100);
  s.vy = wy + Math.round(((vy - Math.round((impulse * dy) / len)) * 89) / 100);
  return true;
}

function collide(s: Body, w: Bar, was?: Bar) {
  const r = BALL_RI + w.thick;
  if (
    s.x < Math.min(w.x1, w.x2) - r ||
    s.x > Math.max(w.x1, w.x2) + r ||
    s.y < Math.min(w.y1, w.y2) - r ||
    s.y > Math.max(w.y1, w.y2) + r
  )
    return false;
  const dx = w.x2 - w.x1,
    dy = w.y2 - w.y1;
  const len2 = dx * dx + dy * dy;
  const dot = (s.x - w.x1) * dx + (s.y - w.y1) * dy;
  // Quantize the projection before multiplying by a long segment.
  const t = dot <= 0 ? 0 : dot >= len2 ? 1000000 : Math.round((dot / len2) * 1000000);
  const along = (delta: number) => Math.round((delta * t) / 1000000);
  const wx = was ? (w.x1 - was.x1 + along(dx - was.x2 + was.x1)) * TICKS_PER_SEC : 0;
  const wy = was ? (w.y1 - was.y1 + along(dy - was.y2 + was.y1)) * TICKS_PER_SEC : 0;
  return bounce(s, s.x - w.x1 - along(dx), s.y - w.y1 - along(dy), r, false, wx, wy);
}
const covers = (area: Rect, x: number, y: number) =>
  x >= area.x * U && x <= (area.x + area.w) * U && y >= area.y * U && y <= (area.y + area.h) * U;
function wet(h: HoleDef, x: number, y: number) {
  for (const a of h.water) if (covers(a, x, y)) return true;
  for (const c of h.waterCircles)
    if ((x - c.x * U) ** 2 + (y - c.y * U) ** 2 <= (c.r * U) ** 2) return true;
  return false;
}

/** Old rounds keep their score and order. Reject lies in newly solid scenery as well. */
export function safeLie(h: HoleDef, p: Point) {
  const { x, y } = p;
  if (!inside(h, x, y) || wet(h, x * U, y * U)) return false;
  for (const b of h.bumpers)
    if ((x - b.x) ** 2 + (y - b.y) ** 2 < (b.r + BALL_R - 1) ** 2) return false;
  for (const w of h.walls) {
    const dx = w.x2 - w.x1,
      dy = w.y2 - w.y1;
    const t = Math.max(0, Math.min(1, ((x - w.x1) * dx + (y - w.y1) * dy) / (dx * dx + dy * dy)));
    if ((x - w.x1 - t * dx) ** 2 + (y - w.y1 - t * dy) ** 2 < (w.thick + BALL_R - 1) ** 2)
      return false;
  }
  return true;
}

// A passive slope steers and changes rolling resistance. Even downhill it cannot add energy.
function roll(s: Body, h: HoleDef, dx: number, dy: number, d: number) {
  const before = speedOf(s);
  let powered = false;
  let drag = 375 + Math.round((before * 46) / (100 * HZ));
  for (const patch of h.ice) if (covers(patch, s.x, s.y)) drag = Math.round(drag / 5);
  for (const bed of h.rough) if (covers(bed, s.x, s.y)) drag *= 4;
  for (const a of h.slopes) {
    if (!covers(a, s.x, s.y)) continue;
    if (a.boost) {
      if (s.vx * a.ax + s.vy * a.ay <= 0) continue;
      powered = true;
    }
    s.vx += Math.round((a.ax * U) / HZ);
    s.vy += Math.round((a.ay * U) / HZ);
  }
  if (d > 0 && ((h.bowl && d <= h.bowl * U) || d <= CUP_RI)) {
    const pull = d <= CUP_RI ? 6400 : 1100;
    s.vx += Math.round((dx * pull) / d);
    s.vy += Math.round((dy * pull) / d);
  }
  const speed = speedOf(s);
  const limit = powered ? MAX_SPEED : before - Math.round(drag / 5);
  scaleTo(s, speed, Math.min(limit, speed - drag, MAX_SPEED));
  return powered;
}

/** Optional substep diagnostics use the same integer state as the live simulation. */
type Observe = (
  x: number,
  y: number,
  vx: number,
  vy: number,
  powered: boolean,
  pipe: boolean,
) => void;
export function simulatePutt(
  hole: HoleDef,
  input: PuttInput,
  recordPath = true,
  observe?: Observe,
): PuttResult {
  const angle = normalizeAngle(input.angle);
  const speed = launchSpeed(Math.max(POWER_MIN, Math.min(POWER_MAX, Math.round(input.power))));
  const s: Body = {
    x: Math.round(input.fromX * U),
    y: Math.round(input.fromY * U),
    vx: Math.round((speed * COS_Q[angle]!) / TRIG),
    vy: Math.round((speed * SIN_Q[angle]!) / TRIG),
  };
  const walls = hole.walls.map((w) => ({
    x1: w.x1 * U,
    y1: w.y1 * U,
    x2: w.x2 * U,
    y2: w.y2 * U,
    thick: w.thick * U,
  }));
  const path: Point[] = [];
  const sample = () => {
    if (recordPath) path.push({ x: Math.round(s.x / 100) / 10, y: Math.round(s.y / 100) / 10 });
  };
  sample();
  observe?.(s.x, s.y, s.vx, s.vy, false, false);
  const struck = input.tick ?? 0;
  const { movers, pipe, cup } = hole;
  let bars = movers.flatMap((m) => barsInt(m, struck));
  let water = false,
    sunk = false,
    ticks = 0;
  for (let tick = 1; tick <= MAX_TICKS; tick++) {
    ticks = tick;
    const previous = bars;
    if (movers.length) bars = movers.flatMap((m) => barsInt(m, struck + tick));
    for (let i = 0; i < SUBSTEPS; i++) {
      s.x += Math.round(s.vx / HZ);
      s.y += Math.round(s.vy / HZ);
      let powered = false;
      for (let j = 0; j < bars.length; j++) if (collide(s, bars[j]!, previous[j])) powered = true;
      for (const b of hole.bumpers) {
        const kick = hole.place === 'Pier';
        if (bounce(s, s.x - b.x * U, s.y - b.y * U, (b.r + BALL_R) * U, kick) && kick)
          powered = true;
      }
      // Solve both faces of a corner before advancing again.
      for (let pass = 0; pass < 3; pass++) {
        let hit = false;
        for (const w of walls) if (collide(s, w)) hit = true;
        if (!hit) break;
      }
      const transit =
        !!pipe &&
        (s.x - pipe.entry.x * U) ** 2 + (s.y - pipe.entry.y * U) ** 2 <= (PIPE_R * U) ** 2;
      if (pipe && transit) {
        s.x = pipe.exit.x * U;
        s.y = pipe.exit.y * U;
        s.vy = -Math.round((speedOf(s) * 72) / 100);
        s.vx = 0;
      }
      const dx = cup.x * U - s.x,
        dy = cup.y * U - s.y;
      const d = isqrt(dx * dx + dy * dy);
      powered = roll(s, hole, dx, dy, d) || powered;
      observe?.(s.x, s.y, s.vx, s.vy, powered, transit);
      if (wet(hole, s.x, s.y)) {
        water = true;
        break;
      }
      if (d <= CUP_RI + 6 * U) {
        const v = speedOf(s);
        if (v < 100 * U || (d <= CUP_RI && v <= 440 * U) || (d <= 12 * U && v <= 765 * U)) {
          sunk = true;
          s.x = cup.x * U;
          s.y = cup.y * U;
          break;
        }
      }
    }
    sample();
    if (water || sunk || (!s.vx && !s.vy)) break;
  }
  // Never round a dry resting position into water on the next turn.
  let endX = Math.round(s.x / U),
    endY = Math.round(s.y / U);
  if (!water && wet(hole, endX * U, endY * U)) {
    let nearest = Infinity;
    const x0 = endX,
      y0 = endY;
    for (let x = x0 - 1; x <= x0 + 1; x++)
      for (let y = y0 - 1; y <= y0 + 1; y++) {
        const dist = (x * U - s.x) ** 2 + (y * U - s.y) ** 2;
        if (dist < nearest && safeLie(hole, { x, y })) {
          nearest = dist;
          endX = x;
          endY = y;
        }
      }
  }
  return {
    endX: water ? input.fromX : endX,
    endY: water ? input.fromY : endY,
    sunk,
    water,
    ticks,
    path,
  };
}
