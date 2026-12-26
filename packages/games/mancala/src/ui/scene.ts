import {
  Stage,
  ease,
  hall,
  knock,
  lathe,
  mix,
  out,
  play,
  thing,
  type Shape,
  type StageInput,
  type Strike,
  type Thing,
  type World,
} from '@jackdaw/boards/solid';
import { sow, storeOf } from '../sow';

export interface TrayInput extends StageInput {
  cells: number[];
  /** Who made the last move, and from which pit. */
  by: number;
  from?: number;
  /** Where its last seed fell. */
  last?: number;
  /** The pit picked, and where its last seed would fall. */
  pick?: number;
  land?: number;
  open: number[];
}

/** Half the tray's depth; it's 8 long. */
export const DEEP = 2.5;
const EDGE = 0.26,
  SHOP = 1.1,
  STEP = (8 - 2 * (EDGE + SHOP)) / 6,
  BAND = 0.58;
/** Half as wide and half as deep as a pit, and as a store. */
const PIT = [STEP * 0.445, (DEEP - EDGE - BAND) / 2 - 0.05] as const,
  STORE = [SHOP * 0.42, DEEP - EDGE - BAND - 0.02] as const;
const LOW = 0.42;

const isStore = (i: number) => i % 7 === 6;
export const sizeOf = (i: number) => (isStore(i) ? STORE : PIT);
/** The middle of a hollow. South's row is the near one, and its store is on the right. */
export function hollow(i: number) {
  if (isStore(i)) return { x: (i === 6 ? 1 : -1) * (4 - EDGE - SHOP / 2), z: 0 };
  const k = i < 6 ? i : 12 - i;
  return { x: (k - 2.5) * STEP, z: (i < 6 ? 1 : -1) * (PIT[1] + 0.06) };
}
/** Where its count is written, for a player on `side`. */
export function count(i: number, side: number) {
  const { x, z } = hollow(i);
  if (isStore(i)) return { x, z: side * (DEEP - EDGE - BAND / 2 + 0.03) };
  return { x, z: Math.sign(z) * (DEEP - EDGE - BAND / 2 + 0.03) };
}

type Spot3 = [number, number, number];
/** Quads between rings that go round a middle, inward or `outward`. `ring(k, angle)` is a corner. */
function rings(
  o: number[],
  angles: number[],
  n: number,
  ring: (k: number, a: number) => Spot3,
  outward = false,
) {
  const near = 0.004;
  const lean = (k: number, a: number, k1: number): Spot3 => {
    // Which way it faces, from two short steps on the surface.
    const from = mix(k, k1, near),
      at = ring(from, a),
      up = ring(mix(k, k1, near * 2), a),
      side = ring(from, a + near);
    const u = up.map((v, i) => v - at[i]!),
      v = side.map((w, i) => w - at[i]!);
    const s = k1 > k === outward ? -1 : 1;
    const c = [
      (v[1]! * u[2]! - v[2]! * u[1]!) * s,
      (v[2]! * u[0]! - v[0]! * u[2]!) * s,
      (v[0]! * u[1]! - v[1]! * u[0]!) * s,
    ];
    const l = -Math.hypot(c[0]!, c[1]!, c[2]!) || 1;
    return [c[0]! / l, c[1]! / l, c[2]! / l];
  };
  for (let k = 0; k < n; k++)
    angles.forEach((a, i) => {
      const b = angles[i + 1] ?? angles[0]! + Math.PI * 2;
      const q = [
        [ring(k, a), lean(k, a, k + 1)],
        [ring(k, b), lean(k, b, k + 1)],
        [ring(k + 1, b), lean(k + 1, b, k)],
        [ring(k + 1, a), lean(k + 1, a, k)],
      ] as const;
      for (const j of [0, 1, 2, 0, 2, 3]) o.push(...q[j]![0], ...q[j]![1]);
    });
}
/** How far it is to the edge of an oval that's squarer the bigger `n` is. */
const oval = (a: number, b: number, n: number) => (t: number) =>
  (Math.abs(Math.cos(t) / a) ** n + Math.abs(Math.sin(t) / b) ** n) ** (-1 / n);
/** All the way round, with a corner exactly at each of a rectangle's. */
const round = (steps: number, a: number, b: number) => {
  const c = Math.atan2(b, a);
  return [
    ...Array.from({ length: steps }, (_, i) => (i / steps) * Math.PI * 2),
    c,
    Math.PI - c,
    Math.PI + c,
    Math.PI * 2 - c,
  ]
    .sort((x, y) => x - y)
    .filter((v, i, all) => !i || v - all[i - 1]! > 1e-6);
};
const box = (a: number, b: number) => (t: number) =>
  1 / Math.max(Math.abs(Math.cos(t)) / a, Math.abs(Math.sin(t)) / b);
