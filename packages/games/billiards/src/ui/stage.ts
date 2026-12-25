import {
  CORNER,
  CUSHIONS,
  direction,
  H,
  HEAD_X,
  FOOT_X,
  POCKETS,
  POWER_MAX,
  R,
  sight,
  Sim,
  STEPS_PER_SEC,
  W,
  type Shot,
  type Spot,
} from '../physics';
import { SWING_MS } from '../rules';
import { chime } from './chime';

/** The wooden frame round the cloth, in table units. The picture of it is drawn to match. */
export const EDGE = 146;
export const FULL_W = W + 2 * EDGE;
export const FULL_H = H + 2 * EDGE;

type Rgb = [number, number, number];
const IVORY: Rgb = [241, 233, 214];
const INK: Rgb = [28, 22, 20];
const RED: Rgb = [164, 38, 32];
/** 1 to 8; 9 to 15 are the same again as stripes. */
export const BALL_COLORS: Rgb[] = [
  IVORY,
  [232, 178, 44],
  [38, 74, 150],
  [190, 44, 36],
  [96, 54, 120],
  [220, 108, 34],
  [22, 92, 66],
  [116, 38, 40],
  [32, 28, 30],
];
export const ballColor = (n: number) => BALL_COLORS[n > 8 ? n - 8 : n]!;

/** An object's three axes in table space: across the number, down it, and out of its face. */
type Turn = Float64Array;

export type Guide = 'Long' | 'Medium' | 'Short';
export interface Aim {
  angle: number;
  /** 0 while only aiming. */
  power: number;
  x: number;
  y: number;
  guide: Guide;
  /** Balls that may be hit first; the ghost ball is crossed out over any other. */
  legal: readonly number[];
  /** The cue ball can be moved: 'bad' while it's held somewhere it can't stay. */
  hand: 'none' | 'free' | 'bad';
  kitchen: boolean;
}

export interface Colors {
  cloth: string;
  cushion: string;
  nose: string;
  shade: string;
  chalk: string;
  hole: string;
  font: string;
}

interface Glide {
  from: Spot[];
  to: Spot[];
  start: number;
}
interface Fall {
  n: number;
  x: number;
  y: number;
  pocket: number;
  start: number;
}
interface Replay {
  sim: Sim;
  shot: Shot;
  start: number;
  /** How far back the cue already is. */
  back: number;
  swing: number;
  struck: boolean;
  done: () => void;
}

const FALL_MS = 170;
const GLIDE_MS = 420;
const FACE = 48;

const spin = (m: Turn, kx: number, ky: number, kz: number, by: number) => {
  const c = Math.cos(by);
  const s = Math.sin(by);
  for (let i = 0; i < 9; i += 3) {
    const x = m[i]!;
    const y = m[i + 1]!;
    const z = m[i + 2]!;
    const d = (kx * x + ky * y + kz * z) * (1 - c);
    m[i] = x * c + (ky * z - kz * y) * s + kx * d;
    m[i + 1] = y * c + (kz * x - kx * z) * s + ky * d;
    m[i + 2] = z * c + (kx * y - ky * x) * s + kz * d;
  }
};

/** Draws the cloth, the balls and the aim line, and plays shots out. It only runs while something moves. */
export class Stage {
  private ctx: CanvasRenderingContext2D;
  private base: HTMLCanvasElement;
  private sprites: HTMLCanvasElement[] = [];
  private turns: Turn[] = [];
  private stale: boolean[] = [];
  private faces: Uint8ClampedArray[] = [];
  private colors: Colors | null = null;
  private raf = 0;
  /** Device pixels, and CSS pixels, to a unit. */
  private k = 0;
  private cssK = 0;
  upright = false;
  private spots: Spot[] = [];
  private glide: Glide | null = null;
  private falls: Fall[] = [];
  private replay: Replay | null = null;
  private aim: Aim | null = null;
  quiet = false;

  constructor(
    private canvas: HTMLCanvasElement,
    private cue: HTMLElement,
  ) {
    this.ctx = canvas.getContext('2d')!;
    this.base = document.createElement('canvas');
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.replay = null;
  }

