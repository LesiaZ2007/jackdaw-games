import {
  blobFragment,
  blobVertex,
  floorFragment,
  floorVertex,
  halls,
  pieceFragment,
  pieceVertex,
  shadeFragment,
  shadeVertex,
} from './paint';
import { look, mul, place, type Box, type Lens, type Mat, type Point } from './matrix';
import { plan, type Setting, type Step } from './moves';
import { sound } from './sound';

/** How tall each piece stands and how wide its foot is, in squares (pawn to king). */
const SIZE = 1.1;
const tall = [0, 0.93, 1.3, 1.49, 1.05, 1.57, 1.64].map((v) => v * SIZE);
const foot = [0, 0.25, 0.3, 0.28, 0.32, 0.34, 0.35].map((v) => v * SIZE);
const PARTS = 6;

interface Actor {
  v: number;
  /** The square it stands on, or -1 once it's off the board. */
  cell: number;
  x: number;
  z: number;
  y: number;
  /** Fallen toward this heading, by this much, and rolled on. */
  toward: number;
  fall: number;
  yaw: number;
  size: number;
  alpha: number;
  glow: number;
}
interface Act {
  from: number;
  time: number;
  /** 0 to 1. Always reaches 1, even when a newer move cuts it short. */
  run: (u: number) => void;
}

export const across = (cell: number) => (cell % 8) - 3.5;
export const down = (cell: number) => (cell >> 3) - 3.5;
const ease = (u: number) => u * u * (3 - 2 * u);
const out = (u: number) => 1 - (1 - u) ** 3;
const mix = (a: number, b: number, u: number) => a + (b - a) * u;

export interface SceneInput extends Setting {
  dark: boolean;
  /** Black sits on this side of the table. */
  flip: boolean;
  selected?: number;
  targets: { to: number; take: boolean }[];
  hover?: number;
}

let set: Promise<ArrayBuffer> | undefined;
/** The carved pieces, fetched once. */
export function pieces() {
  set ??= fetch('/games/chess/set/staunton.bin').then((res) => {
    if (!res.ok) throw new Error('No pieces');
    return res.arrayBuffer();
  });
  set.catch(() => (set = undefined));
  return set;
}

export class Hall {
  /** The view the player taps through: never mid-swoop. */
  still!: Lens;
  private gl: WebGL2RenderingContext;
  private programs: Record<'piece' | 'floor' | 'blob' | 'shade', Program>;
  private parts: { at: number; count: number }[] = [];
  private pieceShape!: WebGLVertexArrayObject;
  private quad!: WebGLVertexArrayObject;
  private wide!: WebGLVertexArrayObject;
  private grain: WebGLTexture;
  private names: WebGLTexture;
  private marks: WebGLTexture;
  private shadeMap: WebGLTexture;
  private shadeTo: WebGLFramebuffer;
  private shadeSize = 0;
  private actors: Actor[] = [];
  private acts: Act[] = [];
  private now?: SceneInput;
  private lens!: Lens;
  private frame = 0;
  private swoop = 0;
  private zoom = 0;
  private pool = 0;
  private beat = 1;
  private king: [number, number] = [0, 0];
  private held?: { cell: number; x: number; z: number };
  private box: Box = { left: 0, top: 0, width: 1, height: 1 };
  private size = { w: 1, h: 1 };
  /** What a slow device gives up, one thing at a time. */
  private thrift = 0;
  private slow = 0;
  private lastFrame = 0;
  private dead = false;

  static async open(canvas: HTMLCanvasElement, onView: (hall: Hall) => void): Promise<Hall> {
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: true,
      powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('No WebGL');
    return new Hall(canvas, gl, await pieces(), onView);
  }