/** Angles closer together at the narrow ends, so those are as round as the sides. */
const even = (a: number, b: number, steps: number) =>
  Array.from({ length: steps }, (_, k) => {
    const t = ((k + 0.5) / steps) * Math.PI * 2;
    return (Math.atan2(b * Math.sin(t), a * Math.cos(t)) + Math.PI * 2) % (Math.PI * 2);
  }).sort((p, q) => p - q);
/** How square a hollow is. */
const squareness = (i: number) => (isStore(i) ? 3.2 : 2.3);
/** The floor of a hollow, `t` of the way from its middle to its lip. */
const floorAt = (t: number) => -LOW * (1 - Math.min(1, t) ** 2.6);

function tray(depth: number): Shape {
  const o: number[] = [];
  const cell = (i: number, x0: number, x1: number, z0: number, z1: number) => {
    const { x, z } = hollow(i),
      [a, b] = sizeOf(i),
      lip = oval(a, b, squareness(i)),
      n = 11;
    // The flat round it, in four corners measured from the hollow's own middle.
    const far = (t: number) => {
      const c = Math.cos(t),
        s = Math.sin(t);
      return Math.min(
        c > 1e-9 ? (x1 - x) / c : c < -1e-9 ? (x0 - x) / c : Infinity,
        s > 1e-9 ? (z1 - z) / s : s < -1e-9 ? (z0 - z) / s : Infinity,
      );
    };
    const corners = [x0, x1].flatMap((u) =>
      [z0, z1].map((v) => (Math.atan2(v - z, u - x) + Math.PI * 2) % (Math.PI * 2)),
    );
    const angles = [...even(a, b, 52), ...corners].sort((p, q) => p - q);
    const put = (r: number, y: number, t: number): Spot3 => [
      x + r * Math.cos(t),
      y,
      z + r * Math.sin(t),
    ];
    rings(o, angles, 1, (k, t) => put(mix(far(t), lip(t) * 1.05, k), 0, t));
    // Rounded over the lip, then down into the bowl.
    rings(o, angles, n, (k, t) => {
      const u = k / n;
      return u < 0.2
        ? put(lip(t) * mix(1.05, 0.98, u / 0.2), -0.03 * (u / 0.2) ** 2, t)
        : put(
            lip(t) * 0.98 * (1 - (u - 0.2) / 0.8),
            Math.min(-0.03, floorAt(1 - (u - 0.2) / 0.8) - 0.03),
            t,
          );
    });
  };
  const inX = 4 - EDGE,
    inZ = DEEP - EDGE;
  for (let i = 0; i < 14; i++) {
    const { x } = hollow(i);
    if (isStore(i)) cell(i, x - SHOP / 2, x + SHOP / 2, -inZ, inZ);
    else if (i < 6) cell(i, x - STEP / 2, x + STEP / 2, 0, inZ);
    else cell(i, x - STEP / 2, x + STEP / 2, -inZ, 0);
  }
  // The edge, rounded over and down to the table.
  const inner = box(inX, inZ),
    outer = oval(4, DEEP, 12),
    soft = 0.11;
  const side = (k: number, t: number): Spot3 => {
    const r = outer(t),
      put = (d: number, y: number): Spot3 => [d * Math.cos(t), y, d * Math.sin(t)];
    if (k <= 1) return put(mix(inner(t), r - soft, k), 0);
    if (k <= 5) {
      const a = ((k - 1) / 4) * (Math.PI / 2);
      return put(r - soft + soft * Math.sin(a), -soft + soft * Math.cos(a));
    }
    return put(r - (k - 5) * 0.07, mix(-soft, -depth, k - 5));
  };
  rings(o, round(120, inX, inZ), 6, side, true);
  return new Float32Array(o);
}
/** A thin raised line round a hollow. */
function line(i: number, wide: number): Shape {
  const o: number[] = [],
    [a, b] = sizeOf(i),
    lip = oval(a, b, squareness(i));
  rings(
    o,
    even(a, b, 56),
    2,
    (k, t) => {
      const r = lip(t) * 1.05 + 0.012 + (k / 2) * wide;
      return [r * Math.cos(t), 0.004 + 0.02 * (1 - Math.abs(k - 1)), r * Math.sin(t)];
    },
    true,
  );
  return new Float32Array(o);
}
const SEED = [0.155, 0.092, 0.108] as const;
function seed(): Shape {
  const s = lathe(
    Array.from({ length: 11 }, (_, i) => {
      const a = (i / 10 - 0.5) * Math.PI;
      return [i % 10 ? Math.cos(a) : 0, Math.sin(a)] as const;
    }),
    18,
  );
  for (let i = 0; i < s.length; i += 6) {
    const n = [0, 1, 2].map((j) => s[i + 3 + j]! / SEED[j]!),
      l = Math.hypot(...n);
    for (const j of [0, 1, 2]) {
      s[i + j]! *= SEED[j]!;
      s[i + 3 + j] = n[j]! / l;
    }
  }
  return s;
}