  resize(cssWidth: number, upright: boolean, dpr: number) {
    const cssK = cssWidth / (upright ? FULL_H : FULL_W);
    const k = cssK * dpr;
    if (k === this.k && upright === this.upright) return;
    if (upright !== this.upright) this.turns = [];
    this.k = k;
    this.cssK = cssK;
    this.upright = upright;
    this.canvas.width = Math.round((upright ? FULL_H : FULL_W) * k);
    this.canvas.height = Math.round((upright ? FULL_W : FULL_H) * k);
    this.stale = [];
    this.paintBase();
    this.now();
  }

  setColors(c: Colors) {
    this.colors = c;
    this.faces = Array.from({ length: 16 }, (_, n) => face(n, c.font));
    this.stale = [];
    this.paintBase();
    this.now();
  }

  /** From a point on the glass to the table. */
  toTable(clientX: number, clientY: number): [number, number] {
    const r = this.canvas.getBoundingClientRect();
    const px = ((clientX - r.left) / r.width) * (this.upright ? FULL_H : FULL_W) - EDGE;
    const py = ((clientY - r.top) / r.height) * (this.upright ? FULL_W : FULL_H) - EDGE;
    return this.upright ? [W - py, px] : [px, py];
  }

  /** From the table to CSS pixels inside the canvas. */
  toCanvas(x: number, y: number): [number, number] {
    const [sx, sy] = this.at(x, y);
    return [sx * this.cssK, sy * this.cssK];
  }

  /** Units to one CSS pixel. */
  get unit() {
    return 1 / (this.cssK || 1);
  }

  private at(x: number, y: number): [number, number] {
    return this.upright ? [y + EDGE, W - x + EDGE] : [x + EDGE, y + EDGE];
  }

  get playing() {
    return this.replay !== null;
  }

  /** The table at rest. Balls that moved without a shot (a new rack, a ball put back) glide there. */
  rest(spots: Spot[], glide: boolean) {
    const from = this.spots;
    this.spots = spots;
    const moved = spots.some(
      (p, n) => p && (!from[n] || Math.abs(p[0] - from[n][0]) + Math.abs(p[1] - from[n][1]) > 100),
    );
    this.glide =
      glide && !this.quiet && from.length && moved
        ? { from, to: spots, start: performance.now() }
        : null;
    if (this.glide) this.wake();
    else this.now();
  }

  setAim(aim: Aim | null) {
    this.aim = aim;
    this.now();
  }

  /** Plays a shot from its start. `back` is how far the cue is already drawn, for the one who shot. */
  play(from: Spot[], shot: Shot, done: () => void, back = 0, skipMs = 0) {
    this.aim = null;
    this.glide = null;
    this.falls = [];
    this.spots = from;
    if (this.quiet) {
      this.spots = new Sim(from, shot).run().spots();
      this.now();
      done();
      return;
    }
    this.replay = {
      sim: new Sim(from, shot),
      shot,
      start: performance.now() - skipMs,
      back,
      swing: back ? 90 : SWING_MS,
      struck: false,
      done,
    };
    this.wake();
  }

  private now() {
    // Drawn at once, so that a drag never trails the finger by a frame.
    if (!this.raf) this.draw(performance.now());
  }

  private wake() {
    if (!this.raf) this.raf = requestAnimationFrame(this.frame);
  }

  private frame = (t: number) => {
    this.raf = 0;
    this.advance(t);
    this.draw(t);
    if (this.replay || this.glide || this.falls.length) this.wake();
  };