  private constructor(
    private canvas: HTMLCanvasElement,
    gl: WebGL2RenderingContext,
    set: ArrayBuffer,
    private onView: (hall: Hall) => void,
  ) {
    this.gl = gl;
    this.programs = {
      piece: new Program(gl, pieceVertex, pieceFragment),
      floor: new Program(gl, floorVertex, floorFragment),
      blob: new Program(gl, blobVertex, blobFragment),
      shade: new Program(gl, shadeVertex, shadeFragment),
    };
    this.load(set);
    this.grain = grain(gl);
    this.names = names(gl);
    this.marks = texture(gl, gl.NEAREST, gl.CLAMP_TO_EDGE);
    this.shadeMap = texture(gl, gl.LINEAR, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    this.shadeTo = gl.createFramebuffer();
  }

  /** Vertices of all six pieces in one buffer, triangles after them. */
  private load(set: ArrayBuffer) {
    const gl = this.gl,
      head = new Uint32Array(set, 0, PARTS * 2);
    const vertices = head.filter((_, i) => i % 2 === 0).reduce((a, b) => a + b, 0);
    const start = PARTS * 8,
      middle = start + vertices * 12;
    this.pieceShape = gl.createVertexArray();
    gl.bindVertexArray(this.pieceShape);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(set, start, vertices * 12), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.SHORT, true, 12, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.UNSIGNED_BYTE, true, 12, 6);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 3, gl.BYTE, true, 12, 7);
    const index = new Uint16Array(set.slice(middle));
    let base = 0,
      at = 0;
    for (let i = 0; i < PARTS; i++) {
      const count = head[i * 2 + 1]!;
      for (let j = at; j < at + count; j++) index[j]! += base;
      this.parts.push({ at: at * 2, count });
      base += head[i * 2]!;
      at += count;
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    const flat = (r: number) => {
      const shape = gl.createVertexArray();
      gl.bindVertexArray(shape);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-r, r, r, r, -r, -r, r, -r]),
        gl.STATIC_DRAW,
      );
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      return shape;
    };
    this.quad = flat(1);
    this.wide = flat(26);
  }

  destroy() {
    this.dead = true;
    cancelAnimationFrame(this.frame);
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  /** The canvas fills the scene; the board is laid inside `box` (px from its corner). */
  resize(w: number, h: number, box: Box) {
    this.size = { w, h };
    this.box = box;
    this.fit();
  }

  private fit() {
    const { w, h } = this.size;
    const top = Math.min(3, window.devicePixelRatio || 1);
    // A big screen has pixels enough without doubling them.
    const cap = Math.sqrt(4_200_000 / Math.max(1, w * h));
    const px = Math.min(top, Math.max(1, cap)) * [1, 1, 0.75, 0.6][this.thrift]!;
    const cw = Math.max(1, Math.round(w * px)),
      ch = Math.max(1, Math.round(h * px));
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw;
      this.canvas.height = ch;
    }
    this.still = this.view(0, 0);
    this.onView(this);
    this.draw();
  }

  get flipped() {
    return !!this.now?.flip;
  }
  private get narrow() {
    // A small TV has a small board too, but room around it.
    return this.box.width < 600 && this.size.w < 900;
  }
  private get rim() {
    return this.narrow ? 0.14 : 0.42;
  }

  private view(swoop: number, zoom: number): Lens {
    const flip = this.now?.flip,
      narrow = this.narrow,
      s = flip ? -1 : 1,
      side = 4 + (narrow ? 0.03 : this.rim + 0.08);
    const points: Point[] = [
      [-side, 0, -side],
      [side, 0, -side],
      [side, 0, side],
      [-side, 0, side],
      [-3.5, 1.5, -3.5 * s],
      [3.5, 1.5, -3.5 * s],
      [0.5, 1.8, -3.5 * s],
    ];
    return look(
      {
        turn: (flip ? Math.PI : 0) + swoop * 0.5,
        tilt: (narrow ? 0.46 : 0.5) + swoop * 0.42 + zoom * 0.1,
        zoom: 1 + zoom * (narrow ? 0.45 : 0.4) + swoop * 0.12,
        at: [this.king[0] * zoom, 0, this.king[1] * zoom],
      },
      this.size,
      this.box,
      points,
    );
  }

  set(next: SceneInput) {
    const before = this.now,
      first = !before;
    this.now = next;
    if (first || before.flip !== next.flip || before.dark !== next.dark) this.fit();
    if (first || before.revision !== next.revision || before.over !== next.over) {
      // A newer move finds the last one finished, wherever it had got to.
      this.finish();
      const steps = plan(before, next);
      if (first || !steps) this.lay(next);
      else this.play(steps, next);
      if (first && next.revision === 0 && next.moving) {
        this.swoop = 1;
        this.act(0, 1300, (u) => {
          this.swoop = 1 - ease(u);
        });
      }
    }
    this.mark();
    this.draw();
  }

  /** Every piece where it belongs, at once. */
  private lay(next: SceneInput) {
    this.actors = next.cells.flatMap((v, cell) => (v ? [stand(v, cell)] : []));
    this.zoom = this.pool = 0;
    this.beat = 1;
    const king = this.fallen(next);
    if (king) {
      king.toward = this.heading(king);
      king.fall = 1;
      this.king = [king.x, king.z];
    }
  }

  private fallen(next: SceneInput) {
    return next.over && next.fallen ? this.actors.find((a) => a.v === 6 * next.fallen!) : undefined;
  }

  private act(from: number, time: number, run: (u: number) => void) {
    this.acts.push({ from: performance.now() + from, time, run });
  }

  private finish() {
    const acts = this.acts;
    this.acts = [];
    acts.sort((a, b) => a.from + a.time - b.from - b.time).forEach((a) => a.run(1));
    this.actors = this.actors.filter((a) => a.cell >= 0);
  }

  /**
   * The way for a piece to lie down: where there's room, and across the player's view, since one
   * that falls straight away from the eye still looks as if it's standing.
   */
  private heading(a: Actor, push = -a.x || 1) {
    const near = this.now?.flip ? -1 : 1;
    let best = 0,
      least = Infinity;
    for (let i = 0; i < 12; i++) {
      const way = (i * Math.PI) / 6,
        x = a.x + Math.cos(way) * 1.05,
        z = a.z + Math.sin(way) * 1.05;
      let cost = Math.cos(way) * push < 0 ? 0.3 : 0;
      cost += Math.abs(Math.sin(way)) * (Math.sin(way) * near < 0 ? 2.2 : 0.5);
      if (Math.abs(x) > 3.9 || Math.abs(z) > 3.9) cost += 0.5;
      for (const b of this.actors) {
        if (b === a || b.cell < 0) continue;
        // How far off the whole length of it the other piece stands.
        const bx = b.x - a.x,
          bz = b.z - a.z,
          along = Math.max(
            0.3,
            Math.min(tall[Math.abs(a.v)]! + 0.2, bx * Math.cos(way) + bz * Math.sin(way)),
          );
        const gap = Math.hypot(bx - along * Math.cos(way), bz - along * Math.sin(way));
        cost += 3 * Math.max(0, 0.7 - gap);
      }
      if (cost < least) {
        least = cost;
        best = way;
      }
    }
    return best;
  }

  private play(steps: Step[], next: SceneInput) {
    if (!next.moving) return this.lay(next);
    const on = (cell: number) => this.actors.find((a) => a.cell === cell);
    const movers = steps.map((s) => ('from' in s ? on(s.from) : undefined));
    // Where each move leaves from: a dragged piece starts under the finger.
    let end = 0;
    steps.forEach((s, i) => {
      if (s.kind === 'take') {
        const a = on(s.cell);
        if (!a) return;
        a.cell = -1;
        const hit = s.by === undefined ? 60 : this.span(s.by, s.cell) * 0.55;
        const way = this.heading(a, s.by === undefined ? 1 : a.x - across(s.by) || 1);
        const x = a.x,
          z = a.z;
        a.toward = way;
        this.act(hit, 0, () => sound('take'));
        this.act(hit, 420, (u) => {
          const t = out(u);
          a.x = x + Math.cos(way) * 0.42 * t;
          a.z = z + Math.sin(way) * 0.42 * t;
          a.fall = topple(u);
          a.yaw = u * 0.5;
        });
        this.act(hit + 560, 300, (u) => {
          a.alpha = 1 - u;
          a.y = -0.25 * u * u;
        });
        end = Math.max(end, hit + 300);
      } else if (s.kind === 'put') {
        const a = stand(s.v, s.cell);
        this.actors.push(a);
        this.act(0, 320, (u) => {
          a.alpha = u;
          a.y = 0.6 * (1 - out(u));
        });
        end = Math.max(end, 320);
      } else {
        const a = movers[i];
        if (!a) return;
        const time = this.span(s.from, s.to),
          x = a.x,
          z = a.z,
          y = a.y,
          tx = across(s.to),
          tz = down(s.to),
          way = Math.atan2(tz - z, tx - x);
        a.cell = s.to;
        const wait = s.hop && s.kind === 'castle' ? 160 : 0;
        const top = s.hop ? 1.15 + (s.kind === 'castle' ? 1 : 0) : 0.1;
        const near = Math.hypot(tx - x, tz - z) < 0.6;
        this.act(wait, time, (u) => {
          const t = ease(u);
          a.x = mix(x, tx, t);
          a.z = mix(z, tz, t);
          a.y = near
            ? y * (1 - t) ** 2
            : y * (1 - t) + Math.sin(Math.PI * u) ** (s.hop ? 1 : 0.6) * top;
          // It leans into the move and rights itself.
          a.toward = way;
          a.fall = near || u === 1 ? 0 : -Math.sin(2 * Math.PI * u) * (s.hop ? 0.07 : 0.045);
        });
        this.act(wait + time * 0.92, 0, () => sound(near ? 'tap' : 'set'));
        end = Math.max(end, wait + time);
        if (s.crown) {
          const v = s.crown;
          this.act(end, 0, () => sound('crown'));
          this.act(end, 260, (u) => {
            a.size = 1 - 0.75 * ease(u);
            a.glow = u;
            a.yaw = u * 2;
          });
          this.act(end + 260, 420, (u) => {
            a.v = v;
            a.size = 0.25 + 0.75 * out(u);
            a.glow = 1 - ease(u);
            a.yaw = (1 - out(u)) * -3;
          });
          end += 680;
        }
      }
    });
    // Back from a fallen king to a game (a new round, or a move taken back).
    if (!next.over && (this.zoom || this.pool)) {
      const zoom = this.zoom,
        pool = this.pool;
      this.act(0, 500, (u) => {
        this.zoom = zoom * (1 - ease(u));
        this.pool = pool * (1 - u);
      });
    }
    if (!next.over && this.actors.some((a) => a.fall === 1 && a.cell >= 0)) {
      const a = this.actors.find((b) => b.fall === 1 && b.cell >= 0)!;
      this.act(0, 400, (u) => {
        a.fall = 1 - ease(u);
      });
    }
    if (next.check && !next.over) {
      const king = on(next.cells.indexOf(6 * next.turn));
      this.beat = 0;
      this.act(end, 0, () => sound('check'));
      this.act(end, 1300, (u) => {
        this.beat = u === 1 ? 1 : 0.5 - 0.5 * Math.cos(u * Math.PI * 5);
        if (king) {
          king.toward = 0;
          king.fall = u === 1 ? 0 : Math.sin(u * 42) * 0.05 * (1 - u) ** 2;
        }
      });
    }
    const king = this.fallen(next);
    if (king) {
      const way = this.heading(king);
      this.king = [king.x, king.z];
      this.act(end, 1000, (u) => {
        this.zoom = ease(u);
        this.pool = ease(u);
      });
      this.act(end + 200, 0, () => sound('mate'));
      // It rocks, holds a moment, and goes over.
      this.act(end + 250, 1150, (u) => {
        king.toward = way;
        king.fall =
          u < 0.42 ? Math.sin((u / 0.42) * Math.PI * 2) * -0.09 * u : topple((u - 0.42) / 0.58);
      });
      this.act(end + 860, 0, () => sound('fall'));
      this.act(end + 3000, 1100, (u) => {
        this.zoom = 1 - ease(u) * 0.8;
        this.pool = 1 - ease(u) * 0.55;
      });
    }
  }

  /** How long a move takes: a long one is only a little longer. */
  private span(from: number, to: number) {
    return 230 + 34 * Math.hypot(across(from) - across(to), down(from) - down(to));
  }

  /** A piece carried by the player, over a point on the table. Null puts it back. */
  hold(cell: number | null, x = 0, z = 0) {
    const was = this.held;
    if (cell === null) {
      this.held = undefined;
      const a = was && this.actors.find((b) => b.cell === was.cell);
      if (!a) return;
      const { x: ax, y, z: az } = a;
      this.act(0, 160, (u) => {
        if (a.cell !== was.cell) return;
        a.x = mix(ax, across(a.cell), out(u));
        a.z = mix(az, down(a.cell), out(u));
        a.y = y * (1 - u);
      });
      return this.draw();
    }
    this.held = { cell, x, z };
    const a = this.actors.find((b) => b.cell === cell);
    if (!a) return;
    a.x = Math.max(-4.3, Math.min(4.3, x));
    a.z = Math.max(-4.3, Math.min(4.3, z));
    a.y = 0.45;
    this.draw();
  }

  /** The carried piece stays under the finger until the move it made comes back. */
  release() {
    this.held = undefined;
  }

  /** The square of the piece or slab under a spot on the canvas, or -1. */
  spot(px: number, py: number): { slab: number; piece: number } {
    const [x, z] = this.still.under(px, py);
    const slab =
      Math.abs(x) < 4 && Math.abs(z) < 4 ? Math.floor(z + 4) * 8 + Math.floor(x + 4) : -1;
    let piece = -1,
      near = Infinity;
    for (const a of this.actors) {
      if (a.cell < 0) continue;
      const kind = Math.abs(a.v),
        [bx, by, d] = this.still.spot([across(a.cell), 0.1, down(a.cell)]),
        [tx, ty] = this.still.spot([across(a.cell), tall[kind]! * 0.93, down(a.cell)]),
        [ex] = this.still.spot([
          across(a.cell) + (this.now?.flip ? -1 : 1) * foot[kind]!,
          0.1,
          down(a.cell),
        ]);
      const dx = tx - bx,
        dy = ty - by,
        t = Math.max(0, Math.min(1, ((px - bx) * dx + (py - by) * dy) / (dx * dx + dy * dy || 1)));
      const reach = Math.abs(ex - bx) * (t < 0.35 ? 1.05 : kind === 2 || kind === 4 ? 0.9 : 0.62);
      if (Math.hypot(px - bx - dx * t, py - by - dy * t) < reach && d < near) {
        near = d;
        piece = a.cell;
      }
    }
    return { slab, piece };
  }

  private mark() {
    const n = this.now!,
      m = new Uint8Array(256);
    if (n.last?.from !== undefined) m[n.last.from * 4] = 1;
    if (n.last) m[n.last.to * 4] = 2;
    if (n.selected !== undefined) m[n.selected * 4] = 3;
    for (const t of n.targets) m[t.to * 4 + 1] = t.take ? 2 : 1;
    if (n.check) m[n.cells.indexOf(6 * n.turn) * 4 + 2] = 1;
    if (n.hover !== undefined && n.hover >= 0) m[n.hover * 4 + 3] = 1;
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.marks);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8UI, 8, 8, 0, gl.RGBA_INTEGER, gl.UNSIGNED_BYTE, m);
    if (this.held) return;
    // The piece in hand stands a little off its square.
    for (const a of this.actors) {
      if (a.cell < 0 || this.acts.length) continue;
      const up = a.cell === n.selected ? 0.16 : 0;
      if (Math.abs(a.y - up) < 0.001) continue;
      const y = a.y;
      if (n.moving)
        this.act(0, 130, (u) => {
          if (a.cell >= 0) a.y = mix(y, up, out(u));
        });
      else a.y = up;
    }
  }

  /** Asks for one frame. Frames follow one another only while something moves. */
  draw() {
    if (!this.frame && !this.dead) this.frame = requestAnimationFrame((t) => this.render(t));
  }

  private render(at: number) {
    this.frame = 0;
    if (this.dead || !this.now) return;
    const time = performance.now(),
      due = this.acts;
    this.acts = [];
    const rest = due.filter((a) => {
      if (time < a.from) return true;
      const u = a.time ? Math.min(1, (time - a.from) / a.time) : 1;
      a.run(u);
      return u < 1;
    });
    this.acts = [...rest, ...this.acts];
    this.actors = this.actors.filter((a) => a.alpha > 0);
    this.paint();
    if (this.acts.length) {
      this.pace(at);
      this.draw();
    } else this.lastFrame = 0;
  }

  /** Slow frames in a row: drop the reflections, then sharpness, a step at a time. */
  private pace(at: number) {
    const gap = at - this.lastFrame;
    // The slower they are, the sooner it gives something up. A gap over a second is a hidden page.
    if (this.lastFrame && gap < 1000)
      this.slow = Math.max(0, this.slow + (gap > 30 ? Math.min(5, gap / 30) : -0.6));
    this.lastFrame = at;
    if (this.slow > 9 && this.thrift < 3) {
      this.slow = 0;
      this.thrift++;
      this.fit();
    }
  }

  private paint() {
    const gl = this.gl,
      n = this.now!,
      look = halls[n.dark ? 'dark' : 'light'],
      s = n.flip ? -1 : 1;
    this.lens = this.swoop || this.zoom ? this.view(this.swoop, this.zoom) : this.still;
    const view = this.lens.matrix;
    // The sun stands behind the player's left shoulder, whichever side they sit on.
    const sun = [-0.46 * s, 0.83, 0.32 * s] as const;
    const sunView = sunlight(sun);
    const models = this.actors.map(model);

    // Shadows first, seen from the sun.
    const want = this.thrift ? 1024 : 2048;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.shadeMap);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadeTo);
    if (this.shadeSize !== want) {
      this.shadeSize = want;
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.DEPTH_COMPONENT24,
        want,
        want,
        0,
        gl.DEPTH_COMPONENT,
        gl.UNSIGNED_INT,
        null,
      );
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadeMap, 0);
    }
    gl.viewport(0, 0, want, want);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 3);
    const shade = this.programs.shade.use();
    shade.mat('uView', sunView);
    gl.bindVertexArray(this.pieceShape);
    this.actors.forEach((a, i) => {
      if (a.alpha < 0.6) return;
      shade.mat('uModel', models[i]!);
      this.shape(a);
    });
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    const [r, g, b] = n.dark ? [0.1, 0.12, 0.18] : [0.36, 0.17, 0.15];
    gl.clearColor(r!, g!, b!, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const units: [string, WebGLTexture][] = [
      ['uMarks', this.marks],
      ['uShade', this.shadeMap],
      ['uGrain', this.grain],
      ['uNames', this.names],
    ];
    units.forEach(([, t], i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, t);
    });
    const lit = (p: Program) => {
      p.use();
      units.forEach(([name], i) => p.int(name, i));
      p.mat('uView', view);
      p.mat('uSunView', sunView);
      p.set('uSun', sun);
      p.set('uEye', this.lens.eye);
      p.set('uPool', [this.king[0], this.king[1], this.pool, 0]);
      p.set('uSoft', 1.5 / want);
      for (const k in look) p.set(k, look[k]!);
      return p;
    };
    const mirrors = this.thrift === 0;
    if (mirrors) this.pieces(lit(this.programs.piece), models, look, -1);
    gl.clear(gl.DEPTH_BUFFER_BIT);

    const floor = lit(this.programs.floor);
    floor.set('uTurn', s);
    floor.set('uBeat', this.beat);
    floor.set('uMirrorOn', mirrors ? 1 : 0);
    floor.set('uRimWide', this.rim);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.bindVertexArray(this.wide);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    const blob = this.programs.blob.use();
    blob.mat('uView', view);
    gl.bindVertexArray(this.quad);
    for (const a of this.actors) {
      const low = Math.max(0, 1 - a.y * 1.6) * a.alpha * (1 - Math.min(1, Math.abs(a.fall)) * 0.6);
      if (low <= 0) continue;
      blob.set('uSpot', [a.x, a.z, foot[Math.abs(a.v)]! * a.size * 1.5, 0.5 * low]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.depthMask(true);
    this.pieces(lit(this.programs.piece), models, look, 1);
  }

  private pieces(p: Program, models: Mat[], look: Record<string, unknown>, mirror: number) {
    const gl = this.gl;
    gl.bindVertexArray(this.pieceShape);
    p.set('uMirror', mirror);
    p.set('uGloss', 1);
    const some = (a: Actor, i: number) => {
      const side = a.v > 0 ? 1 : 2;
      p.set('uBody', look['uBody' + side] as number[]);
      p.set('uVein', look['uVein' + side] as number[]);
      p.set('uRim', look['uRim' + side] as number[]);
      p.set('uSunlit', look['uSunlit' + side] as number);
      p.set('uEdge', look['uEdge' + side] as number);
      p.set('uFade', a.alpha);
      p.set('uGlow', a.glow);
      p.set('uSeed', (a.v + 7) * 0.137);
      p.mat('uModel', models[i]!);
      this.shape(a);
    };
    gl.disable(gl.BLEND);
    this.actors.forEach((a, i) => a.alpha === 1 && some(a, i));
    // Fading ones last, over everything that's staying.
    gl.enable(gl.BLEND);
    this.actors.forEach((a, i) => a.alpha < 1 && some(a, i));
  }

  private shape(a: Actor) {
    const part = this.parts[Math.abs(a.v) - 1]!;
    this.gl.drawElements(this.gl.TRIANGLES, part.count, this.gl.UNSIGNED_SHORT, part.at);
  }
}