const DEPTH = 0.6;
const world: World = {
  shapes: {
    tray: tray(DEPTH),
    seed: seed(),
    pitline: line(0, 0.035),
    storeline: line(6, 0.035),
  },
  outline: (narrow) => {
    const x = narrow ? 4.04 : 4.12,
      z = DEEP + (narrow ? 0.04 : 0.12);
    return [
      [-x, -z],
      [x, -z],
      [x, z],
      [-x, z],
    ];
  },
  depth: DEPTH,
  tilt: 0.2,
  tall: 0.1,
  bare: true,
  long: true,
  marks: [1, 1],
  skin: `
vec3 skin(vec3 own,vec3 n,vec4 g,vec3 body,vec3 vein,inout float gloss){
  if(gloss>.8){
    // A seed: a pale seam along it, and a little mottled.
    vec3 c=body*(.9+.2*g.g);
    return mix(c,vein,.55*smoothstep(.016,.004,abs(own.z+.012*sin(own.x*20.)))*step(0.,own.y));
  }
  if(gloss<.2) return body;
  // Glazed clay: the glaze pools darker down in the hollows and thins to a pale line at each lip.
  float low=smoothstep(0.,-.42,own.y);
  vec3 c=body*(.93+.14*g.g)*(1.-.34*low*step(abs(own.x),3.86)*step(abs(own.z),${(DEEP - 0.14).toFixed(2)}));
  float lip=smoothstep(.002,.012,-own.y)*smoothstep(.05,.02,-own.y);
  return mix(c,vein,lip*.6);
}`,
  floor: `
uniform vec3 uRush,uRushDeep;uniform float uFar;
vec3 top(vec2 p,float ww,inout float mirror){return uRush;}
// Rushes woven over and under, four abreast.
vec3 table(vec2 p,float ww){
  vec2 q=p/.62,k=floor(q),f=fract(q);
  float odd=mod(k.x+k.y,2.);
  vec2 a=odd>.5?f:f.yx;
  float lane=fract(a.x*4.),wide=smoothstep(.0,.3,.5-abs(lane-.5));
  vec4 g=texture(uGrain,vec2(floor(a.x*4.)*.13+k.x*.31+k.y*.17,a.y*.09+k.y*.23));
  float over=.62+.38*sin(a.y*3.14159);
  float calm=smoothstep(.1,.03,ww);
  vec3 c=mix(uRushDeep,uRush,mix(.72,wide*over,calm*.8));
  c*=.93+.14*g.g;
  return c*mix(1.,uFar,smoothstep(4.,12.,length(p)));
}`,
  looks: {
    light: hall(
      {
        uRush: '#d3d3bf',
        uRushDeep: '#a9aa92',
        uFar: 0.95,
        uBody1: '#f3e2bd',
        uVein1: '#b08d57',
        uBody2: '#dcb878',
        uVein2: '#8f6733',
        uBody3: '#c3cba6',
        uVein3: '#808a62',
        uBody4: '#c98567',
        uVein4: '#854a33',
        uBody5: '#446c62',
        uVein5: '#9cbfae',
        uBody6: '#f1dfae',
        uSunlit1: 0.8,
        uSunlit2: 0.85,
        uSunlit3: 0.85,
        uGloss1: 0.85,
        uGloss2: 0.85,
        uGloss3: 0.85,
        uGloss4: 0.85,
        uGloss5: 0.5,
        uGloss6: 0.1,
      },
      {
        uSunColor: [1.8, 1.7, 1.5],
        uSky: [0.46, 0.5, 0.53],
        uFloorGlow: [0.26, 0.29, 0.26],
      },
    ),
    dark: hall(
      {
        uRush: '#34413c',
        uRushDeep: '#202a27',
        uFar: 0.8,
        uBody1: '#ecd8ae',
        uVein1: '#a07f4c',
        uBody2: '#cfa968',
        uVein2: '#7c5829',
        uBody3: '#b2bb95',
        uVein3: '#6f7953',
        uBody4: '#bd785b',
        uVein4: '#75402b',
        uBody5: '#30544e',
        uVein5: '#7fa898',
        uBody6: '#ecd6a0',
        uSunlit1: 0.8,
        uSunlit2: 0.85,
        uSunlit3: 0.85,
        uGloss1: 0.85,
        uGloss2: 0.85,
        uGloss3: 0.85,
        uGloss4: 0.85,
        uGloss5: 0.5,
        uGloss6: 0.1,
      },
      {
        uSunColor: [1.65, 1.48, 1.2],
        uSky: [0.36, 0.42, 0.5],
        uFloorGlow: [0.18, 0.23, 0.23],
      },
    ),
  },
};

