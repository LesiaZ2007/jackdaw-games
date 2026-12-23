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
  PLAY_MAX_X,
  PLAY_MAX_Y,
  PLAY_MIN_X,
  PLAY_MIN_Y,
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
const MIN_XI = PLAY_MIN_X * U + BALL_RI;
const MAX_XI = PLAY_MAX_X * U - BALL_RI;
const MIN_YI = PLAY_MIN_Y * U + BALL_RI;
const MAX_YI = PLAY_MAX_Y * U - BALL_RI;

/** Rolling to a stop: a steady drag plus one that grows with speed, so the ball eases out. */
const GREEN_DRAG = (140 * U) / (TICKS_PER_SEC * SUBSTEPS);
const ROUGH_DRAG = (560 * U) / (TICKS_PER_SEC * SUBSTEPS);
const SPEED_DRAG = 0.72 / (TICKS_PER_SEC * SUBSTEPS);
const ROUGH_SPEED_DRAG = 2.2 / (TICKS_PER_SEC * SUBSTEPS);
const RESTITUTION_PCT = 72;
const BUMPER_RESTITUTION_PCT = 80;
/** What a glancing knock keeps of its speed along the wall. */
const SLIDE_PCT = 96;

/** The cup takes a slow ball anywhere and a quicker one only near the middle. */
const SINK_SPEED = 400 * U;
const SINK_SPEED_MIDDLE = 700 * U;
/** Its edge pulls: a fast ball bends or spins out, one dying on the lip tips in. */
const CUP_PULL = (3400 * U) / (TICKS_PER_SEC * SUBSTEPS);
const LIP_PULL = (420 * U) / (TICKS_PER_SEC * SUBSTEPS);
const LIP_RI = CUP_RI + 7 * U;
const LIP_SPEED = 260 * U;

/** Launch speed in micro-units/s: gentle at the low end, where short putts need the finesse. */
const launchSpeed = (power: number) => Math.round((80 + 4.6 * power + 0.066 * power * power) * U);

