import type { TetraAction, TetraPlayerView } from '../rules';
import {
  draw,
  dropped,
  fits,
  clearRows,
  freshStack,
  gravity,
  holdSwap,
  LOCK_DELAY_MS,
  LOCK_RESETS,
  lockPiece,
  place,
  rotate,
  shift,
  spawn,
  twist,
  W,
  type ClearOutcome,
  type Incoming,
  type Piece,
  type Stack,
} from '../sim';
import { FX_MS, type Fx } from './paint';

/** Something the player just did worth a word under the well ("Quad", "Back-to-back"). */
export interface Shout {
  id: number;
  text: string;
  sub?: string;
  big: boolean;
}

/** Something that just happened in the well; a clear comes with what it was. */
export type Heard = 'land' | 'turn' | 'hold' | 'rubble' | 'out' | ClearOutcome;

export type Input = 'left' | 'right' | 'soft' | 'hard' | 'cw' | 'ccw' | 'half' | 'hold';

/** Soft drop falls this many times faster than gravity (at least SOFT_MIN rows a second). */
const SOFT_FACTOR = 20;
const SOFT_MIN = 28;

/**
 * One player's well, played on this phone. It runs the falling stone (gravity, lock delay with
 * move resets, auto-repeat, soft and hard drop, turning with kicks, hold) on top of the shared
 * sim, and reports to the server at most every `gap` ms with a cumulative `tick`. Owed rubble
 * comes from the server's view; what this phone has used of each throw is kept here and always
 * reported as a running total, so a lost or repeated tick changes nothing.
 */
export class Runner {
  round = 0;
  seed = 0;
  stack: Stack = freshStack();
  piece: Piece | null = null;
  holdUsed = false;
  finished = false;
  finishMs: number | undefined;
  shout: Shout | null = null;
  /** What just happened, for the painter; old ones drop off by themselves. */
  fx: Fx[] = [];
  /** Bumps whenever something the HUD shows changed. */
  version = 0;

  private view: TetraPlayerView | null = null;
  private consumed = new Map<number, number>();
  private lastTurn = false;
  private lastKick = 0;
  private fall = 0;
  private resting = 0;
  private resets = 0;
  private lowest = 0;
  private softCells = 0;
  private held = new Map<Input, { since: number; last: number }>();
  /** Presses made between one piece landing and the next appearing. */
  private early: Input[] = [];
  private dirty = false;
  private sending = false;
  private sentAt = 0;
  private shoutId = 0;

  /** How a tick reaches the server, set by the screen through `connect`. */
  private send: (a: TetraAction) => Promise<boolean> = async () => false;
  /** The least time between ticks, in ms. */
  private gap: () => number = () => 800;

  /** Hears each thing as it happens (sounds and buzzes). */
  private hear: (e: Heard) => void = () => {};
  /** Held left and right: how long before they slide, and how fast (0 is straight to the wall). */
  private das = 140;
  private arr = 28;

  handle(slide: { das: number; arr: number }, hear: (e: Heard) => void) {
    this.das = slide.das;
    this.arr = slide.arr;
    this.hear = hear;
  }

  connect(send: (a: TetraAction) => Promise<boolean>, gap: () => number) {
    this.send = send;
    this.gap = gap;
  }

  /** Takes in each new snapshot: a new round resets the well; a refresh picks up the server's. */
  sync(v: TetraPlayerView) {
    this.view = v;
    if (v.seed === null || !v.stack) return;
    const mine = v.boards.find((b) => b.id === v.me);
    if (v.round !== this.round) {
      this.round = v.round;
      this.seed = v.seed;
      this.stack = v.stack;
      this.piece = null;
      this.holdUsed = false;
      this.finished = Boolean(mine?.done);
      this.finishMs = undefined;
      this.consumed.clear();
      this.fx = [];
      this.early = [];
      this.shout = null;
      this.dirty = false;
      this.version++;
      return;
    }
    // The server knows a later well than this phone (a refresh or a second tab): take it.
    if (v.stack.pieces > this.stack.pieces) {
      this.stack = v.stack;
      this.piece = null;
      this.version++;
    }
    if (mine?.done && !this.finished) {
      this.finished = true;
      this.piece = null;
      this.version++;
    }
  }

  /** Rubble still owed, after what this phone has already used. */
  owed(): Incoming[] {
    const v = this.view;
    if (!v) return [];
    return v.owed
      .map((g) => {
        const used = Math.max(g.used, this.consumed.get(g.id) ?? 0);
        return { id: g.id, lines: g.total - used, hole: g.hole, at: g.at };
      })
      .filter((g) => g.lines > 0);
  }

  owing(): number {
    return this.owed().reduce((a, g) => a + g.lines, 0);
  }