  private advance(t: number) {
    if (this.glide && t - this.glide.start >= GLIDE_MS) this.glide = null;
    this.falls = this.falls.filter((f) => t - f.start < FALL_MS);
    const r = this.replay;
    if (!r) return;
    const since = t - r.start - r.swing;
    if (since < 0) return;
    if (!r.struck) {
      r.struck = true;
      chime.cue(r.shot.power);
    }
    const until = (since / 1000) * STEPS_PER_SEC;
    const roll = r.sim.balls.map(() => [0, 0, 0]);
    let ball = 0;
    let rail = 0;
    let pot = false;
    while (r.sim.steps < until && !r.sim.done) {
      r.sim.step();
      for (const e of r.sim.events) {
        if (e.kind === 'ball') ball = Math.max(ball, e.hard);
        else if (e.kind === 'rail') rail = Math.max(rail, e.hard);
        else {
          pot = true;
          const b = r.sim.balls[e.a]!;
          this.falls.push({ n: e.a, x: b.x, y: b.y, pocket: e.pocket, start: t });
        }
      }
      for (const b of r.sim.balls) {
        if (!b.moving) continue;
        const q = roll[b.n]!;
        q[0]! += b.rx;
        q[1]! += b.ry;
        q[2]! += b.s;
      }
    }
    // After a long pause (a hidden tab) there is nothing worth hearing.
    if (since < 200 || r.sim.steps > until - 60) {
      if (ball > 25) chime.ball(ball);
      if (rail > 40) chime.rail(rail);
      if (pot) chime.pot();
    }
    for (const b of r.sim.balls) {
      const [x, y, s] = roll[b.n] as Rgb;
      const far = Math.sqrt(x * x + y * y);
      const m = this.turnOf(b.n);
      if (far > 0) spin(m, -y / far, x / far, 0, far / STEPS_PER_SEC / R);
      if (s) spin(m, 0, 0, 1, s / STEPS_PER_SEC / R);
      if (far || s) this.stale[b.n] = true;
    }
    this.spots = r.sim.balls.map((b) => (b.on ? [b.x * 100, b.y * 100] : null));
    if (r.sim.done && !this.falls.length) {
      this.spots = r.sim.spots();
      this.replay = null;
      r.done();
    }
  }

  private turnOf(n: number): Turn {
    let m = this.turns[n];
    if (!m) {
      m = new Float64Array(
        this.upright ? [0, 1, 0, -1, 0, 0, 0, 0, 1] : [1, 0, 0, 0, 1, 0, 0, 0, 1],
      );
      // Every ball lies its own way, its number still in sight.
      const a = n * 2.4;
      if (n) spin(m, 0, 0, 1, Math.sin(n * 5.1) * 0.6);
      spin(m, Math.cos(a), Math.sin(a), 0, n ? 0.42 : 0.7);
      this.turns[n] = m;
    }
    return m;
  }

  private paintBase() {
    const c = this.colors;
    if (!c || !this.k) return;
    const b = this.base;
    b.width = this.canvas.width;
    b.height = this.canvas.height;
    const g = b.getContext('2d')!;
    this.lay(g);
    g.fillStyle = c.cloth;
    g.fillRect(-60, -60, W + 120, H + 120);
    // The line to break from, and the spot the balls stand on.
    g.strokeStyle = c.chalk;
    g.lineWidth = Math.max(2.5, 1 / this.cssK);
    g.beginPath();
    g.moveTo(HEAD_X, 0);
    g.lineTo(HEAD_X, H);
    g.stroke();
    g.fillStyle = c.chalk;
    for (const x of [HEAD_X, FOOT_X]) {
      g.beginPath();
      g.arc(x, H / 2, 7, 0, 7);
      g.fill();
    }
    const [lx, ly] = this.shadow(11);
    const shape = (q: [number, number][], dx = 0, dy = 0) => {
      g.beginPath();
      q.forEach(([x, y], i) => (i ? g.lineTo(x + dx, y + dy) : g.moveTo(x + dx, y + dy)));
      g.closePath();
    };
    g.fillStyle = c.shade;
    for (const q of CUSHIONS) {
      shape(q, lx, ly);
      g.fill();
    }
    g.fillStyle = c.hole;
    for (const p of POCKETS) {
      g.beginPath();
      g.arc(p.x, p.y, p.r + 1, 0, 7);
      g.fill();
    }
    for (const q of CUSHIONS) {
      g.fillStyle = c.cushion;
      shape(q);
      g.fill();
      g.strokeStyle = c.nose;
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(...q[0]!);
      g.lineTo(...q[1]!);
      g.stroke();
    }
  }

  /** The light comes from the top left of the screen whichever way the table lies. */
  private shadow(by: number): [number, number] {
    return this.upright ? [-by, by * 0.7] : [by * 0.7, by];
  }

