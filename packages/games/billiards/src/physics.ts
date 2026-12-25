/**
 * The table and its balls. Only + - * / and Math.sqrt are used, which every engine rounds the
 * same way, so the server and every screen work out exactly the same shot from the same start.
 * One unit is about a millimetre. The table lies across: x runs along it, y over it.
 */

export const W = 1800;
export const H = 1000;
export const R = 34;
export const HEAD_X = 450;
export const FOOT_X = 1290;
export const STEPS_PER_SEC = 480;
export const TURN = 100_000;
export const POWER_MAX = 1000;
export const SPIN_MAX = 100;

const DT = 1 / STEPS_PER_SEC;
const SLIDE = 1700;
const ROLL = 150;
const SIDE_FADE = 900;
const BALL_E = 0.97;
const RAIL_E = 0.78;
const RAIL_GRIP = 0.25;
/** No shot runs longer than this. */
const MAX_STEPS = STEPS_PER_SEC * 24;

/** Where a ball rests, in hundredths of a unit, or null once it's down. */
export type Spot = [number, number] | null;

export interface Shot {
  /** Direction in 1/100000 of a turn, clockwise on the table as drawn. */
  angle: number;
  /** 1..1000 */
  power: number;
  /** Where the tip strikes, -100..100: right, and above the middle. */
  sx: number;
  sy: number;
}

export interface Pocket {
  x: number;
  y: number;
  r: number;
}

export const POCKETS: Pocket[] = [
  { x: -14, y: -14, r: 52 },
  { x: W / 2, y: -22, r: 46 },
  { x: W + 14, y: -14, r: 52 },
  { x: W + 14, y: H + 14, r: 52 },
  { x: W / 2, y: H + 22, r: 46 },
  { x: -14, y: H + 14, r: 52 },
];

interface Wall {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  /** Unit normal into the table. */
  nx: number;
  ny: number;
  len: number;
}

export const CORNER = 102;
export const SIDE = 72;

/** Each cushion as the four corners of its cloth: the two noses, then where its cut ends meet the wood. */
export const CUSHIONS: [number, number][][] = [
  [
    [CORNER, 0],
    [W / 2 - SIDE, 0],
    [W / 2 - SIDE + 18, -46],
    [CORNER - 44, -46],
  ],
  [
    [W / 2 + SIDE, 0],
    [W - CORNER, 0],
    [W - CORNER + 44, -46],
    [W / 2 + SIDE - 18, -46],
  ],
  [
    [W, CORNER],
    [W, H - CORNER],
    [W + 46, H - CORNER + 44],
    [W + 46, CORNER - 44],
  ],
  [
    [W - CORNER, H],
    [W / 2 + SIDE, H],
    [W / 2 + SIDE - 18, H + 46],
    [W - CORNER + 44, H + 46],
  ],
  [
    [W / 2 - SIDE, H],
    [CORNER, H],
    [CORNER - 44, H + 46],
    [W / 2 - SIDE + 18, H + 46],
  ],
  [
    [0, H - CORNER],
    [0, CORNER],
    [-46, CORNER - 44],
    [-46, H - CORNER + 44],
  ],
];

function wall([ax, ay]: [number, number], [bx, by]: [number, number]): Wall {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.sqrt(dx * dx + dy * dy);
  return { ax, ay, bx, by, nx: -dy / len, ny: dx / len, len };
}

const WALLS: Wall[] = CUSHIONS.flatMap(([a, b, c, d]) => [
  wall(d!, a!),
  wall(a!, b!),
  wall(b!, c!),
]);

/** Sine and cosine of an angle in 1/100000 turns, by series, the same on every machine. */
export function direction(angle: number): [number, number] {
  let a = angle % TURN;
  if (a < 0) a += TURN;
  const quarter = Math.floor((a * 4) / TURN);
  const x = ((a - (quarter * TURN) / 4) / TURN) * 6.283185307179586;
  const x2 = x * x;
  const sin =
    x *
    (1 -
      (x2 / 6) *
        (1 -
          (x2 / 20) *
            (1 -
              (x2 / 42) * (1 - (x2 / 72) * (1 - (x2 / 110) * (1 - (x2 / 156) * (1 - x2 / 210)))))));
  const cos =
    1 -
    (x2 / 2) *
      (1 -
        (x2 / 12) *
          (1 - (x2 / 30) * (1 - (x2 / 56) * (1 - (x2 / 90) * (1 - (x2 / 132) * (1 - x2 / 182))))));
  if (quarter === 0) return [cos, sin];
  if (quarter === 1) return [-sin, cos];
  if (quarter === 2) return [-cos, -sin];
  return [sin, -cos];
}