const strike: Strike<'seed' | 'scoop'> = (ac, to, kind, at) =>
  knock(
    ac,
    to,
    at,
    (kind === 'seed' ? 980 : 640) + ((at * 977) % 220),
    kind === 'seed' ? 0.2 : 0.1,
  );
const sound = (kind: 'seed' | 'scoop') => play(strike, kind);

/** Seed `k`'s resting place in a hollow: a layer on the floor, then more heaped on it. */
function rest(i: number, k: number) {
  const { x, z } = hollow(i),
    [a, b] = sizeOf(i);
  const layers = isStore(i) ? [17, 14, 11] : [6, 5, 4];
  let layer = 0,
    n = k;
  while (layer < 2 && n >= layers[layer]!) n -= layers[layer++]!;
  const room = layers[layer]!;
  n %= room;
  const t = Math.sqrt((n + 0.5) / room) * (0.76 - layer * 0.14),
    turn = n * 2.39996 + i * 1.7 + layer * 1.1;
  return {
    x: x + Math.cos(turn) * t * a,
    z: z + Math.sin(turn) * t * b,
    y: floorAt(t) - 0.03 + SEED[1] + layer * 0.135 + (n % 3) * 0.008,
    yaw: turn * 1.3 + k,
  };
}
type Rest = ReturnType<typeof rest>;

export class TrayStage extends Stage<TrayInput> {
  private pits: Thing[][] = Array.from({ length: 14 }, () => []);
  private base = thing('tray', 0, 0, { skin: 5, foot: 0 });
  private rings = Array.from({ length: 14 }, (_, i) => {
    const { x, z } = hollow(i);
    return thing(isStore(i) ? 'storeline' : 'pitline', x, z, { skin: 6, foot: 0, alpha: 0 });
  });

  constructor(canvas: HTMLCanvasElement, onView: () => void) {
    super(canvas, world, onView);
  }
  protected things() {
    return [this.base, ...this.rings, ...this.pits.flat()];
  }

  private put(s: Thing, r: Rest) {
    Object.assign(s, r);
  }
  private settled() {
    this.pits.forEach((all, i) => all.forEach((s, k) => this.put(s, rest(i, k))));
  }

  protected lay(next: TrayInput) {
    if (next.cells.some((n, i) => n !== this.pits[i]!.length)) {
      let n = 0;
      this.pits = next.cells.map((many, i) =>
        Array.from({ length: many }, (_, k) => {
          const tone = (n++ * 7 + i * 3) % 10;
          return thing('seed', 0, 0, {
            ...rest(i, k),
            skin: tone < 4 ? 1 : tone < 7 ? 2 : tone < 9 ? 3 : 4,
            seed: (n * 0.37) % 1,
            foot: 0,
          });
        }),
      );
    }
    this.settled();
  }

  /** Over in an arc, to land where it will lie. */
  private fly(s: Thing, to: Rest, wait: number, time: number, high: number) {
    let from: Rest | undefined;
    this.act(wait, time, (u) => {
      from ??= { x: s.x, y: s.y, z: s.z, yaw: s.yaw };
      const k = ease(u);
      s.x = mix(from.x, to.x, k);
      s.z = mix(from.z, to.z, k);
      s.y = mix(from.y, to.y, u * u) + Math.sin(Math.PI * u) * high;
      s.yaw = mix(from.yaw, to.yaw, k);
    });
    this.act(wait + time, 0, () => sound('seed'));
  }