function stand(v: number, cell: number): Actor {
  return {
    v,
    cell,
    x: across(cell),
    z: down(cell),
    y: 0,
    toward: 0,
    fall: 0,
    yaw: 0,
    size: 1,
    alpha: 1,
    glow: 0,
  };
}

/** Over it goes, lands, and rocks once. */
export function topple(u: number) {
  if (u < 0.62) return (u / 0.62) ** 2.2;
  const t = (u - 0.62) / 0.38;
  return 1 - Math.sin(Math.PI * t) * 0.07 * (1 - t);
}

/** Knights look across the board a little, so their heads read from either seat. */
const facing = (v: number) => (v > 0 ? Math.PI : 0) + (Math.abs(v) === 2 ? 0.95 : 0);

function model(a: Actor): Mat {
  const kind = Math.abs(a.v),
    size = SIZE * a.size;
  const own = place([0, 1, 0], facing(a.v) + a.yaw, [0, 0, 0], size);
  if (!a.fall) {
    own[12] = a.x;
    own[13] = a.y;
    own[14] = a.z;
    return own;
  }
  // It tips over the edge of its foot, onto its side: foot and head both touch the floor.
  const lean = Math.abs(a.fall) < 0.2 && a.fall < 0 ? a.fall * 3 : a.fall,
    way = a.fall < 0 ? a.toward + Math.PI : a.toward,
    turn = Math.abs(lean) * (Math.PI / 2 + (foot[kind]! - 0.1) / tall[kind]!),
    r = foot[kind]! * a.size,
    c = Math.cos(way),
    s = Math.sin(way);
  // A falling king's foot slides back, so it lies nearer its own square.
  const slip = r - (kind === 6 ? 0.45 * Math.max(0, a.fall) : 0);
  const tip = place([s, 0, -c], turn, [a.x + c * slip, a.y, a.z + s * slip]);
  own[12] = -c * r;
  own[14] = -s * r;
  return mul(tip, own);
}