export function angleOf(dx: number, dy: number): number {
  const a = Math.round((Math.atan2(dy, dx) / (2 * Math.PI)) * TURN);
  return ((a % TURN) + TURN) % TURN;
}

export const speedOf = (power: number) => {
  const q = power / POWER_MAX;
  return 160 + 2000 * q + 6600 * q * q;
};

export interface Ball {
  n: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** How fast its roll alone would carry it. Equal to its speed once it stops skidding. */
  rx: number;
  ry: number;
  /** Side spin, as the speed of its edge. */
  s: number;
  on: boolean;
  moving: boolean;
}

export type SimEvent =
  | { kind: 'ball'; a: number; b: number; hard: number; step: number }
  | { kind: 'rail'; a: number; hard: number; step: number }
  | { kind: 'pot'; a: number; pocket: number; step: number };

/** A shot in motion. `step` moves it on 1/480 of a second. */
export class Sim {
  balls: Ball[];
  steps = 0;
  /** What happened in the last step. */
  events: SimEvent[] = [];
  firstHit: number | null = null;
  /** A ball met a cushion after the cue ball met a ball. */
  railAfter = false;
  potted: { n: number; pocket: number }[] = [];

  constructor(spots: readonly Spot[], shot: Shot) {
    this.balls = spots.map((p, n) => ({
      n,
      x: p ? p[0] / 100 : 0,
      y: p ? p[1] / 100 : 0,
      vx: 0,
      vy: 0,
      rx: 0,
      ry: 0,
      s: 0,
      on: !!p,
      moving: false,
    }));
    const cue = this.balls[0]!;
    const [dx, dy] = direction(shot.angle);
    const v = speedOf(shot.power);
    const follow = (shot.sy / SPIN_MAX) * 1.15 * v;
    cue.vx = dx * v;
    cue.vy = dy * v;
    cue.rx = dx * follow;
    cue.ry = dy * follow;
    cue.s = (-shot.sx / SPIN_MAX) * 0.95 * v;
    cue.moving = cue.on;
  }

  get done() {
    return this.steps >= MAX_STEPS || !this.balls.some((b) => b.moving);
  }

  step() {
    this.events = [];
    this.steps++;
    const live = this.balls.filter((b) => b.on);
    let left = DT;
    for (let guard = 0; guard < 160 && left > 0; guard++) {
      let t = left;
      let a: Ball | null = null;
      let b: Ball | null = null;
      let nx = 0;
      let ny = 0;
      for (let i = 0; i < live.length; i++) {
        const p = live[i]!;
        for (let j = i + 1; j < live.length; j++) {
          const q = live[j]!;
          if (!p.moving && !q.moving) continue;
          const hit = meet(p.x - q.x, p.y - q.y, p.vx - q.vx, p.vy - q.vy, 2 * R, t);
          if (hit < t) {
            t = hit;
            a = p;
            b = q;
          }
        }
        if (!p.moving) continue;
        const m = R + 16;
        if (p.x > m && p.x < W - m && p.y > m && p.y < H - m) continue;
        for (const w of WALLS) {
          const vn = p.vx * w.nx + p.vy * w.ny;
          if (vn < 0) {
            const d = (p.x - w.ax) * w.nx + (p.y - w.ay) * w.ny;
            if (d > 0) {
              const at = d > R ? (R - d) / vn : 0;
              if (at < t) {
                const along = (p.x + p.vx * at - w.ax) * w.ny - (p.y + p.vy * at - w.ay) * w.nx;
                if (along >= 0 && along <= w.len) {
                  t = at;
                  a = p;
                  b = null;
                  nx = w.nx;
                  ny = w.ny;
                }
              }
            }
          }
          const nose = meet(p.x - w.ax, p.y - w.ay, p.vx, p.vy, R, t);
          if (nose < t) {
            t = nose;
            a = p;
            b = null;
            const ox = p.x + p.vx * t - w.ax;
            const oy = p.y + p.vy * t - w.ay;
            const far = Math.sqrt(ox * ox + oy * oy) || 1;
            nx = ox / far;
            ny = oy / far;
          }
        }
      }
      for (const p of live) {
        if (p.moving) {
          p.x += p.vx * t;
          p.y += p.vy * t;
        }
      }
      left -= t;
      if (!a) break;
      if (b && this.packed(a, b, live)) this.crush(live);
      else if (b) this.knock(a, b);
      else this.bounce(a, nx, ny);
    }
    for (const p of live) {
      if (!p.moving) continue;
      rub(p);
      this.drop(p);
    }
  }

