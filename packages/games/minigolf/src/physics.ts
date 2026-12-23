/**
 * Deterministic fixed-step putting physics shared by server and client.
 *
 * Uses integer-scaled coordinates (1 course unit = 1000 integer units) and pure
 * integer arithmetic inside the substep loop so results agree identically across
 * every browser and server runtime.
 *
 * No Math.random, no Date. Moving gate phase depends only on `stroke` and tick.
 */

import {
  BALL_R,
  CUP_R,
  PLAY_MAX_X,
  PLAY_MAX_Y,
  PLAY_MIN_X,
  PLAY_MIN_Y,
  type HoleDef,
  type MovingGate,
  type Point,
  type WallSeg,
} from './courses';

/** 1 course unit = 1000 integer micro-units. */
const U = 1000;
/** Trig table scale: cos/sin in [-10000, 10000]. */
const TRIG = 10000;

export const TICKS_PER_SEC = 120;
export const SUBSTEPS = 4;
export const MAX_TICKS = 6 * TICKS_PER_SEC; // 6 seconds max roll

/** Angle is bounded integer tenths of a degree [0, 3599]. 0 = +X, 900 = +Y, 2700 = -Y. */
export const ANGLE_MIN = 0;
export const ANGLE_MAX = 3599;
/** Power is bounded integer [1, 100]. */
export const POWER_MIN = 1;
export const POWER_MAX = 100;

const BALL_RI = BALL_R * U;
const CUP_RI = CUP_R * U;
const MIN_XI = PLAY_MIN_X * U + BALL_RI;
const MAX_XI = PLAY_MAX_X * U - BALL_RI;
const MIN_YI = PLAY_MIN_Y * U + BALL_RI;
const MAX_YI = PLAY_MAX_Y * U - BALL_RI;

/** Speed thresholds in micro-units/sec. */
const MIN_SPEED_LAUNCH = 100 * U;
const SPEED_PER_POWER = 8 * U; // power 100 => 900 u/s
const STOP_SPEED = 14 * U;
const MAX_SINK_SPEED = 450 * U;

/** Deceleration per second (micro-units/s²), divided cleanly by DT * SUBSTEPS. */
const GREEN_FRICTION_PER_SUB = Math.round((390 * U) / (TICKS_PER_SEC * SUBSTEPS)); // ~813
const ROUGH_FRICTION_PER_SUB = Math.round((1050 * U) / (TICKS_PER_SEC * SUBSTEPS)); // ~2188
const RESTITUTION_PCT = 78; // 0.78 bounce off walls
const BUMPER_RESTITUTION_PCT = 82; // 0.82 bounce off cypress / stone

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

/** Triangle-wave gate center at a given stroke and simulation tick (in course units). */
export function gateCenter(gate: MovingGate, stroke: number, tick: number): Point {
  const period = gate.periodTicks;
  // Deterministic stroke-based phase offset (never uses clock or randomness).
  const offset = (Math.abs(stroke) * 7919) % period;
  const pos = (offset + tick) % period;
  const half = period / 2;
  // Linear ping-pong in [0, 1]
  const t = pos <= half ? pos / half : (period - pos) / half;
  return {
    x: gate.x1 + (gate.x2 - gate.x1) * t,
    y: gate.y1 + (gate.y2 - gate.y1) * t,
  };
}

/** Gate bar endpoints at a given stroke and tick, in course units. */
export function gateSegment(gate: MovingGate, stroke: number, tick: number): WallSeg {
  const c = gateCenter(gate, stroke, tick);
  if (gate.axis === 'h') {
    return {
      x1: c.x - gate.halfLen,
      y1: c.y,
      x2: c.x + gate.halfLen,
      y2: c.y,
      thick: gate.thick ?? 10,
    };
  }
  return {
    x1: c.x,
    y1: c.y - gate.halfLen,
    x2: c.x,
    y2: c.y + gate.halfLen,
    thick: gate.thick ?? 10,
  };
}