  private lay(g: CanvasRenderingContext2D) {
    const k = this.k;
    if (this.upright) g.setTransform(0, -k, k, 0, EDGE * k, (W + EDGE) * k);
    else g.setTransform(k, 0, 0, k, EDGE * k, EDGE * k);
  }

  private draw(t: number) {
    const c = this.colors;
    if (!c || !this.k) return;
    const g = this.ctx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.drawImage(this.base, 0, 0);
    this.lay(g);

    const balls = this.where(t);
    const a = this.aim;
    if (a) balls[0] = { x: a.x, y: a.y, size: a.hand === 'none' ? 1 : 1.06 };
    if (a) this.drawAim(g, a);

    const [sx, sy] = this.shadow(9);
    g.fillStyle = c.shade;
    for (const b of balls) {
      if (!b) continue;
      g.beginPath();
      g.arc(b.x + sx, b.y + sy, R * b.size, 0, 7);
      g.fill();
    }
    for (const f of this.falls) {
      const p = POCKETS[f.pocket]!;
      const q = (t - f.start) / FALL_MS;
      const s = 1 - 0.35 * q;
      this.ball(g, f.n, f.x + (p.x - f.x) * q, f.y + (p.y - f.y) * q, s, 1 - q * q);
    }
    balls.forEach((b, n) => b && this.ball(g, n, b.x, b.y, b.size, 1));
    this.moveCue(t);
  }

  private where(t: number): ({ x: number; y: number; size: number } | null)[] {
    const q = this.glide;
    const raw = q ? Math.min(1, (t - q.start) / GLIDE_MS) : 1;
    const e = 1 - (1 - raw) ** 3;
    return this.spots.map((p, n) => {
      if (!p) return null;
      const from = q ? (q.from[n] ?? null) : p;
      if (!from) return { x: p[0] / 100, y: p[1] / 100, size: 1 + (1 - e) * 0.5 };
      return {
        x: (from[0] + (p[0] - from[0]) * e) / 100,
        y: (from[1] + (p[1] - from[1]) * e) / 100,
        size: 1,
      };
    });
  }

  private ball(
    g: CanvasRenderingContext2D,
    n: number,
    x: number,
    y: number,
    size: number,
    alpha: number,
  ) {
    const r = R * this.k;
    const d = Math.ceil(r * 2) + 2;
    let s = this.sprites[n];
    if (!s) s = this.sprites[n] = document.createElement('canvas');
    if (s.width !== d || this.stale[n] !== false) {
      s.width = s.height = d;
      paintBall(s.getContext('2d')!, d, r, n, this.turnOf(n), this.upright, this.faces[n]);
      this.stale[n] = false;
    }
    const [px, py] = this.at(x, y);
    const w = d * size;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = alpha;
    g.drawImage(s, px * this.k - w / 2, py * this.k - w / 2, w, w);
    g.restore();
  }