  run(): this {
    while (!this.done) this.step();
    return this;
  }

  /** Where everything rests, rounded so that every screen starts the next shot alike. */
  spots(): Spot[] {
    return this.balls.map((b) => (b.on ? [Math.round(b.x * 100), Math.round(b.y * 100)] : null));
  }

  /** A hard hit on balls that touch others: the break, mostly. */
  private packed(a: Ball, b: Ball, live: Ball[]): boolean {
    const vx = a.vx - b.vx;
    const vy = a.vy - b.vy;
    if (vx * vx + vy * vy < 250_000) return false;
    return live.some((c) => {
      if (c === a || c === b) return false;
      const near = (p: Ball) => {
        const dx = p.x - c.x;
        const dy = p.y - c.y;
        return dx * dx + dy * dy < (2 * R + 2) * (2 * R + 2);
      };
      return near(a) || near(b);
    });
  }

  /**
   * Balls that touch share a blow all at once, which one bounce at a time gets wrong: only the
   * far corners would fly. So for a few thousandths of a second they are springs.
   */
  private crush(live: Ball[]) {
    const h = 0.00002;
    let quiet = 0;
    for (let i = 0; i < 700 && quiet < 12; i++) {
      quiet++;
      for (let j = 0; j < live.length; j++) {
        const p = live[j]!;
        for (let k = j + 1; k < live.length; k++) {
          const q = live[k]!;
          const dx = q.x - p.x;
          if (dx > 2 * R || dx < -2 * R) continue;
          const dy = q.y - p.y;
          const d2 = dx * dx + dy * dy;
          if (d2 >= 4 * R * R) continue;
          const d = Math.sqrt(d2) || 1;
          const deep = 2 * R - d;
          const nx = dx / d;
          const ny = dy / d;
          const vn = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny;
          if (vn > 0) quiet = 0;
          // A little is lost on the way back out.
          const push = 1.4e7 * deep * Math.sqrt(deep) * h * (vn > 0 ? 1 : 0.9);
          p.vx -= push * nx;
          p.vy -= push * ny;
          q.vx += push * nx;
          q.vy += push * ny;
          if (!p.moving || !q.moving) {
            this.events.push({ kind: 'ball', a: p.n, b: q.n, hard: vn, step: this.steps });
          }
          p.moving = q.moving = true;
          if (this.firstHit === null && p.n === 0) this.firstHit = q.n;
        }
      }
      for (const p of live) {
        p.x += p.vx * h;
        p.y += p.vy * h;
        // Never through a cushion, should a pack stand near one.
        if ((p.x < R && p.vx < 0) || (p.x > W - R && p.vx > 0)) p.vx *= -RAIL_E;
        if ((p.y < R && p.vy < 0) || (p.y > H - R && p.vy > 0)) p.vy *= -RAIL_E;
      }
    }
  }

  private knock(a: Ball, b: Ball) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    const nx = dx / d;
    const ny = dy / d;
    const vn = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (vn <= 0) return;
    // A soft touch loses nearly all of its bounce, which lets a tight rack settle.
    const j = ((1 + (vn > 6 ? BALL_E : 0.2)) / 2) * vn;
    a.vx -= j * nx;
    a.vy -= j * ny;
    b.vx += j * nx;
    b.vy += j * ny;
    a.moving = b.moving = true;
    if (this.firstHit === null) {
      if (a.n === 0) this.firstHit = b.n;
      else if (b.n === 0) this.firstHit = a.n;
    }
    this.events.push({ kind: 'ball', a: a.n, b: b.n, hard: vn, step: this.steps });
  }

  private bounce(p: Ball, nx: number, ny: number) {
    const tx = -ny;
    const ty = nx;
    const vn = p.vx * nx + p.vy * ny;
    if (vn >= 0) return;
    let vt = p.vx * tx + p.vy * ty;
    const grab = (vt - p.s) * RAIL_GRIP;
    vt -= grab;
    p.s = (p.s + grab) * 0.7;
    const out = -vn * (vn < -20 ? RAIL_E : 0.3);
    p.vx = nx * out + tx * vt;
    p.vy = ny * out + ty * vt;
    const rn = p.rx * nx + p.ry * ny;
    const rt = p.rx * tx + p.ry * ty;
    p.rx = -rn * 0.4 * nx + rt * tx;
    p.ry = -rn * 0.4 * ny + rt * ty;
    if (this.firstHit !== null) this.railAfter = true;
    this.events.push({ kind: 'rail', a: p.n, hard: -vn, step: this.steps });
  }

  private drop(p: Ball) {
    if (p.x > R && p.x < W - R && p.y > R && p.y < H - R) return;
    let into = -1;
    for (let i = 0; i < 6; i++) {
      const k = POCKETS[i]!;
      const dx = p.x - k.x;
      const dy = p.y - k.y;
      if (dx * dx + dy * dy < k.r * k.r) into = i;
    }
    if (into < 0 && (p.x < -30 || p.x > W + 30 || p.y < -30 || p.y > H + 30)) {
      into = (p.y < H / 2 ? [0, 1, 2] : [5, 4, 3])[p.x < 600 ? 0 : p.x < 1200 ? 1 : 2]!;
    }
    if (into < 0) return;
    p.on = p.moving = false;
    this.potted.push({ n: p.n, pocket: into });
    this.events.push({ kind: 'pot', a: p.n, pocket: into, step: this.steps });
  }
}