/** Integer-scaled gate segment endpoints at (stroke, tick). */
function gateSegmentInt(gate: MovingGate, stroke: number, tick: number) {
  const period = gate.periodTicks;
  const offset = (Math.abs(stroke) * 7919) % period;
  const pos = (offset + tick) % period;
  const half = period >> 1;
  const num = pos <= half ? pos : period - pos;
  const cx = Math.round(gate.x1 * U + ((gate.x2 - gate.x1) * U * num) / half);
  const cy = Math.round(gate.y1 * U + ((gate.y2 - gate.y1) * U * num) / half);
  const hli = gate.halfLen * U;
  const thickI = (gate.thick ?? 10) * U;
  if (gate.axis === 'h') {
    return { x1: cx - hli, y1: cy, x2: cx + hli, y2: cy, thick: thickI };
  }
  return { x1: cx, y1: cy - hli, x2: cx, y2: cy + hli, thick: thickI };
}

export interface PuttInput {
  fromX: number;
  fromY: number;
  angle: number;
  power: number;
  /** Stroke number (1-indexed for the putt being taken) used for moving gate phase. */
  stroke: number;
}

export interface PuttResult {
  endX: number;
  endY: number;
  sunk: boolean;
  water: boolean;
  ticks: number;
  /** Optional sampled trajectory points in course units for smooth animation. */
  path: Point[];
}

/**
 * Push ball (x, y, vx, vy) out of capsule segment (x1, y1)-(x2, y2) with half-thickness `thick`
 * and reflect velocity with integer arithmetic.
 */
function collideSegment(
  state: { x: number; y: number; vx: number; vy: number },
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  thick: number,
  restPct: number,
): void {
  const sdx = x2 - x1;
  const sdy = y2 - y1;
  const lenSq = sdx * sdx + sdy * sdy;
  let px = x1;
  let py = y1;
  if (lenSq > 0) {
    // Project using scaled ratio in [0, 1024] to stay safely below MAX_SAFE_INTEGER.
    const rawDot = (state.x - x1) * sdx + (state.y - y1) * sdy;
    const t = rawDot <= 0 ? 0 : rawDot >= lenSq ? 1024 : Math.round((rawDot * 1024) / lenSq);
    px = x1 + Math.round((sdx * t) / 1024);
    py = y1 + Math.round((sdy * t) / 1024);
  }
  const dx = state.x - px;
  const dy = state.y - py;
  const minDist = BALL_RI + thick;
  const distSq = dx * dx + dy * dy;
  if (distSq >= minDist * minDist || distSq === 0) {
    if (distSq === 0) {
      // Degenerate center overlap: push vertically off segment.
      state.y += minDist;
      state.vy = Math.abs(state.vy);
    }
    return;
  }
  const dist = isqrt(distSq);
  if (dist === 0) return;

  // Normal scaled by 10000.
  const nx = Math.round((dx * 10000) / dist);
  const ny = Math.round((dy * 10000) / dist);
  const overlap = minDist - dist;
  state.x += Math.round((nx * overlap) / 10000);
  state.y += Math.round((ny * overlap) / 10000);

  const vn = Math.round((state.vx * nx + state.vy * ny) / 10000);
  if (vn < 0) {
    const impulse = Math.round(((100 + restPct) * vn) / 100);
    state.vx -= Math.round((impulse * nx) / 10000);
    state.vy -= Math.round((impulse * ny) / 10000);
  }
}

function collideCircle(
  state: { x: number; y: number; vx: number; vy: number },
  cx: number,
  cy: number,
  cr: number,
  restPct: number,
): void {
  const dx = state.x - cx;
  const dy = state.y - cy;
  const minDist = BALL_RI + cr;
  const distSq = dx * dx + dy * dy;
  if (distSq >= minDist * minDist || distSq === 0) return;
  const dist = isqrt(distSq);
  if (dist === 0) return;

  const nx = Math.round((dx * 10000) / dist);
  const ny = Math.round((dy * 10000) / dist);
  const overlap = minDist - dist;
  state.x += Math.round((nx * overlap) / 10000);
  state.y += Math.round((ny * overlap) / 10000);

  const vn = Math.round((state.vx * nx + state.vy * ny) / 10000);
  if (vn < 0) {
    const impulse = Math.round(((100 + restPct) * vn) / 100);
    state.vx -= Math.round((impulse * nx) / 10000);
    state.vy -= Math.round((impulse * ny) / 10000);
  }
}