  playing(now: number): boolean {
    const v = this.view;
    return Boolean(
      v &&
      v.phase === 'play' &&
      v.seed !== null &&
      !this.finished &&
      !this.stack.topped &&
      now >= v.startAt,
    );
  }

  press(input: Input, t: number) {
    this.held.delete(input);
    this.held.set(input, { since: t, last: t + this.das - this.arr });
    this.tap(input);
  }

  /** One press with nothing held (a swipe or a tap on the well). */
  tap(input: Input) {
    if (this.piece) this.act(input);
    else if (this.early.length < 3 && input !== 'hard') this.early.push(input);
  }

  /** One row down, for a finger pulling the piece. */
  nudge() {
    const q = this.piece && shift(this.stack.well, this.piece, 0, 1);
    if (!q) return;
    this.piece = q;
    this.fall = 0;
    this.lastTurn = false;
    this.softCells++;
    if (q.y > this.lowest) {
      this.lowest = q.y;
      this.resets = 0;
    }
  }

  release(input: Input) {
    this.held.delete(input);
  }

  releaseAll() {
    this.held.clear();
  }

  /** One frame: `now` is server time, `dt` real ms since the last frame. */
  step(now: number, dt: number, t: number) {
    this.serverNow = now;
    this.t = t;
    if (this.fx.length && t - this.fx[0]!.at > FX_MS)
      this.fx = this.fx.filter((f) => t - f.at <= FX_MS);
    const v = this.view;
    if (!v) return;
    if (this.playing(now)) {
      if (v.endsAt !== null && now >= v.endsAt) {
        this.finished = true;
        this.piece = null;
        this.dirty = true;
        this.version++;
      } else {
        if (!this.piece) this.next();
        this.repeat(t);
        this.gravityStep(now, dt);
      }
    }
    this.flush(now);
  }

  /** The ghost: where the stone would land. */
  ghost(): Piece | null {
    return this.piece ? dropped(this.stack.well, this.piece) : null;
  }

  private act(input: Input) {
    const p = this.piece;
    if (!p) return;
    const well = this.stack.well;
    switch (input) {
      case 'left':
      case 'right': {
        const q = shift(well, p, input === 'left' ? -1 : 1, 0);
        if (q) this.moved(q, false, 0);
        return;
      }
      case 'cw':
      case 'ccw':
      case 'half': {
        const r = rotate(well, p, input === 'cw' ? 1 : input === 'ccw' ? -1 : 2);
        if (r) {
          this.moved(r.piece, true, r.kick);
          this.hear('turn');
        }
        return;
      }
      case 'hard': {
        const q = dropped(well, p);
        const cells = q.y - p.y;
        if (cells > 0) {
          this.lastTurn = false;
          this.fx.push({ t: 'drop', at: this.t, piece: q, from: p.y });
        }
        this.lock(q, cells * 2);
        return;
      }
      case 'hold': {
        if (this.holdUsed) return;
        const h = holdSwap(this.stack, p.kind, this.seed);
        this.stack = h.stack;
        this.holdUsed = true;
        this.hear('hold');
        this.enter(spawn(h.kind));
        this.version++;
        return;
      }
      case 'soft':
        return;
    }
  }

  private moved(q: Piece, turned: boolean, kick: number) {
    this.piece = q;
    this.lastTurn = turned;
    this.lastKick = kick;
    if (this.resting > 0 && this.resets < LOCK_RESETS) {
      this.resting = 0;
      this.resets++;
    }
  }

  /** Held left or right slides; with both held, the later press wins. */
  private repeat(t: number) {
    const dir = [...this.held.keys()].reverse().find((k) => k === 'left' || k === 'right');
    const h = dir && this.held.get(dir);
    if (!h || t - h.since < this.das) return;
    if (this.arr === 0) {
      for (let i = 0; i < W; i++) this.act(dir);
      return;
    }
    while (t - h.last >= this.arr) {
      h.last += this.arr;
      this.act(dir);
    }
  }

  private gravityStep(now: number, dt: number) {
    const p = this.piece;
    const v = this.view!;
    if (!p) return;
    let g = gravity(v.mode, v.pace, now - v.startAt, this.stack.lines);
    const soft = this.held.has('soft');
    if (soft) g = Math.max(g * SOFT_FACTOR, SOFT_MIN);
    this.fall += (dt / 1000) * g;
    while (this.fall >= 1 && this.piece) {
      this.fall -= 1;
      const q = shift(this.stack.well, this.piece, 0, 1);
      if (!q) {
        this.fall = 0;
        break;
      }
      this.piece = q;
      this.lastTurn = false;
      if (soft) this.softCells++;
      if (q.y > this.lowest) {
        this.lowest = q.y;
        this.resets = 0;
      }
    }
    if (this.piece && !shift(this.stack.well, this.piece, 0, 1)) {
      this.resting += dt;
      if (this.resting >= LOCK_DELAY_MS || this.resets >= LOCK_RESETS) this.lock(this.piece, 0);
    } else {
      this.resting = 0;
    }
  }