/** When a point closing at (vx, vy) first comes within `reach`, or `limit` if it doesn't by then. */
function meet(dx: number, dy: number, vx: number, vy: number, reach: number, limit: number) {
  const b = dx * vx + dy * vy;
  if (b >= 0) return limit;
  const c = dx * dx + dy * dy - reach * reach;
  if (c <= 0) return 0;
  const a = vx * vx + vy * vy;
  // Too far to arrive in time.
  if (-b * limit < c / 2 - a * limit * limit) return limit;
  const disc = b * b - a * c;
  if (disc < 0) return limit;
  const t = c / (-b + Math.sqrt(disc));
  return t < limit ? t : limit;
}

/** The cloth: a skidding ball picks up roll, a rolling one slows down. */
function rub(p: Ball) {
  const ux = p.vx - p.rx;
  const uy = p.vy - p.ry;
  const slip = Math.sqrt(ux * ux + uy * uy);
  const bite = 3.5 * SLIDE * DT;
  if (slip > bite) {
    const f = (SLIDE * DT) / slip;
    p.vx -= ux * f;
    p.vy -= uy * f;
    p.rx += 2.5 * ux * f;
    p.ry += 2.5 * uy * f;
  } else {
    if (slip > 0) {
      p.vx -= ux / 3.5;
      p.vy -= uy / 3.5;
    }
    const v = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
    const slow = ROLL * DT;
    if (v <= slow) {
      p.vx = p.vy = p.s = 0;
      p.moving = false;
    } else {
      p.vx *= 1 - slow / v;
      p.vy *= 1 - slow / v;
    }
    p.rx = p.vx;
    p.ry = p.vy;
  }
  const fade = SIDE_FADE * DT;
  p.s = p.s > fade ? p.s - fade : p.s < -fade ? p.s + fade : 0;
}

/** How long a shot takes to play out, in ms. */
export const stepsMs = (steps: number) => Math.round((steps * 1000) / STEPS_PER_SEC);

/** Can a ball lie here (in units) without touching a cushion or another ball? */
export function freeSpot(spots: readonly Spot[], x: number, y: number, except = 0): boolean {
  if (x < R || x > W - R || y < R || y > H - R) return false;
  return spots.every((p, n) => {
    if (!p || n === except) return true;
    const dx = p[0] / 100 - x;
    const dy = p[1] / 100 - y;
    return dx * dx + dy * dy >= 4 * R * R;
  });
}

/** The first ball the cue ball meets along a straight line, for the aim guide. */
export function sight(spots: readonly Spot[], x: number, y: number, dx: number, dy: number) {
  let reach = Infinity;
  if (dx > 0) reach = Math.min(reach, (W - R - x) / dx);
  if (dx < 0) reach = Math.min(reach, (R - x) / dx);
  if (dy > 0) reach = Math.min(reach, (H - R - y) / dy);
  if (dy < 0) reach = Math.min(reach, (R - y) / dy);
  let ball: number | null = null;
  spots.forEach((p, n) => {
    if (!p || n === 0) return;
    const ox = p[0] / 100 - x;
    const oy = p[1] / 100 - y;
    const along = ox * dx + oy * dy;
    if (along <= 0) return;
    const off = ox * ox + oy * oy - along * along;
    if (off >= 4 * R * R) return;
    const at = along - Math.sqrt(4 * R * R - off);
    if (at < reach) {
      reach = Math.max(0, at);
      ball = n;
    }
  });
  return { x: x + dx * reach, y: y + dy * reach, reach, ball: ball as number | null };
}