  protected play(before: TrayInput, next: TrayInput) {
    const { by, from } = next,
      sown = from !== undefined && before.cells[from] ? sow(before.cells, by, from) : undefined;
    if (!sown || sown.cells.some((n, i) => n !== next.cells[i])) {
      this.lay(next);
      // A new board: a handful let go over each hollow.
      this.pits.forEach((all, i) =>
        all.forEach((s, k) => {
          const y = s.y,
            wait = (i % 7) * 70 + k * 45;
          s.alpha = 0;
          this.act(wait, 260, (u) => {
            s.y = y + (1 - u * u) * 1.3;
            s.alpha = Math.min(1, u * 5);
          });
          if (!k) this.act(wait + 260, 0, () => sound('seed'));
        }),
      );
      return;
    }
    this.settled();
    const { path } = sown,
      home = hollow(from!),
      hand = this.pits[from!]!,
      beat = Math.min(190, 2300 / path.length),
      lift = 240;
    this.pits[from!] = [];
    this.act(0, 0, () => sound('scoop'));
    // Where the hand is, `t` ms in: over each hollow in turn, dropping one there.
    const over = (t: number) => {
      const k = Math.max(0, (t - lift) / beat),
        n = Math.min(path.length - 1, Math.floor(k)),
        a = n ? hollow(path[n - 1]!) : home,
        b = hollow(path[n]!),
        u = ease(Math.min(1, k - n));
      return { x: mix(a.x, b.x, u), z: mix(a.z, b.z, u) };
    };
    // The top of the heap goes first.
    [...hand].reverse().forEach((s, k) => {
      const to = path[k]!,
        slot = rest(to, this.pits[to]!.length),
        held = { x: s.x, y: s.y, z: s.z, yaw: s.yaw },
        dx = (s.x - home.x) * 0.7,
        dz = (s.z - home.z) * 0.4,
        drop = lift + (k + 1) * beat,
        all = drop + 170;
      this.pits[to]!.push(s);
      this.act(0, all, (u) => {
        const t = u * all;
        if (t < drop) {
          const at = over(t),
            up = out(Math.min(1, t / lift));
          s.x = at.x + mix(held.x - home.x, dx, up);
          s.z = at.z + mix(held.z - home.z, dz, up);
          s.y = mix(held.y, held.y + 0.95, up);
          s.yaw = held.yaw;
        } else {
          const at = hollow(to),
            q = (t - drop) / 170;
          s.x = mix(at.x + dx, slot.x, q);
          s.z = mix(at.z + dz, slot.z, q);
          s.y = mix(held.y + 0.95, slot.y, q * q);
          s.yaw = mix(held.yaw, slot.yaw, q);
        }
        if (u === 1) this.put(s, slot);
      });
      this.act(all, 0, () => sound('seed'));
    });
    let end = lift + path.length * beat + 300;
    const carry = (i: number, store: number, gap: number) => {
      const all = this.pits[i]!;
      this.pits[i] = [];
      all.forEach((s, k) => {
        this.fly(s, rest(store, this.pits[store]!.length), end + k * gap, 420, 0.9);
        this.pits[store]!.push(s);
      });
      end += all.length * gap;
    };
    const last = path.at(-1)!;
    if (sown.took) {
      carry(12 - last, storeOf(by), 60);
      carry(last, storeOf(by), 60);
      end += 300;
    }
    if (sown.over) for (let i = 0; i < 14; i++) if (!isStore(i)) carry(i, i < 6 ? 6 : 13, 35);
  }

  protected override settle(next: TrayInput, before?: TrayInput) {
    const { pick, land, last, open } = next;
    this.rings.forEach((r, i) => {
      r.alpha =
        i === pick || i === land
          ? 0.99
          : pick === undefined && i === last
            ? 0.7
            : open.includes(i)
              ? 0.32
              : 0;
      r.y = i === pick || i === land ? 0.012 : 0;
    });
    if (before?.pick === pick && before?.revision === next.revision) return;
    // What's picked is lifted a little, ready to go.
    for (const i of [before?.pick, pick]) {
      if (i === undefined || (before && before.revision !== next.revision)) continue;
      this.pits[i]!.forEach((s, k) => {
        const y = s.y,
          to = rest(i, k).y + (i === pick ? 0.3 : 0);
        if (next.moving) this.act(0, 160, (u) => (s.y = mix(y, to, out(u))));
        else s.y = to;
      });
    }
  }
}
export const openTray = (canvas: HTMLCanvasElement, onView: () => void) =>
  new TrayStage(canvas, onView);