/** How far a putt rolls on open green, in course units. */
export function rollDistance(power: number): number {
  const v = launchSpeed(power) / U;
  return v / 0.72 - (140 / 0.72 ** 2) * Math.log(1 + (0.72 * v) / 140);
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

/**
 * Push the ball out along the normal (dx, dy) and bounce it. The bounce is taken against the
 * surface's own speed (wx, wy), so a moving gate knocks the ball on and a retreating one gives.
 */
function bounce(
  s: Body,
  dx: number,
  dy: number,
  minDist: number,
  restPct: number,
  wx = 0,
  wy = 0,
): void {
  const distSq = dx * dx + dy * dy;
  if (distSq >= minDist * minDist) return;
  const dist = isqrt(distSq);
  const nx = dist ? dx / dist : 0;
  const ny = dist ? dy / dist : 1;
  s.x += Math.round(nx * (minDist - dist));
  s.y += Math.round(ny * (minDist - dist));
  const rx = s.vx - wx;
  const ry = s.vy - wy;
  const vn = rx * nx + ry * ny;
  if (vn >= 0) return;
  const tx = rx - vn * nx;
  const ty = ry - vn * ny;
  s.vx = Math.round(wx + (tx * SLIDE_PCT) / 100 - (vn * nx * restPct) / 100);
  s.vy = Math.round(wy + (ty * SLIDE_PCT) / 100 - (vn * ny * restPct) / 100);
}

/** Against a capsule: a segment with round ends. `was` is where a moving one stood a tick ago. */
function collideBar(s: Body, w: Bar, restPct: number, was?: Bar): void {
  const sdx = w.x2 - w.x1;
  const sdy = w.y2 - w.y1;
  const lenSq = sdx * sdx + sdy * sdy;
  const dot = (s.x - w.x1) * sdx + (s.y - w.y1) * sdy;
  const t = lenSq === 0 || dot <= 0 ? 0 : dot >= lenSq ? 1 : dot / lenSq;
  const dx = s.x - (w.x1 + sdx * t);
  const dy = s.y - (w.y1 + sdy * t);
  let wx = 0;
  let wy = 0;
  if (was) {
    wx = ((w.x1 - was.x1) * (1 - t) + (w.x2 - was.x2) * t) * TICKS_PER_SEC;
    wy = ((w.y1 - was.y1) * (1 - t) + (w.y2 - was.y2) * t) * TICKS_PER_SEC;
  }
  bounce(s, dx, dy, BALL_RI + w.thick, restPct, wx, wy);
}

/**
 * Run one deterministic putt simulation on `hole`.
 * Returns exact integer-rounded resting coordinates (in course units), whether it
 * sank or splashed into water, and a sampled trajectory path for animation.
 */
export function simulatePutt(hole: HoleDef, input: PuttInput, recordPath = true): PuttResult {
  const angle = normalizeAngle(input.angle);
  const power = Math.max(POWER_MIN, Math.min(POWER_MAX, Math.round(input.power)));
  const startSpeed = launchSpeed(power);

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
  const subDenom = TICKS_PER_SEC * SUBSTEPS;

  const here = (): Point => ({
    x: Math.round(state.x / 100) / 10,
    y: Math.round(state.y / 100) / 10,
  });
  const path: Point[] = recordPath ? [here()] : [];
  const movers = hole.movers ?? [];
  const struck = input.tick ?? 0;
  let bars = movers.map((m) => barsInt(m, struck));
  // Where the ball was a quarter second ago: a ball going nowhere is at rest, even on a slope.
  let [restX, restY] = [state.x, state.y];

  let sunk = false;
  let water = false;
  let finalTick = 0;

  for (let tick = 1; tick <= MAX_TICKS; tick++) {
    finalTick = tick;
    const before = bars;
    bars = movers.map((m) => barsInt(m, struck + tick));

    for (let sub = 0; sub < SUBSTEPS; sub++) {
      // 1. Advance position.
      state.x += Math.round(state.vx / subDenom);
      state.y += Math.round(state.vy / subDenom);

      // 2. Walls, trees and stones, then whatever is moving.
      for (const w of walls) collideBar(state, w, RESTITUTION_PCT);
      for (const b of bumpers) {
        bounce(state, state.x - b.x, state.y - b.y, BALL_RI + b.r, BUMPER_RESTITUTION_PCT);
      }
      bars.forEach((set, i) =>
        set.forEach((bar, j) => collideBar(state, bar, RESTITUTION_PCT, before[i]![j])),
      );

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
      for (const s of slopes) {
        if (state.x >= s.x1 && state.x <= s.x2 && state.y >= s.y1 && state.y <= s.y2) {
          state.vx += s.axSub;
          state.vy += s.aySub;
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
      const speed = isqrt(state.vx * state.vx + state.vy * state.vy);
      const decel = inRough
        ? ROUGH_DRAG + speed * ROUGH_SPEED_DRAG
        : GREEN_DRAG + speed * SPEED_DRAG;
      const keep = speed <= decel ? 0 : (speed - decel) / speed;
      state.vx = Math.round(state.vx * keep);
      state.vy = Math.round(state.vy * keep);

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

      // 8. The cup: in, or tugged at by its edge.
      const cdx = cupX - state.x;
      const cdy = cupY - state.y;
      const away = isqrt(cdx * cdx + cdy * cdy);
      if (away <= CUP_RI) {
        if (speed <= SINK_SPEED || (away <= CUP_RI * 0.45 && speed <= SINK_SPEED_MIDDLE)) {
          sunk = true;
          state.x = cupX;
          state.y = cupY;
          break;
        }
        state.vx += Math.round((cdx * CUP_PULL) / Math.max(1, away));
        state.vy += Math.round((cdy * CUP_PULL) / Math.max(1, away));
      } else if (away <= LIP_RI && speed <= LIP_SPEED) {
        state.vx += Math.round((cdx * LIP_PULL) / away);
        state.vy += Math.round((cdy * LIP_PULL) / away);
      }
    }

    if (recordPath) path.push(here());
    if (water || sunk) break;
    if (state.vx === 0 && state.vy === 0) break;
    if (tick % 30 === 0) {
      if (Math.abs(state.x - restX) < U && Math.abs(state.y - restY) < U) break;
      [restX, restY] = [state.x, state.y];
    }
  }

  // Water: +1 penalty stroke and back to where you putted from.
  const endX = water ? Math.round(input.fromX) : Math.round(state.x / U);
  const endY = water ? Math.round(input.fromY) : Math.round(state.y / U);

  return { endX, endY, sunk, water, ticks: finalTick, path };
}