function sunlight([x, y, z]: readonly [number, number, number]): Mat {
  const l = Math.hypot(x, z),
    d = Math.hypot(l, y),
    ax = -z / l,
    az = x / l,
    k = 1 / 6.4;
  const [fx, fy, fz] = [x / d, y / d, z / d],
    // up = forward x across
    [ux, uy, uz] = [fy * az, fz * ax - fx * az, -fy * ax];
  return new Float32Array([
    ax * k,
    ux * k,
    -fx / 9,
    0,
    0,
    uy * k,
    -fy / 9,
    0,
    az * k,
    uz * k,
    -fz / 9,
    0,
    0,
    0,
    0,
    1,
  ]);
}

class Program {
  private own: WebGLProgram;
  private at = new Map<string, WebGLUniformLocation | null>();
  constructor(
    private gl: WebGL2RenderingContext,
    vertex: string,
    fragment: string,
  ) {
    this.own = gl.createProgram();
    for (const [type, text] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, text.trim());
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw new Error(gl.getShaderInfoLog(shader) ?? 'shader');
      gl.attachShader(this.own, shader);
    }
    gl.linkProgram(this.own);
    if (!gl.getProgramParameter(this.own, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(this.own) ?? 'program');
  }
  use() {
    this.gl.useProgram(this.own);
    return this;
  }
  private where(name: string) {
    let at = this.at.get(name);
    if (at === undefined) this.at.set(name, (at = this.gl.getUniformLocation(this.own, name)));
    return at;
  }
  int(name: string, v: number) {
    this.gl.uniform1i(this.where(name), v);
  }
  mat(name: string, m: Mat) {
    this.gl.uniformMatrix4fv(this.where(name), false, m);
  }
  set(name: string, v: number | readonly number[]) {
    const at = this.where(name),
      gl = this.gl;
    if (!at) return;
    if (typeof v === 'number') gl.uniform1f(at, v);
    else if (v.length === 3) gl.uniform3fv(at, v);
    else gl.uniform4fv(at, v);
  }
}

