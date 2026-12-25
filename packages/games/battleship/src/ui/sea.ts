import { GRID, SHIP_IDS, shipOf, type Dir, type ShipId } from '../fleet';
import type { BoardView, LaidShip, Mark, Volley } from '../rules';
import {
  across,
  centre,
  corner,
  flat,
  isWide,
  lens,
  over,
  unproject,
  type Cam,
  type Frame,
  type Lens,
  type Side,
} from './camera';
import { circle, PLANS, type Pt } from './plans';
import { rewind } from './shown';
import { sound } from './sound';

type Spot = [number, number, number];

/**
 * The sea table: two charts in white trays on a teal table, drawn on a canvas each frame. Model
 * ships ride on the water, shells arc across, a miss throws up a splash, a hit burns, and a ship
 * with every square hit goes down.
 *
 * It is handed only what its screen may know. The other player's ships are in `ships` for nobody
 * until the battle is over, so a hit on their sea is a fire with no ship under it, and shells
 * coming from a fleet this screen can't see start from one fixed point off its edge.
 */
export interface SeaInput {
  /** Whose sea is whose: [near or left, far or right]. */
  ids: [string, string];
  boards: Record<string, BoardView>;
  /** Ships this screen may draw afloat, by owner. */
  ships: Partial<Record<string, readonly LaidShip[]>>;
  log: readonly Volley[];
  seq: number;
  /** Whose screen it is, whose guns are therefore in sight. */
  me: string | null;
  dark: boolean;
  calm: boolean;
  /** The sea to rest on when nothing is happening. Wide frames show both. */
  rest: Side;
  /** Lay the resting sea nearly flat, to aim or to place ships. */
  low: boolean;
  /** Changes with the turn, or when a sea is asked for by name: a scrolled view goes back to rest. */
  key: string;
  /** The square under the finger, the mouse or the keyboard, on their sea. */
  aim: number | null;
  picked: readonly number[];
  /** The ship in hand while placing. */
  held: { id: ShipId; dir: Dir; cells: number[]; illegal: boolean; lifted: boolean } | null;
}

export interface SeaEvents {
  /** Every shell of this volley is down: its marks may be shown and told. */
  onLanded: (seq: number) => void;
  /** The volley is over and the view is back at rest. */
  onDone: (seq: number) => void;
  onWide: (wide: boolean) => void;
  /** The view was scrolled onto the other sea. */
  onSide: (side: Side) => void;
}

interface Model {
  id: ShipId;
  dir: Dir;
  cells: number[];
  /** Height above the water, while a ship is being set down. */
  lift: number;
  /** 0 to 1 as a wreck that was hidden comes into sight. */
  seen: number;
  /** 0 afloat, 1 on the bottom. */
  down: number;
  sinking: boolean;
  gun: number;
  gunTo: number;
  kick: number;
  phase: number;
}

type Kind = 'smoke' | 'trail' | 'spray' | 'fire' | 'bit';
interface Bit {
  kind: Kind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Fall and growth, per second. */
  fall: number;
  grow: number;
  r: number;
  age: number;
  life: number;
}
interface Shell {
  from: [number, number];
  to: [number, number];
  t: number;
  secs: number;
  high: number;
}

const TAU = Math.PI * 2;
const INK = '#20303a';
const FOAM = '#fbfdfc';
const CREAM = '#efe3c8';
const RED = '#b13a28';
const DAY = {
  tray: '#f3efe2',
  side: '#b9b7a8',
  table: '#24636b',
  seam: '#1d545c',
  letter: INK,
  aimed: RED,
  sea: '#dfe9ea',
  wave: '#8eacb6',
  grid: '#5f8492',
  deep: '#cddcdf',
  land: '#c5d3cc',
  miss: '#3f6675',
  smoke: '#8b8a88',
  spray: '#4f7a89',
};
const NIGHT: typeof DAY = {
  tray: '#c9c8bc',
  side: '#85867d',
  table: '#123a41',
  seam: '#0e2f35',
  letter: '#17242b',
  aimed: '#9c2f1f',
  sea: '#23424f',
  wave: '#4d7686',
  grid: '#7298a6',
  deep: '#1c3844',
  land: '#33524f',
  miss: '#f3f8f8',
  smoke: '#4c4f52',
  spray: '#2c5161',
};

// Only the look of the smoke and spray: nothing here reaches the game.
// eslint-disable-next-line no-restricted-properties
const rnd = Math.random;
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mixed = new Map<string, string>();
const mix = (a: string, b: string, t: number) => {
  const key = `${a}${b}${t}`;
  let hex = mixed.get(key);
  if (!hex) {
    const part = (from: string, i: number) => parseInt(from.slice(i, i + 2), 16);
    hex =
      '#' +
      [1, 3, 5]
        .map((i) =>
          Math.round(lerp(part(a, i), part(b, i), t))
            .toString(16)
            .padStart(2, '0'),
        )
        .join('');
    mixed.set(key, hex);
  }
  return hex;
};

/** The outline around some points, for the sides of a solid shape. */
function wrap(points: Pt[]): Pt[] {
  const sorted = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o: Pt, a: Pt, b: Pt) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: Pt[]) => {
    const out: Pt[] = [];
    for (const p of list) {
      while (out.length > 1 && turn(out[out.length - 2]!, out[out.length - 1]!, p) <= 0) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...half(sorted), ...half(sorted.slice().reverse())];
}

/** The same shores on every chart: they say nothing about the ships. */
const COAST = ([0, 1] as const).map((side) =>
  [2, 1, 0].map((band) =>
    Array.from({ length: 13 }, (_, i): Pt => {
      const a = ((i / 12) * Math.PI) / 2;
      const r =
        (1.5 + band * 0.33) * (1 + 0.13 * Math.sin(a * 5 + side * 2) + 0.07 * Math.sin(a * 11));
      return [Math.cos(a) * r * 1.35, Math.sin(a) * r];
    }),
  ),
);
/** The ragged edge of a shell hole: angle, reach. */
const JAG = Array.from({ length: 14 }, (_, i): Pt => [
  (i / 14) * TAU,
  i % 2 ? 0.2 : 0.33 + 0.07 * Math.sin(i * 7),
]);
const FLAMES = [
  { at: 0, k: 1, fill: '#c43e22' },
  { at: -0.13, k: 0.62, fill: '#c43e22' },
  { at: 0.13, k: 0.68, fill: '#c43e22' },
  { at: 0, k: 0.6, fill: '#f0a03a' },
  { at: 0.02, k: 0.3, fill: '#fbe3a2' },
];

/** One line of swell: how far along, how high. */
const RIPPLE = Array.from({ length: 9 }, (_, i): Pt => [
  (i / 8) * 0.95,
  Math.abs(Math.sin((i / 8) * TAU + 0.3)) * 0.075,
]);

/** How firmly the view follows: moves start and stop gently, and a new goal bends the path. */
const SPRING = 6.5;
const PULL_BACK = 0.62;
const FLIGHT_OUT = 1;
const FLIGHT_IN = 0.85;
/** Between two shells of a salvo. */
const SALVO_GAP = 0.16;