  private drawAim(g: CanvasRenderingContext2D, a: Aim) {
    const c = this.colors!;
    const [dx, dy] = direction(a.angle);
    const line = `rgb(${IVORY.join(' ')})`;
    const thin = Math.max(4, 1.5 / this.cssK);
    if (a.kitchen && a.hand !== 'none') {
      g.fillStyle = 'rgb(241 233 214 / 0.1)';
      // Not over the pockets: they stay black holes.
      g.beginPath();
      g.moveTo(CORNER, 0);
      g.lineTo(HEAD_X, 0);
      g.lineTo(HEAD_X, H);
      g.lineTo(CORNER, H);
      g.lineTo(0, H - CORNER);
      g.lineTo(0, CORNER);
      g.fill();
    }
    if (a.hand !== 'none') {
      g.strokeStyle = a.hand === 'bad' ? `rgb(${RED.join(' ')})` : line;
      g.lineWidth = thin * 1.4;
      g.setLineDash([16, 13]);
      g.beginPath();
      g.arc(a.x, a.y, R * 1.75, 0, 7);
      g.stroke();
      g.setLineDash([]);
      if (a.hand === 'bad') return;
    }
    const hit = sight(this.spots, a.x, a.y, dx, dy);
    if (a.guide === 'Short') {
      const reach = Math.min(hit.reach, 170 + a.power * 0.5);
      g.fillStyle = line;
      const dot = Math.max(5, 1.6 / this.cssK);
      for (let at = R * 1.9; at < reach; at += 38) {
        g.beginPath();
        g.arc(a.x + dx * at, a.y + dy * at, dot, 0, 7);
        g.fill();
      }
      return;
    }
    g.strokeStyle = line;
    g.lineWidth = thin;
    g.beginPath();
    if (hit.reach > R * 2.2) {
      g.moveTo(a.x + dx * R * 1.2, a.y + dy * R * 1.2);
      g.lineTo(hit.x - dx * R, hit.y - dy * R);
    }
    g.stroke();
    g.beginPath();
    g.arc(hit.x, hit.y, R - thin / 2, 0, 7);
    g.stroke();
    if (hit.ball === null) return;
    const p = this.spots[hit.ball]!;
    if (!a.legal.includes(hit.ball)) {
      g.strokeStyle = c.hole;
      g.lineWidth = thin * 2.2;
      const x = R * 0.45;
      const cross = () => {
        g.beginPath();
        g.moveTo(hit.x - x, hit.y - x);
        g.lineTo(hit.x + x, hit.y + x);
        g.moveTo(hit.x + x, hit.y - x);
        g.lineTo(hit.x - x, hit.y + x);
        g.stroke();
      };
      cross();
      g.strokeStyle = line;
      g.lineWidth = thin;
      cross();
    }
    if (a.guide !== 'Long') return;
    // Short stubs: where each of the two balls sets off.
    const nx = (p[0] / 100 - hit.x) / (2 * R);
    const ny = (p[1] / 100 - hit.y) / (2 * R);
    const full = dx * nx + dy * ny;
    const tx = dx - full * nx;
    const ty = dy - full * ny;
    g.beginPath();
    const [bx, by] = [p[0] / 100, p[1] / 100];
    g.moveTo(bx + nx * R * 1.15, by + ny * R * 1.15);
    g.lineTo(bx + nx * (R * 1.15 + 190 * full), by + ny * (R * 1.15 + 190 * full));
    const off = Math.sqrt(tx * tx + ty * ty);
    if (off > 0.12) {
      g.moveTo(hit.x + (tx / off) * R, hit.y + (ty / off) * R);
      g.lineTo(hit.x + (tx / off) * R + tx * 170, hit.y + (ty / off) * R + ty * 170);
    }
    g.stroke();
  }

  /** The cue is its own element over the frame, so it can lie across the rail. */
  private moveCue(t: number) {
    const r = this.replay;
    const a = this.aim;
    let angle: number;
    let back = 0;
    let x: number;
    let y: number;
    if (r) {
      const p = r.sim.balls[0]!;
      const since = t - r.start;
      if (since > r.swing + 260 || !p) return this.hideCue();
      const full = r.back || 60 + (r.shot.power / POWER_MAX) * 260;
      const strike = 90;
      if (since < r.swing - strike) {
        const q = Math.min(1, since / (r.swing - strike - 120));
        back = full * q * (2 - q);
      } else if (since < r.swing) back = full * (1 - (since - r.swing + strike) / strike);
      angle = r.shot.angle;
      const from = this.replayFrom ?? p;
      x = from.x;
      y = from.y;
      if (!r.struck) this.replayFrom = { x: p.x, y: p.y };
    } else {
      this.replayFrom = null;
      if (!a || a.hand === 'bad') return this.hideCue();
      angle = a.angle;
      back = (a.power / POWER_MAX) * 260;
      x = a.x;
      y = a.y;
    }
    const [dx, dy] = direction(angle);
    const off = R + 12 + back;
    const [px, py] = this.toCanvas(x - dx * off, y - dy * off);
    const deg = (Math.atan2(dy, dx) * 180) / Math.PI + (this.upright ? 90 : 180);
    this.cue.style.visibility = 'visible';
    this.cue.style.transform = `translate(${px.toFixed(2)}px, ${py.toFixed(2)}px) rotate(${deg.toFixed(3)}deg) scale(${this.cssK.toFixed(4)})`;
  }
  private replayFrom: { x: number; y: number } | null = null;