  private enter(p: Piece) {
    this.lastTurn = false;
    this.lastKick = 0;
    this.fall = 0;
    this.resting = 0;
    this.resets = 0;
    this.lowest = p.y;
    this.softCells = 0;
    if (!fits(this.stack.well, p)) {
      this.piece = null;
      this.stack = { ...this.stack, topped: true };
      this.dirty = true;
      this.sentAt = 0;
      this.version++;
      this.hear('out');
      return;
    }
    this.piece = p;
    for (const input of this.early.splice(0)) this.act(input);
  }

  private next() {
    const d = draw(this.stack, this.seed);
    this.stack = d.stack;
    this.holdUsed = false;
    this.enter(spawn(d.kind));
    this.version++;
  }

  private lock(p: Piece, hardPoints: number) {
    const v = this.view!;
    const spin = twist(this.stack.well, p, this.lastTurn, this.lastKick);
    const owed = this.owed();
    const before = place(this.stack.well, p);
    const r = lockPiece(this.stack, p, {
      spin,
      dropPoints: hardPoints + this.softCells,
      owed,
      now: this.serverNow,
    });
    for (const u of r.used) {
      const g = v.owed.find((x) => x.id === u.id);
      const base = Math.max(g?.used ?? 0, this.consumed.get(u.id) ?? 0);
      this.consumed.set(u.id, base + u.n);
    }
    this.stack = r.stack;
    this.piece = null;
    this.dirty = true;
    this.say(r.clear, r.out);
    this.fx.push({ t: 'lock', at: this.t, piece: p });
    this.hear(r.clear.lines > 0 ? r.clear : 'land');
    if (clearRows(before).cleared > 0) {
      const rows = Array.from({ length: before.length / W }, (_, y) => y).filter(
        (y) => !before.slice(y * W, y * W + W).includes('.'),
      );
      const big = r.clear.lines >= 4 || spin !== 'none' || r.clear.perfect;
      this.fx = this.fx.filter((f) => f.t !== 'lock');
      this.fx.push({ t: 'clear', at: this.t, rows, before, lines: r.clear.lines, big });
    }
    if (r.rose > 0) {
      this.fx = this.fx.filter((f) => f.t !== 'lock');
      this.fx.push({ t: 'rise', at: this.t, rows: r.rose });
      this.hear('rubble');
    }
    if (r.stack.topped) this.hear('out');
    if (r.out > 0 || r.stack.topped) this.sentAt = 0;
    if (v.mode === 'sprint' && r.stack.lines >= 40) {
      this.finished = true;
      this.finishMs = Math.max(0, Math.round(this.serverNow - v.startAt));
      this.sentAt = 0;
    }
    this.version++;
  }

  /** This phone's own clock as of the current frame, for effects. */
  private t = 0;
  /** Server time as of the current frame, set by `frame` before stepping. */
  serverNow = 0;

  private say(c: ClearOutcome, out: number) {
    const bits: string[] = [];
    if (c.name) bits.push(c.name);
    else if (c.lines === 3) bits.push('Triple');
    else if (c.lines === 2) bits.push('Double');
    const chained = c.lines > 0 && c.b2b >= 1;
    const sub = [
      chained ? 'Back-to-back' : null,
      c.combo >= 1 ? `${c.combo + 1} chain` : null,
      out > 0 && this.view?.mode === 'versus' ? `${out} thrown` : null,
    ]
      .filter(Boolean)
      .join(' · ');
    if (bits.length === 0 && c.combo < 1) return;
    this.shout = {
      id: ++this.shoutId,
      text: bits[0] ?? `${c.combo + 1} chain`,
      ...(sub ? { sub } : {}),
      big: c.lines >= 4 || c.spin !== 'none' || c.perfect,
    };
  }

  private flush(now: number) {
    if (!this.dirty || this.sending || !this.view) return;
    if (now - this.sentAt < this.gap()) return;
    const v = this.view;
    const live = new Set(v.owed.map((g) => g.id));
    const used: [number, number][] = [...this.consumed].filter(([id]) => live.has(id));
    const action: TetraAction = {
      type: 'tick',
      round: this.round,
      stack: this.stack,
      used,
      ...(this.finishMs !== undefined ? { finishMs: this.finishMs } : {}),
    };
    this.dirty = false;
    this.sending = true;
    this.sentAt = now;
    this.send(action)
      .then((ok) => {
        if (!ok) this.dirty = true;
      })
      .catch(() => {
        this.dirty = true;
      })
      .finally(() => {
        this.sending = false;
      });
  }
}