export class SeaTable {
  private readonly g: CanvasRenderingContext2D;
  private readonly watch: ResizeObserver;
  private frame: Frame = { w: 0, h: 0, wide: false };
  private dpr = 1;
  private font = 'sans-serif';
  private input: SeaInput | null = null;
  private pal = DAY;

  private cam: Cam = { x: 0, y: 0, span: 12, tilt: 0.3 };
  private goal: Cam = { ...this.cam };
  private readonly speed: Cam = { x: 0, y: 0, span: 0, tilt: 0 };

  private marks: [Mark[], Mark[]] = [[], []];
  private models: [Model[], Model[]] = [[], []];
  private bits: Bit[] = [];
  private shells: Shell[] = [];
  private rings: { x: number; y: number; age: number }[] = [];
  private shake = 0;
  /** Where the table has been scrolled to on an upright screen, or null at rest. */
  private pan: number | null = null;
  private side: Side = 0;

  private seq = 0;
  private queue: Volley[] = [];
  private playing = false;
  /** The local shot that has been fired and not answered yet, and when. */
  private called: { cells: number[]; at: number } | null = null;
  private target: { side: Side; cells: number[] } | null = null;
  private round = 0;
  private waits: { until: number; go: () => void }[] = [];

  private time = 0;
  private last = 0;
  private odd = false;
  /** With motion off: the table has changed since it was last drawn. */
  private stale = true;
  private puffed = 0;
  private raf = 0;
  private gone = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly events: SeaEvents,
  ) {
    this.g = canvas.getContext('2d')!;
    this.watch = new ResizeObserver(() => this.resize());
    this.watch.observe(canvas);
    document.addEventListener('visibilitychange', this.onHide);
    this.raf = requestAnimationFrame(this.tick);
  }

  destroy() {
    this.gone = true;
    this.round++;
    this.watch.disconnect();
    document.removeEventListener('visibilitychange', this.onHide);
    cancelAnimationFrame(this.raf);
  }

  // ── What the screen tells it ───────────────────────────────────────────

  set(input: SeaInput) {
    const first = !this.input;
    if (input.key !== this.input?.key) this.pan = null;
    this.input = input;
    this.stale = true;
    this.pal = input.dark ? NIGHT : DAY;
    if (first || input.seq < this.seq) {
      this.round++;
      this.queue = [];
      this.playing = false;
      this.called = null;
      this.target = null;
      this.seq = input.seq;
    }
    const known = this.queue.at(-1)?.seq ?? this.seq;
    this.queue.push(...input.log.filter((v) => v.seq > known).sort((a, b) => a.seq - b.seq));
    if (this.playing) return;
    if (this.queue.length) {
      if (input.calm || document.hidden) {
        // Nothing is seen to land, but the last volley is still heard.
        const last = this.queue.at(-1)!;
        const hurt = last.shots.some((s) => s.result !== 'miss');
        sound(last.sunk.length ? 'sunk' : hurt ? 'hit' : 'splash');
        this.settleAll();
      } else void this.play();
      return;
    }
    this.show(input.seq, !first);
    this.rest();
    if (first && this.frame.w) this.snap();
  }

  /** Your own shot leaves at once: the view draws back and the guns come round before it's answered. */
  call(cells: number[]) {
    const input = this.input;
    if (!input || input.calm || this.playing) return;
    this.pan = null;
    this.called = { cells, at: this.time };
    this.target = { side: 1, cells };
    this.goal = across(this.frame);
    this.train(cells);
  }

  /** The shot was refused. */
  recall() {
    if (this.playing) return;
    this.called = null;
    this.target = null;
    this.rest();
  }

  /** Upright screens scroll from one sea to the other. `glide` is the speed left in a flick. */
  scroll(pixels: number, glide = 0): boolean {
    if (this.frame.wide || this.playing || this.called || !this.input) return false;
    const square = this.frame.w / this.cam.span;
    const far = flat(this.frame, 1);
    const near = flat(this.frame, 0);
    const to = (y: number) => Math.max(far.y, Math.min(near.y, y));
    const calm = this.input.calm;
    this.stale = true;
    this.cam.y = to(this.cam.y - pixels / square);
    this.speed.y = calm ? 0 : -glide / square;
    this.pan = to(this.cam.y + this.speed.y * 0.3);
    this.goal = { ...near, y: this.pan };
    if (calm) this.snap();
    const side: Side = this.pan < (far.y + near.y) / 2 ? 1 : 0;
    if (side !== this.side) {
      this.side = side;
      this.events.onSide(side);
    }
    return true;
  }

  /** Where a point on the screen falls on a sea, in squares from its corner. Off the sea counts too. */
  spot(side: Side, clientX: number, clientY: number): [number, number] {
    const box = this.canvas.getBoundingClientRect();
    const k = this.frame.w / (box.width || 1);
    const [x, y] = unproject(
      this.cam,
      this.frame,
      (clientX - box.left) * k,
      (clientY - box.top) * k,
    );
    const [ox, oy] = corner(this.frame, side);
    return [x - ox, y - oy];
  }

  // ── Playing a volley ───────────────────────────────────────────────────

  private wait(secs: number): Promise<void> {
    return new Promise((go) => this.waits.push({ until: this.time + secs, go }));
  }

  private readonly onHide = () => {
    if (document.hidden && this.playing) this.settleAll();
  };

  /** Skips to the end: nobody is looking, or motion is off. */
  private settleAll() {
    this.round++;
    this.waits = [];
    this.shells = [];
    this.bits = [];
    this.rings = [];
    this.called = null;
    this.target = null;
    this.playing = false;
    const seq = this.queue.at(-1)?.seq ?? this.seq;
    this.queue = [];
    this.show(seq, false);
    this.rest();
    this.events.onLanded(seq);
    this.events.onDone(seq);
  }

  private async play() {
    const round = ++this.round;
    this.playing = true;
    this.pan = null;
    for (;;) {
      const volley = this.queue[0];
      if (!volley || !this.input) break;
      this.show(volley.seq - 1, false);
      if (!(await this.fly(volley, round))) return;
      this.queue.shift();
      this.show(volley.seq, false);
      this.events.onDone(volley.seq);
    }
    this.playing = false;
    this.rest();
  }

  /** One volley, gun to splash. False when it was cut short. */
  private async fly(volley: Volley, round: number): Promise<boolean> {
    const input = this.input!;
    const side: Side = volley.at === input.ids[1] ? 1 : 0;
    const f = this.frame;
    const cells = volley.shots.map((s) => s.cell);
    const mine = volley.by === input.me;
    const stopped = () => this.round !== round;
    this.target = { side, cells };

    let muzzle: [number, number][];
    if (mine) {
      const early = this.called ? this.time - this.called.at : 0;
      if (!this.called) this.goal = across(f);
      this.called = null;
      const firing = this.train(cells);
      await this.wait(Math.max(0, PULL_BACK - early));
      if (stopped()) return false;
      muzzle = cells.map((cell, i) => {
        const ship = firing[i % Math.max(1, firing.length)];
        return ship ? this.muzzle(ship, cell) : this.gate(0);
      });
      // Each ship's smoke goes up where and when its own shell leaves.
      firing.forEach((ship, i) =>
        this.waits.push({
          until: this.time + i * SALVO_GAP,
          go: () => {
            this.flash(ship, muzzle[i]!);
            sound('gun');
          },
        }),
      );
    } else {
      this.goal = over(f, side);
      await this.wait(0.45);
      if (stopped()) return false;
      // On a screen that hides both fleets, and for shells coming at yours: guns over the horizon.
      sound('far');
      muzzle = cells.map((_, i) => {
        const [x, y] = this.gate(side ? 0 : 1);
        return f.wide
          ? [x, y + (i - (cells.length - 1) / 2)]
          : [x + (i - (cells.length - 1) / 2), y];
      });
    }

    const secs = mine ? FLIGHT_OUT : FLIGHT_IN;
    const start = this.time;
    cells.forEach((cell, i) => {
      this.shells.push({
        from: muzzle[i]!,
        to: centre(f, side, cell),
        t: (-i * SALVO_GAP) / secs,
        secs,
        high: f.wide ? 4.2 : 3.6,
      });
    });
    await this.wait(secs * 0.35);
    if (stopped()) return false;
    this.goal = cells.length === 1 ? over(f, side, cells[0], 0.72) : over(f, side, undefined, 0.94);
    for (const [i, shot] of volley.shots.entries()) {
      await this.wait(start + secs + i * SALVO_GAP - this.time);
      if (stopped()) return false;
      const [x, y] = centre(f, side, shot.cell);
      this.marks[side][shot.cell] = shot.result === 'miss' ? 'miss' : 'hit';
      if (shot.result === 'miss') this.splash(x, y);
      else this.burst(x, y, shot.result === 'sunk');
      sound(shot.result === 'miss' ? 'splash' : 'hit');
    }
    this.target = null;
    this.events.onLanded(volley.seq);

    for (const wreck of volley.sunk) {
      let model = this.models[side].find((m) => m.id === wreck.id);
      if (!model) {
        model = make(wreck);
        model.seen = 0;
        this.models[side].push(model);
      }
      this.goal = over(f, side, wreck.cells[wreck.cells.length >> 1], f.wide ? 0.74 : 0.68);
      await this.wait(0.5);
      if (stopped()) return false;
      model.sinking = true;
      sound('sunk');
      for (let i = 0; i < 7; i++) {
        const at = centre(f, side, wreck.cells[Math.floor(rnd() * wreck.cells.length)]!);
        this.burst(at[0], at[1], i % 3 === 0);
        await this.wait(0.25);
        if (stopped()) return false;
      }
      for (const cell of wreck.cells) this.marks[side][cell] = 'sunk';
    }
    await this.wait(volley.sunk.length ? 0.75 : 0.85);
    return !stopped();
  }

  /** One fixed point off a sea's outer edge. It never depends on where a ship is. */
  private gate(side: Side): [number, number] {
    const [x, y] = corner(this.frame, side);
    if (this.frame.wide) return side ? [x + 10.4, y + 5] : [x - 0.4, y + 5];
    return side ? [x + 5, y - 0.6] : [x + 5, y + 10.6];
  }

  /** Turns your guns on the target. Returns the ships that will fire. */
  private train(cells: number[]): Model[] {
    const afloat = this.models[0].filter((m) => !m.down);
    const armed = afloat.filter((m) => PLANS[m.id].guns.length);
    const firing = (cells.length > 1 || !armed.length ? afloat : armed).slice(0, cells.length);
    for (const [i, m] of [...firing, ...afloat.filter((a) => !firing.includes(a))].entries()) {
      const [x, y] = this.middle(0, m);
      const [tx, ty] = centre(this.frame, 1, cells[i % cells.length]!);
      m.gunTo = Math.atan2(ty - y, tx - x);
    }
    return firing;
  }

  /** Where a ship's shell leaves it: the end of the barrels nearest the target, or its deck. */
  private muzzle(m: Model, cell: number): [number, number] {
    const [tx, ty] = centre(this.frame, 1, cell);
    const [x, y] = centre(this.frame, 0, m.cells[0]!);
    const far = (p: readonly number[]) => Math.hypot(p[0]! - tx, p[1]! - ty);
    const ends = PLANS[m.id].guns.map(({ u, r }): [number, number] => [
      (m.dir === 'v' ? x : x - 0.5 + u) + Math.cos(m.gunTo) * r * 2.1,
      (m.dir === 'v' ? y - 0.5 + u : y) + Math.sin(m.gunTo) * r * 2.1,
    ]);
    return ends.sort((a, b) => far(a) - far(b))[0] ?? this.middle(0, m);
  }

  private middle(side: Side, m: { cells: number[] }): [number, number] {
    const a = centre(this.frame, side, m.cells[0]!);
    const b = centre(this.frame, side, m.cells[m.cells.length - 1]!);
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  }

  /** Puts the marks and ships as they stood after volley `seq`. */
  private show(seq: number, moving: boolean) {
    const input = this.input;
    if (!input) return;
    this.seq = seq;
    const boards = rewind(input.boards, input.log, seq);
    for (const side of [0, 1] as const) {
      const id = input.ids[side];
      const board = boards[id];
      this.marks[side] = [...(board?.cells ?? [])];
      const wrecks = board?.wrecks ?? [];
      const sunk = new Set(wrecks.map((w) => w.id));
      const laid = new Map<ShipId, LaidShip>();
      for (const ship of [...(input.ships[id] ?? []), ...wrecks]) laid.set(ship.id, ship);
      this.models[side] = SHIP_IDS.flatMap((shipId) => {
        const ship = laid.get(shipId);
        if (!ship) return [];
        let model = this.models[side].find((m) => m.id === shipId);
        if (!model || model.dir !== ship.dir || model.cells[0] !== ship.cells[0]) {
          model = make(ship);
          if (moving && !input.calm) model.lift = 0.9;
        }
        if (sunk.has(shipId)) {
          model.seen = 1;
          if (!model.sinking) model.down = 1;
        } else {
          model.down = 0;
          model.sinking = false;
        }
        return [model];
      });
    }
  }

  private rest() {
    const input = this.input;
    if (!input || this.called) return;
    if (this.pan !== null && !this.frame.wide) {
      this.goal = { ...flat(this.frame, 0), y: this.pan };
      return;
    }
    this.side = input.rest;
    this.goal = input.low ? flat(this.frame, input.rest) : over(this.frame, input.rest);
    if (input.calm) this.snap();
  }

  private snap() {
    Object.assign(this.cam, this.goal);
    Object.assign(this.speed, { x: 0, y: 0, span: 0, tilt: 0 });
  }

  private resize() {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (!w || !h || (w === this.frame.w && h === this.frame.h)) return;
    const first = !this.frame.w;
    const wide = isWide(w, h);
    const turned = wide !== this.frame.wide;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.font = getComputedStyle(this.canvas).fontFamily;
    this.frame = { w, h, wide };
    if (first || turned) {
      this.events.onWide(wide);
      // The seas have moved, so anything in the air belongs to the old places.
      if (this.playing) this.settleAll();
      this.bits = [];
      this.rings = [];
      this.pan = null;
    }
    if (!this.playing) this.rest();
    // A small change of size mid-game must never jerk the view: only a new layout may jump.
    if (first || turned) this.snap();
    this.draw();
  }

  // ── Smoke, water and fire ──────────────────────────────────────────────

  private puff(bit: Partial<Bit> & Pick<Bit, 'kind' | 'x' | 'y' | 'z' | 'r' | 'life'>) {
    if (this.bits.length < 900)
      this.bits.push({ vx: 0, vy: 0, vz: 0, fall: 0, grow: 0, age: 0, ...bit });
  }

  private flash(m: Model, [x, y]: [number, number]) {
    const c = Math.cos(m.gunTo);
    const s = Math.sin(m.gunTo);
    m.kick = 1;
    for (let i = 0; i < 9; i++) {
      const v = 1 + rnd() * 2;
      const slow = 0.4 + rnd();
      this.puff({
        kind: 'fire',
        x: x + c * 0.08,
        y: y + s * 0.08,
        z: 0.4,
        vx: c * v,
        vy: s * v,
        vz: rnd(),
        r: 0.1 + rnd() * 0.1,
        life: 0.25 + rnd() * 0.15,
      });
      this.puff({
        kind: 'smoke',
        x: x + c * 0.16,
        y: y + s * 0.16,
        z: 0.4,
        vx: c * slow,
        vy: s * slow,
        vz: 0.3 + rnd() * 0.3,
        r: 0.11 + rnd() * 0.1,
        life: 0.8 + rnd() * 0.5,
      });
    }
  }

  private splash(x: number, y: number) {
    for (let i = 0; i < 26; i++) {
      const a = rnd() * TAU;
      const r = rnd() * 0.13;
      this.puff({
        kind: 'spray',
        x: x + Math.cos(a) * r,
        y: y + Math.sin(a) * r,
        z: 0.05,
        vx: Math.cos(a) * (0.15 + rnd() * 0.45),
        vy: Math.sin(a) * (0.15 + rnd() * 0.4),
        vz: 1.4 + rnd() * 2.7,
        fall: -5.2,
        r: 0.06 + rnd() * 0.1,
        life: 0.75 + rnd() * 0.55,
      });
    }
    for (const late of [0, 0.16, 0.34]) this.rings.push({ x, y, age: -late });
  }

  private burst(x: number, y: number, big: boolean) {
    this.shake = big ? 9 : 5;
    for (let i = 0; i < (big ? 26 : 14); i++) {
      const a = rnd() * TAU;
      this.puff({
        kind: 'fire',
        x,
        y,
        z: 0.3,
        vx: Math.cos(a) * rnd() * 1.1,
        vy: Math.sin(a) * rnd() * 1.1,
        vz: rnd() * 2,
        r: 0.12 + rnd() * 0.17,
        grow: -0.1,
        life: 0.3 + rnd() * 0.35,
      });
    }
    for (let i = 0; i < (big ? 9 : 7); i++) {
      const a = rnd() * TAU;
      this.puff({
        kind: 'bit',
        x,
        y,
        z: 0.3,
        vx: Math.cos(a) * (0.5 + rnd() * 1.5),
        vy: Math.sin(a) * (0.5 + rnd() * 1.5),
        vz: 1.5 + rnd() * 2.5,
        fall: -6,
        r: 0.035 + rnd() * 0.05,
        life: 1.1,
      });
    }
    for (let i = 0; i < (big ? 16 : 8); i++)
      this.puff({
        kind: 'smoke',
        x: x + (rnd() - 0.5) * 0.4,
        y: y + (rnd() - 0.5) * 0.4,
        z: 0.4,
        vx: 0.15 + rnd() * 0.3,
        vz: 0.6 + rnd() * 0.9,
        r: 0.12 + rnd() * 0.12,
        grow: 0.1,
        life: 1.1 + rnd() * 0.9,
      });
  }

  // ── Each frame ─────────────────────────────────────────────────────────

  private readonly tick = (ms: number) => {
    if (this.gone) return;
    this.raf = requestAnimationFrame(this.tick);
    if (!this.input || !this.frame.w) {
      this.last = ms;
      return;
    }
    const passed = (ms - this.last) / 1000;
    // Motion off, and nothing to finish: the picture stands as it is until something changes.
    if (this.input.calm && !this.playing && !this.bits.length && !this.rings.length) {
      this.last = ms;
      if (!this.stale) return;
      this.stale = false;
      this.step(0);
      this.models.flat().forEach((m) => (m.seen = 1));
      return this.draw();
    }
    // With only the swell and the smoke moving, half the frames are plenty.
    this.odd = !this.odd;
    if (this.odd && passed < 0.03 && !this.lively()) return;
    this.last = ms;
    // Behind by a volley or more (a bot on a streak): play a little faster to catch up.
    this.step(Math.min(0.1, Math.max(0, passed)) * (this.queue.length > 1 ? 1.6 : 1));
    this.draw();
  };

  private lively() {
    if (this.playing || this.called || this.shells.length || this.input?.held) return true;
    if (this.input?.aim !== null) return true;
    if (this.models[0].some((m) => m.lift > 0)) return true;
    return (['x', 'y', 'span', 'tilt'] as const).some((k) => Math.abs(this.speed[k]) > 0.01);
  }

  private step(dt: number) {
    this.time += dt;
    // After a late frame the view carries on from where it was, rather than jumping to catch up.
    const h = Math.min(dt, 0.034) / 4;
    for (const k of ['x', 'y', 'span', 'tilt'] as const) {
      for (let i = 0; i < 4; i++) {
        this.speed[k] +=
          ((this.goal[k] - this.cam[k]) * SPRING * SPRING - 2 * SPRING * this.speed[k]) * h;
        this.cam[k] += this.speed[k] * h;
      }
    }
    for (const b of this.bits) {
      b.age += dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      b.vz += b.fall * dt;
      b.r = Math.max(0, b.r + b.grow * dt);
    }
    this.bits = this.bits.filter((b) => b.age < b.life && b.z > -0.15);
    for (const r of this.rings) r.age += dt;
    this.rings = this.rings.filter((r) => r.age < 1.5);
    for (const s of this.shells) {
      s.t += dt / s.secs;
      if (s.t > 0 && rnd() < 0.8)
        this.puff({ kind: 'trail', ...inFlight(s), r: 0.05, grow: 0.05, life: 0.45 });
    }
    this.shells = this.shells.filter((s) => s.t < 1);
    for (const m of [...this.models[0], ...this.models[1]]) {
      m.gun = lerp(m.gun, m.gunTo, 1 - Math.exp(-dt * 5));
      m.kick *= Math.exp(-dt * 7);
      m.seen = Math.min(1, m.seen + dt * 2.5);
      if (m.sinking && m.down < 1) m.down = Math.min(1, m.down + dt / 2.2);
      if (m.lift > 0) {
        m.lift -= dt * 3.2;
        if (m.lift <= 0) {
          m.lift = 0;
          const [x, y] = this.middle(0, m);
          this.rings.push({ x, y, age: 0 });
        }
      }
    }
    this.puffed += dt;
    if (this.puffed > 0.24 && !this.input?.calm) {
      this.puffed = 0;
      for (const side of [0, 1] as const)
        this.marks[side].forEach((mark, cell) => {
          if (mark !== 'hit') return;
          const [x, y] = centre(this.frame, side, cell);
          this.puff({
            kind: 'smoke',
            x: x + (rnd() - 0.5) * 0.12,
            y,
            z: 0.65,
            vx: 0.16 + rnd() * 0.1,
            vz: 0.5 + rnd() * 0.18,
            r: 0.085 + rnd() * 0.04,
            grow: 0.075,
            life: 1.5 + rnd() * 0.4,
          });
        });
    }
    const due = this.waits.filter((w) => w.until <= this.time);
    if (due.length) {
      this.waits = this.waits.filter((w) => w.until > this.time);
      for (const w of due) w.go();
    }
  }

  // ── Drawing ────────────────────────────────────────────────────────────

  /** The view being drawn: set at the start of every frame. */
  private at: Lens = lens(this.cam, this.frame);

  /** Whether any of a patch of table shows. Room is left above for masts and smoke. */
  private inView(x: number, y: number, w: number, h: number) {
    const points = this.rect(x, y, w, h);
    const { frame } = this;
    return (
      points.some((p) => p[0] > 0) &&
      points.some((p) => p[0] < frame.w) &&
      points.some((p) => p[1] > 0) &&
      points.some((p) => p[1] < frame.h + this.thick(2))
    );
  }

  /** A line's width for this zoom, given in squares. */
  private thick(squares: number, least = 1) {
    return Math.max(least, (this.frame.w / this.cam.span) * squares);
  }

  private path(points: readonly (readonly number[])[], close = true) {
    const { g } = this;
    g.beginPath();
    points.forEach((p, i) => (i ? g.lineTo(p[0]!, p[1]!) : g.moveTo(p[0]!, p[1]!)));
    if (close) g.closePath();
  }

  private rect(x: number, y: number, w: number, h: number, z = 0): Pt[] {
    return (
      [
        [x, y],
        [x + w, y],
        [x + w, y + h],
        [x, y + h],
      ] as Pt[]
    ).map(([a, b]) => this.at(a, b, z).slice(0, 2) as Pt);
  }

  private draw() {
    const { g, input } = this;
    if (!input || !this.frame.w) return;
    const { w, h } = this.frame;
    this.at = lens(this.cam, this.frame);
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.fillStyle = this.pal.table;
    g.fillRect(0, 0, w, h);
    if (this.shake > 0.2) {
      g.translate((rnd() - 0.5) * this.shake, (rnd() - 0.5) * this.shake);
      this.shake *= 0.86;
    }
    g.strokeStyle = this.pal.seam;
    g.lineWidth = 2;
    for (let x = -40; x <= 40; x += 2.6) {
      this.path([this.at(x, -22), this.at(x, 14)], false);
      g.stroke();
    }
    this.board(1);
    this.board(0);
    this.pieces(1);
    this.pieces(0);
    this.air();
  }

  private board(side: Side) {
    const { g, pal } = this;
    const [x, y] = corner(this.frame, side);
    const m = 0.62;
    if (!this.inView(x - m, y - m, 11.4, 11.6)) return;
    const calm = this.input!.calm;
    const time = calm ? 0 : this.time;

    const top = this.rect(x - m, y - m, 10 + 2 * m, 10 + 2 * m);
    g.fillStyle = 'rgba(0,0,0,.32)';
    this.path(this.rect(x - m + 0.12, y - m + 0.25, 10 + 2 * m + 0.15, 10 + 2 * m + 0.35, -0.72));
    g.fill();
    g.fillStyle = pal.side;
    this.path(wrap([...top, ...this.rect(x - m, y - m, 10 + 2 * m, 10 + 2 * m, -0.7)]));
    g.fill();
    g.fillStyle = pal.tray;
    this.path(top);
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 1.5;
    g.stroke();

    const water = this.rect(x, y, 10, 10);
    g.fillStyle = pal.sea;
    this.path(water);
    g.fill();
    g.save();
    g.clip();

    g.fillStyle = pal.deep;
    this.path(
      Array.from({ length: 31 }, (_, i) => {
        const a = (i / 30) * TAU;
        const k = 3.1 + 0.4 * Math.sin(a * 3 + side) + 0.25 * Math.sin(a * 5);
        return this.at(x + 5.4 + Math.cos(a) * k * 1.2, y + 5.6 + Math.sin(a) * k);
      }),
    );
    g.fill();

    const cx = side ? x + 10 : x;
    const out = side ? -1 : 1;
    COAST[side]!.forEach((line, i) => {
      this.path([this.at(cx, y), ...line.map(([u, v]) => this.at(cx + u * out, y + v))]);
      if (i === 2) {
        g.fillStyle = pal.land;
        g.fill();
      }
      g.strokeStyle = pal.grid;
      g.globalAlpha = i === 2 ? 1 : 0.55;
      g.lineWidth = i === 2 ? 1.6 : 1;
      g.stroke();
      g.globalAlpha = 1;
    });

    // The compass rose.
    const kx = x + (side ? 1.9 : 8.1);
    const ky = y + 8;
    g.globalAlpha = 0.5;
    g.fillStyle = g.strokeStyle = pal.wave;
    g.lineWidth = 1.2;
    for (const [reach, start, waist] of [
      [0.95, Math.PI / 4, 0.22],
      [1.5, 0, 0.3],
    ] as const)
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + start;
        for (const d of [-1, 1]) {
          const b = a + (d * Math.PI) / 4;
          this.path([
            this.at(kx + Math.cos(a) * reach, ky + Math.sin(a) * reach),
            this.at(kx + Math.cos(b) * waist, ky + Math.sin(b) * waist),
            this.at(kx, ky),
          ]);
          if (d < 0) g.fill();
          g.stroke();
        }
      }
    g.globalAlpha = 1;

    // Engraved swell, drifting.
    g.strokeStyle = pal.wave;
    g.lineWidth = this.thick(0.028);
    g.beginPath();
    for (let row = 0; row < 20; row++) {
      const yy = y + 0.25 + row * 0.5;
      const height = this.at(x, yy)[1];
      if (height < -9 || height > this.frame.h + 9) continue;
      for (let n = 0; n < 7; n++) {
        const jitter = Math.sin(row * 12.9 + n * 78.2) * 0.5 + 0.5;
        const xx = x + ((n * 1.6 + jitter * 1.4 + time * (0.1 + 0.05 * (row % 3))) % 11.2) - 0.6;
        const bob = Math.sin(time * 0.9 + row + n) * 0.05;
        RIPPLE.forEach(([along, up], i) => {
          const p = this.at(xx + along, yy + bob - up);
          if (i) g.lineTo(p[0], p[1]);
          else g.moveTo(p[0], p[1]);
        });
      }
    }
    g.stroke();

    g.strokeStyle = pal.grid;
    g.lineWidth = 1;
    g.globalAlpha = 0.75;
    g.beginPath();
    for (let i = 1; i < GRID; i++)
      for (const [a, b] of [
        [this.at(x + i, y), this.at(x + i, y + 10)],
        [this.at(x, y + i), this.at(x + 10, y + i)],
      ] as const) {
        g.moveTo(a[0], a[1]);
        g.lineTo(b[0], b[1]);
      }
    g.stroke();
    g.globalAlpha = 1;

    for (const model of this.models[side]) if (model.down) this.wreck(side, model);
    const aimed = this.sights(side);

    g.strokeStyle = FOAM;
    for (const r of this.rings) {
      if (r.age <= 0) continue;
      const t = r.age / 1.5;
      g.globalAlpha = 1 - t;
      g.lineWidth = 2.4 * (1 - t) + 0.6;
      this.path(circle(r.x, r.y, t * 1.15, 24).map(([a, b]) => this.at(a, b)));
      g.stroke();
    }
    g.globalAlpha = 1;
    g.restore();
    g.strokeStyle = INK;
    g.lineWidth = 2;
    this.path(water);
    g.stroke();

    // On the small table of a phone's results the letters would only crowd the ships.
    if (this.thick(1) < 18) return;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `800 ${Math.max(10, Math.min(32, this.thick(0.36)))}px ${this.font}`;
    for (let i = 0; i < GRID; i++) {
      const a = this.at(x + i + 0.5, y - 0.31);
      const b = this.at(x - 0.31, y + i + 0.5);
      g.fillStyle = aimed.some((cell) => cell % GRID === i) ? pal.aimed : pal.letter;
      g.fillText('ABCDEFGHIJ'[i]!, a[0], a[1]);
      g.fillStyle = aimed.some((cell) => Math.floor(cell / GRID) === i) ? pal.aimed : pal.letter;
      g.fillText(String(i + 1), b[0], b[1]);
    }
  }

  /** The squares being aimed at, fired on or covered by the ship in hand. Returns them. */
  private sights(side: Side): number[] {
    const { g } = this;
    const input = this.input!;
    if (side === 0 && input.held) {
      const { cells, illegal } = input.held;
      const [x, y] = corner(this.frame, 0);
      g.fillStyle = illegal ? RED : this.pal.table;
      g.globalAlpha = illegal ? 0.5 : 0.3;
      for (const cell of cells) {
        this.path(this.rect(x + (cell % GRID), y + Math.floor(cell / GRID), 1, 1));
        g.fill();
      }
      g.globalAlpha = 1;
      return cells;
    }
    if (this.target?.side === side) {
      for (const cell of this.target.cells)
        this.reticle(side, cell, 1, this.target.cells.length === 1);
      return this.target.cells;
    }
    if (input.calm) this.latest(side);
    if (side === 0) return [];
    for (const cell of input.picked) this.reticle(1, cell, 1, false);
    if (input.aim === null || this.marks[1][input.aim] !== 'blank') return [];
    this.reticle(1, input.aim, 0.8, true);
    return [input.aim];
  }

  /** With motion off nobody sees a shell land, so the squares of the last volley are outlined. */
  private latest(side: Side) {
    const { g } = this;
    const input = this.input!;
    const last = input.log.find((v) => v.seq === this.seq);
    if (last?.at !== input.ids[side]) return;
    const [x, y] = corner(this.frame, side);
    g.strokeStyle = this.pal.letter === INK ? INK : FOAM;
    g.lineWidth = this.thick(0.07, 2.4);
    for (const { cell } of last.shots) {
      this.path(
        this.rect(x + (cell % GRID) + 0.04, y + Math.floor(cell / GRID) + 0.04, 0.92, 0.92),
      );
      g.stroke();
    }
  }

  private reticle(side: Side, cell: number, alpha: number, bars: boolean) {
    const { g } = this;
    const [x, y] = centre(this.frame, side, cell);
    const [ox, oy] = corner(this.frame, side);
    if (bars && side === 1) {
      g.globalAlpha = 0.2 * alpha;
      g.fillStyle = RED;
      this.path(this.rect(ox, y - 0.5, 10, 1));
      g.fill();
      this.path(this.rect(x - 0.5, oy, 1, 10));
      g.fill();
    }
    const e = 0.46 + (this.input!.calm ? 0 : 0.03 * Math.sin(this.time * 6));
    g.globalAlpha = alpha;
    g.lineWidth = this.thick(0.07, 2.4);
    g.strokeStyle = this.input!.dark ? '#ff8a6b' : RED;
    for (const [sx, sy] of [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ] as const) {
      this.path(
        [
          this.at(x + sx * e, y + sy * (e - 0.17)),
          this.at(x + sx * e, y + sy * e),
          this.at(x + sx * (e - 0.17), y + sy * e),
        ],
        false,
      );
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  /** Places points on a ship, given along it from the bow, across it, and up from the water. */
  private aboard(side: Side, m: Model): (u: number, v: number, z?: number) => Spot {
    const o = centre(this.frame, side, m.cells[0]!);
    const time = this.input!.calm ? 0 : this.time;
    const roll = (time ? Math.sin(time * 1.1 + m.phase) * 0.035 : 0) + m.down * 0.75;
    const pitch = m.down * 0.33;
    const bob = time ? Math.sin(time * 0.9 + m.phase) * 0.025 : 0;
    const c = Math.cos(roll);
    const s = Math.sin(roll);
    const slope = Math.sin(pitch) * (m.phase > 3 ? 1 : -1);
    const height = bob - m.down + m.lift;
    const middle = m.cells.length / 2;
    return (u, v, z = 0) => {
      const across = v * c - z * s;
      const up = Math.max(0, z * c + v * s * 0.6 + (u - middle) * slope + height);
      return m.dir === 'v'
        ? [o[0] + across, o[1] - 0.5 + u, up]
        : [o[0] - 0.5 + u, o[1] + across, up];
    };
  }

  /** What's left under the water. */
  private wreck(side: Side, m: Model) {
    const { g } = this;
    const plan = PLANS[m.id];
    const aboard = this.aboard(side, m);
    const line = (k: number) =>
      plan.hull.map(([u, v]) => {
        const p = aboard((u - plan.len / 2) * (1 + (k - 1) * 0.22) + plan.len / 2, v * k);
        return this.at(p[0], p[1]);
      });
    g.globalAlpha = clamp01(m.down) * 0.5;
    g.fillStyle = '#0f2029';
    this.path(line(1));
    g.fill();
    g.strokeStyle = this.pal.grid;
    g.lineWidth = 1;
    for (const k of [1.35, 1.7]) {
      this.path(line(k));
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  /** Ships, fires and splashes on one sea, far to near. */
  private pieces(side: Side) {
    const input = this.input!;
    const todo: [number, () => void][] = [];
    const aboard = new Set<number>();
    const moving = side === 0 && input.held?.id;
    for (const m of this.models[side]) {
      if (m.down >= 1 || m.id === moving) continue;
      for (const cell of m.cells) aboard.add(cell);
      const [mx, my] = this.middle(side, m);
      const reach = m.cells.length / 2 + 0.5;
      if (!this.inView(mx - reach, my - reach, reach * 2, reach * 2)) continue;
      todo.push([
        this.middle(side, m)[1] + (m.dir === 'v' ? -0.4 : 0),
        () => {
          this.ship(side, m);
          if (m.down > 0.35) return;
          const deck =
            PLANS[m.id].deck + (input.calm ? 0 : Math.sin(this.time * 0.9 + m.phase) * 0.025);
          for (const cell of m.cells)
            if (this.marks[side][cell] === 'hit') this.fire(side, cell, deck, true);
        },
      ]);
    }
    if (side === 0 && input.held?.cells.length) {
      const held = make({ id: input.held.id, dir: input.held.dir, cells: input.held.cells });
      held.lift = input.held.lifted ? 0.45 : 0.05;
      todo.push([99, () => this.ship(0, held, input.held!.lifted ? 1 : 0.6)]);
    }
    this.marks[side].forEach((mark, cell) => {
      const y = centre(this.frame, side, cell)[1];
      if (mark === 'miss') todo.push([y - 0.3, () => this.miss(side, cell)]);
      else if (mark === 'hit' && !aboard.has(cell))
        todo.push([y, () => this.fire(side, cell, 0.05, false)]);
    });
    todo.sort((a, b) => a[0] - b[0]).forEach(([, go]) => go());
  }

  private ship(side: Side, m: Model, fade = 1) {
    const { g } = this;
    const plan = PLANS[m.id];
    const top = mix(plan.wood, '#101418', this.input!.dark ? 0.18 : 0);
    const flank = mix(plan.wood, '#1c100a', 0.5);
    const lw = this.thick(0.028);
    const aboard = this.aboard(side, m);
    const pts = (p: readonly Pt[], z: number) =>
      p.map(([u, v]): Pt => {
        const [x, y] = this.at(...aboard(u, v, z));
        return [x, y];
      });
    const alpha = (m.down ? clamp01(3 - 3 * m.down) : clamp01(m.seen)) * fade;

    g.globalAlpha = alpha * 0.28;
    g.fillStyle = '#08161d';
    const off = m.lift * 0.5;
    this.path(
      plan.hull.map(([u, v]) => {
        const p = aboard(u, v);
        return this.at(p[0] + 0.13 + off, p[1] + 0.17 + off);
      }),
    );
    g.fill();
    if (!m.lift) {
      g.globalAlpha = alpha * 0.75;
      g.strokeStyle = FOAM;
      g.lineWidth = lw * 2.2;
      this.path(
        plan.hull.map(([u, v]) => {
          const p = aboard((u - plan.len / 2) * 1.03 + plan.len / 2, v * 1.13);
          return this.at(p[0], p[1]);
        }),
      );
      g.stroke();
    }

    g.globalAlpha = alpha;
    g.lineJoin = 'round';
    const solid = (
      low: readonly Pt[],
      high: readonly Pt[],
      z0: number,
      z1: number,
      lid: string,
      wall: string,
    ) => {
      const up = pts(high, z1);
      g.strokeStyle = INK;
      g.lineWidth = lw;
      g.fillStyle = wall;
      this.path(wrap([...pts(low, z0), ...up]));
      g.fill();
      g.stroke();
      g.fillStyle = lid;
      this.path(up);
      g.fill();
      g.stroke();
    };
    const line = (p: Pt[], z: number, color: string, w = 1, dash: number[] = []) => {
      g.strokeStyle = color;
      g.lineWidth = lw * w;
      g.setLineDash(dash.map((d) => this.thick(d)));
      this.path(pts(p, z), false);
      g.stroke();
      g.setLineDash([]);
    };

    const { len, deck } = plan;
    const keel = plan.hull.map(([u, v]): Pt => [(u - len / 2) * 0.96 + len / 2, v * 0.8]);
    solid(keel, plan.hull, 0, deck, top, flank);
    const plank = mix(top, '#1c100a', 0.28);
    if (m.id === 'carrier') {
      line(
        [
          [0.4, 0.22],
          [4.7, -0.02],
        ],
        deck,
        CREAM,
        1.5,
        [0.16, 0.12],
      );
      line(
        [
          [0.35, -0.2],
          [2.6, -0.2],
        ],
        deck,
        CREAM,
        1,
        [0.1, 0.1],
      );
      line(
        [
          [0.35, 0.02],
          [2, 0.02],
        ],
        deck,
        plank,
      );
    } else
      for (const v of [-0.12, 0, 0.12])
        line(
          [
            [len * 0.2, v],
            [len * 0.9, v],
          ],
          deck,
          plank,
          0.7,
        );

    const works = mix(top, '#20140d', 0.24);
    const todo: [number, () => void][] = plan.works.map((w) => [
      w.at[0]![1] + w.from * 3,
      () => solid(w.at, w.at, w.from, w.to, works, mix(works, '#0c0705', 0.45)),
    ]);
    for (const gun of plan.guns)
      todo.push([
        -0.5 + gun.lift,
        () => {
          const z = deck + gun.lift;
          if (gun.lift) {
            const ring = circle(gun.u, 0, gun.r * 0.8);
            solid(ring, ring, deck, z, works, flank);
          }
          // Along and across the ship, for a bearing on the table.
          const bearing = m.dir === 'v' ? Math.PI / 2 - m.gun : m.gun;
          const c = Math.cos(bearing);
          const s = Math.sin(bearing);
          const back = m.kick * 0.1;
          const house = circle(gun.u, 0, gun.r);
          solid(house, house, z, z + 0.13, mix(works, '#30383c', 0.45), '#20140d');
          for (let i = 0; i < gun.barrels; i++) {
            const o = (i - (gun.barrels - 1) / 2) * 0.09;
            const from = gun.r * 0.6 - back;
            const to = gun.r * 2.1 - back;
            line(
              [
                [gun.u + c * from - s * o, s * from + c * o],
                [gun.u + c * to - s * o, s * to + c * o],
              ],
              z + 0.1,
              INK,
              2.4,
            );
          }
        },
      ]);
    todo.sort((a, b) => a[0] - b[0]).forEach(([, go]) => go());
    g.globalAlpha = 1;
  }

  /** A hit: a hole with a fire in it, on a deck or, when no ship is known there, on the water. */
  private fire(side: Side, cell: number, z: number, onDeck: boolean) {
    const { g } = this;
    const [x, y] = centre(this.frame, side, cell);
    const calm = this.input!.calm;
    const jag = (k: number, height: number) =>
      JAG.map(([a, r]) =>
        this.at(x + Math.cos(a + cell) * r * k, y + Math.sin(a + cell) * r * k, height),
      );
    const lw = this.thick(0.03);
    if (!onDeck) {
      g.fillStyle = '#08161d';
      g.globalAlpha = 0.3;
      this.path(jag(1.35, 0).map((p) => [p[0] + 3, p[1] + 4]));
      g.fill();
      g.globalAlpha = 1;
    }
    g.fillStyle = '#d9512c';
    this.path(jag(1.12, z));
    g.fill();
    g.strokeStyle = '#3a120b';
    g.lineWidth = lw;
    g.stroke();
    g.fillStyle = '#1a1210';
    this.path(jag(0.8, z));
    g.fill();
    g.fillStyle = '#f1a13c';
    this.path(jag(calm ? 0.4 : 0.34 + 0.1 * Math.sin(this.time * 9 + cell), z));
    g.fill();
    for (const flame of FLAMES) {
      const h =
        0.62 * flame.k * (calm ? 1 : 1 + 0.16 * Math.sin(this.time * 11 + cell + flame.at * 30));
      const w = 0.16 * flame.k + 0.03;
      const sway = calm ? 0 : 0.05 * Math.sin(this.time * 7 + cell + flame.at * 9);
      const p = (dx: number, dz: number) => this.at(x + flame.at + dx, y + 0.05, z + dz);
      const [a, b, tip, c, d] = [
        p(-w, 0),
        p(-w * 1.1, h * 0.35),
        p(sway + 0.05, h),
        p(w * 1.1, h * 0.35),
        p(w, 0),
      ];
      g.fillStyle = flame.fill;
      g.beginPath();
      g.moveTo(a[0], a[1]);
      g.quadraticCurveTo(b[0], b[1], tip[0], tip[1]);
      g.quadraticCurveTo(c[0], c[1], d[0], d[1]);
      g.closePath();
      g.fill();
      if (flame.k === 1) {
        g.strokeStyle = '#3a120b';
        g.lineWidth = lw;
        g.stroke();
      }
    }
  }

  private miss(side: Side, cell: number) {
    const { g } = this;
    const [x, y] = centre(this.frame, side, cell);
    const swell = this.input!.calm ? 0 : Math.sin(this.time * 1.6 + cell) * 0.02;
    g.strokeStyle = this.pal.miss;
    for (const [r, w, alpha] of [
      [0.33, 1.1, 0.75],
      [0.2, 2.4, 1],
    ] as const) {
      g.globalAlpha = alpha;
      g.lineWidth = this.thick(0.035 * w, 1.2);
      this.path(circle(x, y, r + swell, 18).map(([a, b]) => this.at(a, b)));
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  private air() {
    const { g, pal } = this;
    const of = (kind: Kind) => this.bits.filter((b) => b.kind === kind);
    this.cloud(of('smoke'), pal.smoke, '#2c2a2a');
    this.cloud(of('trail'), '#f2efe6', '#6d7c83');
    this.cloud(of('spray'), FOAM, pal.spray);
    const fire = of('fire');
    this.cloud(fire, '#e8792e', '#6b1c0e');
    this.cloud(
      fire.map((b) => ({ ...b, r: b.r * 0.5 })),
      '#fbe09a',
      '#f1a13c',
    );
    g.fillStyle = '#2a1a12';
    for (const b of of('bit')) {
      const [x, y, k] = this.at(b.x, b.y, Math.max(0, b.z));
      const r = b.r * k;
      g.save();
      g.translate(x, y);
      g.rotate(b.age * 9 + b.r * 99);
      g.fillRect(-r * 1.6, -r * 0.6, r * 3.2, r * 1.2);
      g.restore();
    }
    const dot = (x: number, y: number, rx: number, ry: number, fill: string) => {
      g.fillStyle = fill;
      g.beginPath();
      g.ellipse(x, y, rx, ry, 0, 0, TAU);
      g.fill();
    };
    for (const s of this.shells) {
      if (s.t < 0) continue;
      const p = inFlight(s);
      const [sx, sy, sk] = this.at(p.x, p.y);
      const [x, y, k] = this.at(p.x, p.y, p.z);
      g.globalAlpha = 0.3;
      dot(sx, sy, sk * 0.16, sk * 0.09, '#08161d');
      g.globalAlpha = 1;
      dot(x, y, k * 0.13, k * 0.13, '#1d1a19');
      dot(x - k * 0.04, y - k * 0.045, k * 0.04, k * 0.04, '#8d8a85');
    }
  }

  /** Puffs drawn as one printed cloud: an ink edge, a flat fill, and a few curls. */
  private cloud(bits: Bit[], fill: string, ink: string) {
    if (!bits.length) return;
    const { g } = this;
    const lw = this.thick(0.03, 1.2);
    const puffs = bits.map((b) => {
      const [x, y, k] = this.at(b.x, b.y, Math.max(0, b.z));
      const t = b.age / b.life;
      return [x, y, b.r * k * (t > 0.55 ? clamp01((1 - t) / 0.45) : clamp01(0.4 + t * 4))] as const;
    });
    const blob = (grow: number) => {
      g.beginPath();
      for (const [x, y, r] of puffs) {
        g.moveTo(x + r + grow, y);
        g.arc(x, y, r + grow, 0, TAU);
      }
      g.fill();
    };
    g.fillStyle = ink;
    blob(lw);
    g.fillStyle = fill;
    blob(0);
    g.strokeStyle = ink;
    g.lineWidth = lw * 0.7;
    g.globalAlpha = 0.55;
    g.beginPath();
    for (const [x, y, r] of puffs)
      if (r > 4) {
        g.moveTo(x + r * 0.62, y);
        g.arc(x, y, r * 0.62, 0, 1.5);
      }
    g.stroke();
    g.globalAlpha = 1;
  }
}

function make(ship: LaidShip): Model {
  // A phase from its name, so every ship rolls to its own time.
  const phase = SHIP_IDS.indexOf(ship.id) * 1.4 + 0.3;
  const gun = ship.dir === 'v' ? -Math.PI / 2 : Math.PI;
  return {
    id: ship.id,
    dir: ship.dir,
    cells: ship.cells.slice(0, shipOf(ship.id).len),
    lift: 0,
    seen: 1,
    down: 0,
    sinking: false,
    gun,
    gunTo: gun,
    kick: 0,
    phase,
  };
}

function inFlight(s: Shell) {
  const t = clamp01(s.t);
  return {
    x: lerp(s.from[0], s.to[0], t),
    y: lerp(s.from[1], s.to[1], t),
    z: 0.45 * (1 - t) + 4 * s.high * t * (1 - t),
  };
}