  private hideCue() {
    this.cue.style.visibility = 'hidden';
  }
}

/** A number as a small picture, read back when a ball is painted. */
function face(n: number, font: string): Uint8ClampedArray {
  const c = document.createElement('canvas');
  c.width = c.height = FACE;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  if (n) {
    g.font = `700 ${n > 9 ? 33 : 40}px ${font}`;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    const m = g.measureText(`${n}`);
    const y = FACE / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    g.fillText(`${n}`, FACE / 2, n === 6 || n === 9 ? y - 3 : y);
    if (n === 6 || n === 9) g.fillRect(FACE / 2 - 9, y + 1, 18, 4);
  }
  const px = g.getImageData(0, 0, FACE, FACE).data;
  const out = new Uint8ClampedArray(FACE * FACE);
  for (let i = 0; i < out.length; i++) out[i] = px[i * 4 + 3]!;
  return out;
}

const clamp = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

/** A ball seen from above, turned as `m` says: an ivory ball, dyed whole or in a band. */
function paintBall(
  g: CanvasRenderingContext2D,
  d: number,
  r: number,
  n: number,
  m: Turn,
  upright: boolean,
  digits: Uint8ClampedArray | undefined,
) {
  const img = g.createImageData(d, d);
  const out = img.data;
  const dye = ballColor(n);
  const mid = d / 2 - 0.5;
  const crisp = r / 1.4;
  for (let j = 0; j < d; j++) {
    for (let i = 0; i < d; i++) {
      let a = (i - mid) / r;
      let b = (j - mid) / r;
      const far = Math.sqrt(a * a + b * b);
      const cover = clamp((1 - far) * r + 0.5);
      if (!cover) continue;
      if (far > 0.999) {
        a *= 0.999 / far;
        b *= 0.999 / far;
      }
      const z = Math.sqrt(Math.max(0, 1 - a * a - b * b));
      const x = upright ? -b : a;
      const y = upright ? a : b;
      const v = m[0]! * x + m[1]! * y + m[2]! * z;
      const w = m[3]! * x + m[4]! * y + m[5]! * z;
      const u = m[6]! * x + m[7]! * y + m[8]! * z;
      // How much dye, then how much of the ivory disc and its number.
      let color = n === 0 ? 0 : n > 8 ? clamp((0.62 - Math.abs(w)) * crisp + 0.5) : 1;
      let ink = 0;
      const pole = Math.abs(u);
      if (n) {
        const disc = clamp((pole - 0.83) * crisp * 1.6 + 0.5);
        color *= 1 - disc;
        if (disc > 0 && digits) {
          const fx = Math.round((((u > 0 ? v : -v) / 0.5) * 0.5 + 0.5) * (FACE - 1));
          const fy = Math.round(((w / 0.5) * 0.5 + 0.5) * (FACE - 1));
          if (fx >= 0 && fy >= 0 && fx < FACE && fy < FACE) {
            ink = (digits[fy * FACE + fx]! / 255) * disc;
          }
        }
      } else {
        // The cue ball's six dots show its spin.
        ink = clamp((Math.max(pole, Math.abs(v), Math.abs(w)) - 0.968) * crisp * 3 + 0.5);
      }
      const light = -0.46 * a - 0.56 * b + 0.69 * z;
      const lit = 0.72 + 0.28 * clamp((light - 0.2) * crisp + 0.5);
      const gleam = clamp((light - 0.972) * crisp * 2.2 + 0.5) * 0.7;
      const rim = 1 - 0.5 * clamp((far - 1) * r + 1.6);
      const o = (j * d + i) * 4;
      const mark = n ? INK : RED;
      for (let q = 0; q < 3; q++) {
        let p = IVORY[q]! + (dye[q]! - IVORY[q]!) * color;
        p += (mark[q]! - p) * ink;
        p *= lit * rim;
        out[o + q] = p + (250 - p) * gleam;
      }
      out[o + 3] = cover * 255;
    }
  }
  g.putImageData(img, 0, 0);
}