function texture(gl: WebGL2RenderingContext, filter: number, wrap: number) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(
    gl.TEXTURE_2D,
    gl.TEXTURE_MAG_FILTER,
    filter === gl.LINEAR_MIPMAP_LINEAR ? gl.LINEAR : filter,
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  return t;
}

/** Clouded stone that repeats without a seam. Red runs through a half along the veins. */
function grain(gl: WebGL2RenderingContext) {
  const N = 256,
    data = new Uint8Array(N * N * 4);
  const lattice = (cells: number, seed: number) => {
    let x = seed;
    const v = Array.from({ length: cells * cells }, () => {
      x = (x * 48271) % 2147483647;
      return x / 2147483647;
    });
    return (px: number, py: number) => {
      const fx = (px / N) * cells,
        fy = (py / N) * cells,
        i = Math.floor(fx),
        j = Math.floor(fy),
        u = ease(fx - i),
        w = ease(fy - j);
      const at = (a: number, b: number) =>
        v[(((b % cells) + cells) % cells) * cells + (((a % cells) + cells) % cells)]!;
      return mix(mix(at(i, j), at(i + 1, j), u), mix(at(i, j + 1), at(i + 1, j + 1), u), w);
    };
  };
  const a = [4, 9, 19, 41].map((c, i) => lattice(c, 77 + i * 131)),
    b = [6, 14, 33, 71].map((c, i) => lattice(c, 9001 + i * 733));
  const sum = (f: typeof a, x: number, y: number) =>
    f.reduce((t, g, i) => t + g(x, y) * [0.52, 0.27, 0.14, 0.07][i]!, 0);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const cloud = sum(b, x, y),
        bend = (cloud - 0.5) * 60;
      const vein = sum(a, x + bend, y - bend);
      data.set(
        [vein * 255, Math.max(0, Math.min(1, (cloud - 0.3) * 2.4)) * 255, 0, 255],
        (y * N + x) * 4,
      );
    }
  const t = texture(gl, gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  gl.generateMipmap(gl.TEXTURE_2D);
  const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
  if (sharp) gl.texParameteri(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  return t;
}

/** 1 to 8 and a to h, side by side. */
function names(gl: WebGL2RenderingContext) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.font = '700 56px "Alegreya Sans", "Gill Sans", "Segoe UI", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#fff';
  [...'12345678abcdefgh'].forEach((s, i) => g.fillText(s, i * 64 + 32, 48));
  const t = texture(gl, gl.LINEAR, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
  return t;
}