/**
 * Run one deterministic putt simulation on `hole`.
 * Returns exact integer-rounded resting coordinates (in course units), whether it
 * sank or splashed into water, and a sampled trajectory path for animation.
 */
export function simulatePutt(hole: HoleDef, input: PuttInput, recordPath = true): PuttResult {
  const angle = normalizeAngle(input.angle);
  const power = Math.max(POWER_MIN, Math.min(POWER_MAX, Math.round(input.power)));
  const startSpeed = MIN_SPEED_LAUNCH + power * SPEED_PER_POWER;

  const state = {
    x: Math.round(input.fromX * U),
    y: Math.round(input.fromY * U),
    vx: Math.round((startSpeed * COS_Q[angle]!) / TRIG),
    vy: Math.round((startSpeed * SIN_Q[angle]!) / TRIG),
  };

  // Pre-scale hole geometry once for speed.
  const walls = hole.walls.map((w) => ({
    x1: w.x1 * U,
    y1: w.y1 * U,
    x2: w.x2 * U,
    y2: w.y2 * U,
    thick: (w.thick ?? 8) * U,
  }));
  const bumpers = hole.bumpers.map((b) => ({ x: b.x * U, y: b.y * U, r: b.r * U }));
  const waters = hole.water.map((w) => ({
    x1: w.x * U,
    y1: w.y * U,
    x2: (w.x + w.w) * U,
    y2: (w.y + w.h) * U,
  }));
  const waterCircles = hole.waterCircles.map((c) => ({
    x: c.x * U,
    y: c.y * U,
    rSq: c.r * U * (c.r * U),
  }));
  const roughs = hole.rough.map((r) => ({
    x1: r.x * U,
    y1: r.y * U,
    x2: (r.x + r.w) * U,
    y2: (r.y + r.h) * U,
  }));
  const slopes = hole.slopes.map((s) => ({
    x1: s.x * U,
    y1: s.y * U,
    x2: (s.x + s.w) * U,
    y2: (s.y + s.h) * U,
    axSub: Math.round((s.ax * U) / (TICKS_PER_SEC * SUBSTEPS)),
    aySub: Math.round((s.ay * U) / (TICKS_PER_SEC * SUBSTEPS)),
  }));

  const cupX = hole.cup.x * U;
  const cupY = hole.cup.y * U;
  const cupRSq = CUP_RI * CUP_RI;
  const subDenom = TICKS_PER_SEC * SUBSTEPS;

  const path: Point[] = recordPath
    ? [{ x: Math.round(state.x / U), y: Math.round(state.y / U) }]
    : [];

  let sunk = false;
  let water = false;
  let finalTick = 0;

  for (let tick = 1; tick <= MAX_TICKS; tick++) {
    finalTick = tick;
    const gateInt = hole.gate ? gateSegmentInt(hole.gate, input.stroke, tick) : null;

    for (let sub = 0; sub < SUBSTEPS; sub++) {
      // 1. Advance position.
      state.x += Math.round(state.vx / subDenom);
      state.y += Math.round(state.vy / subDenom);

      // 2. Static walls & moving gate.
      for (const w of walls) {
        collideSegment(state, w.x1, w.y1, w.x2, w.y2, w.thick, RESTITUTION_PCT);
      }
      if (gateInt) {
        collideSegment(
          state,
          gateInt.x1,
          gateInt.y1,
          gateInt.x2,
          gateInt.y2,
          gateInt.thick,
          RESTITUTION_PCT,
        );
      }

      // 3. Circular bumpers (cypress trunks, fountain stones).
      for (const b of bumpers) {
        collideCircle(state, b.x, b.y, b.r, BUMPER_RESTITUTION_PCT);
      }

      // 4. Outer carpet border clamp + bounce (guarantees ball never escapes).
      if (state.x < MIN_XI) {
        state.x = MIN_XI;
        if (state.vx < 0) state.vx = Math.round((-state.vx * RESTITUTION_PCT) / 100);
      } else if (state.x > MAX_XI) {
        state.x = MAX_XI;
        if (state.vx > 0) state.vx = Math.round((-state.vx * RESTITUTION_PCT) / 100);
      }
      if (state.y < MIN_YI) {
        state.y = MIN_YI;
        if (state.vy < 0) state.vy = Math.round((-state.vy * RESTITUTION_PCT) / 100);
      } else if (state.y > MAX_YI) {
        state.y = MAX_YI;
        if (state.vy > 0) state.vy = Math.round((-state.vy * RESTITUTION_PCT) / 100);
      }

      // 5. Slopes (terrace acceleration).
      let inSlope = false;
      for (const s of slopes) {
        if (state.x >= s.x1 && state.x <= s.x2 && state.y >= s.y1 && state.y <= s.y2) {
          state.vx += s.axSub;
          state.vy += s.aySub;
          inSlope = true;
        }
      }

      // 6. Friction (flower bed rough vs woven green).
      let inRough = false;
      for (const r of roughs) {
        if (state.x >= r.x1 && state.x <= r.x2 && state.y >= r.y1 && state.y <= r.y2) {
          inRough = true;
          break;
        }
      }
      const speedSq = state.vx * state.vx + state.vy * state.vy;
      const speed = isqrt(speedSq);
      const decel = inRough ? ROUGH_FRICTION_PER_SUB : GREEN_FRICTION_PER_SUB;
      if (speed <= decel) {
        state.vx = 0;
        state.vy = 0;
      } else {
        const nextSpeed = speed - decel;
        state.vx = Math.round((state.vx * nextSpeed) / speed);
        state.vy = Math.round((state.vy * nextSpeed) / speed);
      }

      // 7. Water hazard check (ball center inside channel/pool).
      for (const w of waters) {
        if (state.x >= w.x1 && state.x <= w.x2 && state.y >= w.y1 && state.y <= w.y2) {
          water = true;
          break;
        }
      }
      if (!water) {
        for (const c of waterCircles) {
          const dx = state.x - c.x;
          const dy = state.y - c.y;
          if (dx * dx + dy * dy <= c.rSq) {
            water = true;
            break;
          }
        }
      }
      if (water) break;

      // 8. Cup check (sinks if ball center inside star medallion and not blasting over).
      const cdx = state.x - cupX;
      const cdy = state.y - cupY;
      if (cdx * cdx + cdy * cdy <= cupRSq && speed <= MAX_SINK_SPEED) {
        sunk = true;
        state.x = cupX;
        state.y = cupY;
        state.vx = 0;
        state.vy = 0;
        break;
      }

      // 9. Rest check.
      if (!inSlope && speed <= STOP_SPEED && state.vx === 0 && state.vy === 0) {
        break;
      }
    }

    if (recordPath && (tick % 3 === 0 || sunk || water)) {
      path.push({ x: Math.round(state.x / U), y: Math.round(state.y / U) });
    }

    if (water || sunk) break;
    const endSpeedSq = state.vx * state.vx + state.vy * state.vy;
    if (endSpeedSq <= STOP_SPEED * STOP_SPEED) {
      let onSlope = false;
      for (const s of slopes) {
        if (state.x >= s.x1 && state.x <= s.x2 && state.y >= s.y1 && state.y <= s.y2) {
          onSlope = true;
          break;
        }
      }
      if (!onSlope) {
        state.vx = 0;
        state.vy = 0;
        if (recordPath) {
          path.push({ x: Math.round(state.x / U), y: Math.round(state.y / U) });
        }
        break;
      }
    }
  }

  // Water: +1 penalty stroke and back to where you putted from.
  const endX = water ? Math.round(input.fromX) : Math.round(state.x / U);
  const endY = water ? Math.round(input.fromY) : Math.round(state.y / U);

  return { endX, endY, sunk, water, ticks: finalTick, path };
}
