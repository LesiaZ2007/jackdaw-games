import {
  Stage,
  ease,
  hall,
  knock,
  lathe,
  mix,
  moulding,
  out,
  play,
  thing,
  type Shape,
  type StageInput,
  type Strike,
  type Thing,
  type World,
} from '@jackdaw/boards/solid';
import { boardOf } from '../boards';

export interface TileInput extends StageInput {
  cells: number[];
  won: number[];
  turn: number;
  last?: number;
  pick?: number;
  /** The small boards that may be played in. */
  open: number[];
  /** Where a mark on `pick` would send the other player. */
  sent?: number;
  line: readonly number[];
}

/** From one tile to the next, and half a tile. */
const PITCH = 8 / 3,
  HALF = PITCH / 2 - 0.05,
  CELL = (HALF * 2 - 0.12) / 3,
  THICK = 0.1,
  TOP = THICK * 2;
const middle = (b: number) => ({ x: ((b % 3) - 1) * PITCH, z: (Math.floor(b / 3) - 1) * PITCH });
export const square = (i: number) => {
  const m = middle(boardOf(i));
  return {
    x: m.x + (((i % 9) % 3) - 1) * CELL,
    z: m.z + ((Math.floor(i / 9) % 3) - 1) * CELL,
    r: CELL / 2,
  };
};

const strike: Strike<'mark' | 'turn' | 'line'> = (ac, to, kind, at) =>
  kind === 'mark'
    ? knock(ac, to, at, 1250, 0.32)
    : knock(ac, to, at, kind === 'turn' ? 520 : 1700, kind === 'turn' ? 0.6 : 0.2);
const sound = (kind: 'mark' | 'turn' | 'line') => play(strike, kind);

/** A stroke of thick glaze, from a lathe turned about its length and then flattened. */
function stroke(turn: number): Shape {
  const long = 0.4,
    s = lathe(
      Array.from({ length: 13 }, (_, i) => {
        const a = (i / 12 - 0.5) * Math.PI;
        // Loaded at one end, drier at the other, as a brush leaves it.
        const wide = 0.074 + 0.016 * Math.sin(a);
        return [
          i % 12 ? wide * Math.cos(a) ** 0.42 : 0,
          long * Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.8,
        ] as const;
      }),
      20,
    ),
    c = Math.cos(turn),
    n = Math.sin(turn);
  for (let i = 0; i < s.length; i += 3) {
    const [x, y, z] = [s[i]!, s[i + 1]!, s[i + 2]!],
      flat = i % 6 ? 1.3 : 0.7;
    s[i] = y * c - z * n;
    s[i + 1] = x * flat;
    s[i + 2] = y * n + z * c;
  }
  return s;
}
const join = (...all: Shape[]) => {
  const o = new Float32Array(all.reduce((n, s) => n + s.length, 0));
  let at = 0;
  for (const s of all) {
    o.set(s, at);
    at += s.length;
  }
  return o;
};

const world: World = {
  shapes: {
    tile: moulding([
      [0, THICK],
      [HALF - 0.045, THICK],
      [HALF - 0.012, THICK - 0.015],
      [HALF, THICK - 0.05],
      [HALF, 0.05 - THICK],
      [HALF - 0.012, 0.015 - THICK],
      [HALF - 0.045, -THICK],
      [0, -THICK],
    ]),
    cross: join(stroke(Math.PI / 4 + 0.03), stroke(-Math.PI / 4 + 0.04)),
    ring: lathe(
      Array.from({ length: 15 }, (_, i) => {
        const a = (i / 14) * Math.PI * 2;
        return [0.275 - 0.08 * Math.cos(a), -0.06 * Math.sin(a)] as const;
      }),
      52,
    ),
    frame: moulding([
      [HALF - 0.045, 0],
      [HALF - 0.035, 0.05],
      [HALF + 0.03, 0.05],
      [HALF + 0.045, 0],
      [HALF + 0.045, -0.2],
    ]),
    spot: moulding([
      [CELL / 2 - 0.05, 0],
      [CELL / 2 - 0.045, 0.012],
      [CELL / 2 - 0.015, 0.012],
      [CELL / 2 - 0.01, 0],
    ]),
  },
  outline: (narrow) => {
    const x = narrow ? 4 : 4.06;
    return [
      [-x, -x],
      [x, -x],
      [x, x],
      [-x, x],
    ];
  },
  depth: 0.02,
  tilt: 0,
  tall: 0.25,
  dull: true,
  marks: [1, 1],
  cloth: '/games/ultimate/flowers.webp',
  skin: `
uniform sampler2D uCloth;uniform vec3 uHair;
vec3 skin(vec3 own,vec3 n,vec4 g,vec3 body,vec3 vein,inout float gloss){
  if(gloss>.8){
    // Glaze that pools thick and dark along the edges of a stroke.
    return body*(.92+.2*g.g);
  }
  if(gloss<.2) return body;
  vec3 c=mix(body,vein,.5*smoothstep(.35,.8,g.g));
  float m=max(abs(own.x),abs(own.z));
  if(n.y>.9){
    // The flowers keep to the corners, clear of the marks.
    vec2 q=(${HALF.toFixed(3)}-abs(own.xz))/${(HALF * 2).toFixed(3)}/.6;
    vec4 f=texture(uCloth,mix(q,1.-q,step(0.,own.xz)));
    if(max(q.x,q.y)<.24) c=mix(c,f.rgb*f.rgb,f.a*.92);
    vec2 a=abs(abs(own.xz)-${(CELL / 2).toFixed(3)});
    float w=fwidth(own.x),far=${(CELL * 1.5 - 0.05).toFixed(3)};
    float r=min(max(a.x,(abs(own.z)-far)*9.),max(a.y,(abs(own.x)-far)*9.));
    c=mix(c,uHair,.8*smoothstep(.011+w,.011-w*.3,r));
  }else if(n.y<-.9){
    // Turned over: a painted border for the mark that won it.
    float w=fwidth(own.x);
    c=mix(c,uHair,.75*smoothstep(.014+w,.014,abs(m-${(HALF - 0.12).toFixed(3)})));
    c=mix(c,uHair,.75*smoothstep(.006+w,.006,abs(m-${(HALF - 0.17).toFixed(3)})));
  }
  return c;
}`,
  floor: `
uniform vec3 uGrout,uPlain,uPlainDeep;uniform float uFar;
vec3 top(vec2 p,float ww,inout float mirror){return uGrout*(.94+.12*texture(uGrain,p*.4).g);}
// Plain tiles of the same size go on all round, over the whole wall.
vec3 table(vec2 p,float ww){
  vec2 q=p/${PITCH.toFixed(5)}+.5,k=floor(q),f=(fract(q)-.5)*${PITCH.toFixed(5)};
  vec4 g=texture(uGrain,p*.07+k*.13);
  float m=max(abs(f.x),abs(f.y)),own=fract(sin(dot(k,vec2(12.99,78.23)))*43758.5);
  vec3 c=mix(uPlain,uPlainDeep,.15+.35*own+.4*(g.g-.4));
  // Light catches one eased edge and leaves the other.
  float rim=smoothstep(${(HALF - 0.06).toFixed(3)},${HALF.toFixed(3)},m);
  float way=abs(f.x)>abs(f.y)?-sign(f.x):sign(f.y);
  c*=1.+rim*way*.09;
  c=mix(c,uGrout,smoothstep(-ww,ww,m-${HALF.toFixed(3)}));
  return c*mix(1.,uFar,smoothstep(4.,13.,length(p)));
}`,
  looks: {
    light: hall(
      {
        uGrout: '#97aeb1',
        uPlain: '#c9dada',
        uPlainDeep: '#b3caca',
        uFar: 0.97,
        uHair: '#7d9fab',
        uBody1: '#1d4a78',
        uBody2: '#a3402f',
        uBody3: '#dfe6e3',
        uVein3: '#cfdad8',
        uBody4: '#1d7d75',
        uBody5: '#2a4a5c',
        uGloss1: 0.9,
        uGloss2: 0.9,
        uGloss3: 0.4,
        uGloss4: 0.1,
        uGloss5: 0.1,
        uSunlit3: 0.84,
      },
      {
        uSunColor: [1.75, 1.68, 1.52],
        uSky: [0.48, 0.53, 0.57],
        uFloorGlow: [0.3, 0.35, 0.36],
      },
    ),
    dark: hall(
      {
        uGrout: '#0d1c25',
        uPlain: '#1d3542',
        uPlainDeep: '#162a36',
        uFar: 0.8,
        uHair: '#567f90',
        uBody1: '#a9cde0',
        uSunlit1: 0.8,
        uSunlit2: 0.85,
        uBody2: '#ec9d84',
        uBody3: '#264a5c',
        uVein3: '#203f50',
        uBody4: '#7fd0bf',
        uBody5: '#d7e6e8',
        uGloss1: 0.9,
        uGloss2: 0.9,
        uGloss3: 0.4,
        uGloss4: 0.1,
        uGloss5: 0.1,
      },
      {
        uSunColor: [1.6, 1.45, 1.2],
        uSky: [0.38, 0.45, 0.54],
        uFloorGlow: [0.2, 0.26, 0.3],
      },
    ),
  },
};

interface Mark extends Thing {
  cell: number;
}
interface Tile {
  base: Thing;
  /** The big mark on its back, once won. */
  big?: Thing;
}
const BIG = 2.62;

export class TileStage extends Stage<TileInput> {
  private tiles: Tile[] = [];
  private marks9: Mark[] = [];
  private frames = Array.from({ length: 9 }, (_, b) => {
    const { x, z } = middle(b);
    return thing('frame', x, z, { y: TOP, skin: 4, foot: 0, alpha: 0 });
  });
  private spot = thing('spot', 0, 0, { y: TOP, skin: 4, foot: 0, alpha: 0 });
  private ghost?: Mark;

  constructor(canvas: HTMLCanvasElement, onView: () => void) {
    super(canvas, world, onView);
  }
  protected things() {
    return [
      ...this.tiles.flatMap((t) => (t.big ? [t.base, t.big] : [t.base])),
      ...this.marks9,
      ...this.frames,
      this.spot,
      ...(this.ghost ? [this.ghost] : []),
    ];
  }

  private small(v: number, cell: number): Mark {
    const { x, z } = square(cell);
    return {
      ...thing(v === 1 ? 'cross' : 'ring', x, z, {
        y: TOP + 0.02,
        skin: v === 1 ? 1 : 2,
        yaw: Math.sin(cell * 3.7) * 0.09,
        size: CELL,
        seed: (cell * 0.37) % 1,
        foot: 0,
      }),
      cell,
    };
  }
  private large(v: number, b: number): Thing {
    const { x, z } = middle(b);
    return thing(v === 1 ? 'cross' : 'ring', x, z, {
      y: TOP + 0.03,
      skin: v === 1 ? 1 : 2,
      size: BIG * CELL,
      seed: (b * 0.21) % 1,
      foot: 0,
    });
  }

  protected lay(next: TileInput) {
    this.tiles = next.won.map((w, b) => {
      const { x, z } = middle(b),
        turned = Math.abs(w) === 1;
      return {
        base: thing('tile', x, z, {
          y: THICK,
          tip: turned ? Math.PI : 0,
          skin: 3,
          seed: (b * 0.37) % 1,
          foot: 0,
          // Full with no winner: it sinks back into the wall.
          ...(w === 2 ? { y: THICK - 0.08 } : {}),
        }),
        big: turned ? this.large(w, b) : undefined,
      };
    });
    this.marks9 = next.cells.flatMap((v, i) => {
      const w = next.won[boardOf(i)]!;
      if (!v || Math.abs(w) === 1) return [];
      const m = this.small(v, i);
      if (w === 2) {
        m.y -= 0.08;
        m.alpha = 0.45;
      }
      return [m];
    });
  }

  /** The tile turns over in the air, and what was on it goes under. */
  private flip(b: number, v: number, wait: number, wave = 0) {
    const t = this.tiles[b]!,
      gone = this.marks9.filter((m) => boardOf(m.cell) === b),
      flat = gone.map((m) => ({ z: m.z - t.base.z, y: m.y - THICK })),
      big = this.large(v, b),
      under = big.y - THICK,
      home = THICK;
    big.alpha = 0;
    t.big = big;
    const turn = (u: number) => {
      const a = Math.PI * ease(u),
        y = home + Math.sin(Math.PI * u) * 1.5,
        c = Math.cos(a),
        s = Math.sin(a);
      t.base.y = y;
      t.base.tip = a;
      gone.forEach((m, i) => {
        m.tip = a;
        m.y = y + flat[i]!.y * c - flat[i]!.z * s;
        m.z = t.base.z + flat[i]!.y * s + flat[i]!.z * c;
      });
      big.alpha = u > 0.25 ? 1 : 0;
      big.tip = u === 1 ? 0 : a - Math.PI;
      big.y = y - under * c;
      big.z = t.base.z - under * s;
    };
    this.act(wait, 720 + wave, (u) => {
      turn(u);
      if (u === 1) this.marks9 = this.marks9.filter((m) => !gone.includes(m));
    });
    this.act(wait + 700, 0, () => sound('turn'));
  }

  protected play(before: TileInput, next: TileInput) {
    const to = next.last,
      fresh = next.cells.flatMap((v, i) => (v !== before.cells[i] ? [i] : []));
    if (to === undefined || fresh.length !== 1 || fresh[0] !== to) {
      if (!fresh.length) return;
      this.lay(next);
      // A new game: the tiles turn back to their painted side, one after another.
      this.tiles.forEach(({ base }, b) => {
        base.tip = Math.PI;
        this.act(((b % 3) + Math.floor(b / 3)) * 90, 560, (u) => {
          base.tip = Math.PI * (1 - ease(u));
          base.y = THICK + Math.sin(Math.PI * u) * 1.4;
        });
      });
      this.act(650, 0, () => sound('turn'));
      return;
    }
    const m = this.small(next.cells[to]!, to),
      { y, yaw } = m,
      b = boardOf(to),
      w = next.won[b]!;
    this.marks9.push(m);
    this.act(0, 210, (u) => {
      m.y = y + (1 - u * u) * 0.9;
      m.size = CELL * (1 + 0.5 * (1 - u));
      m.yaw = yaw + (1 - u) * 0.25;
      m.alpha = Math.min(1, 0.2 + u * 1.6);
    });
    this.act(205, 0, () => sound('mark'));
    if (w === before.won[b]) return;
    if (w === 2) {
      for (const it of this.marks9)
        if (boardOf(it.cell) === b) {
          const from = it.y;
          this.act(450, 350, (u) => {
            it.y = (it === m ? y : from) - 0.08 * ease(u);
            it.alpha = 1 - 0.55 * u;
          });
        }
      const { base } = this.tiles[b]!;
      this.act(450, 350, (u) => (base.y = THICK - 0.08 * ease(u)));
      return;
    }
    // `m` still falls when this is set up, so it's measured from where it lands.
    m.y = y;
    this.flip(b, w, 420);
    m.y = y + 0.9;
    next.line.forEach((l, k) => {
      const wait = 1300 + k * 170;
      this.act(wait, 520, (u) => {
        const { base, big } = this.tiles[l]!,
          up = Math.sin(Math.PI * u);
        base.y = THICK + up * 0.6;
        if (big) {
          big.y = TOP + 0.03 + up * 0.6;
          big.glow = up * 0.7;
        }
      });
      this.act(wait, 0, () => sound('line'));
    });
  }

  protected override settle(next: TileInput, before?: TileInput) {
    const { pick, open, sent, line, last } = next;
    this.frames.forEach((f, b) => {
      const on = line.length ? line.includes(b) : open.includes(b),
        to = on ? 1 : b === sent ? 0.99 : 0,
        from = f.alpha;
      f.skin = b === sent && !on ? 5 : 4;
      if (from === to) return;
      const wait = before && before.revision !== next.revision && next.moving && on ? (next.won.some((w, i) => w !== before.won[i]) ? 1150 : 260) : 0; // prettier-ignore
      if (!next.moving) f.alpha = to;
      else {
        if (wait) f.alpha = 0;
        this.act(wait, 180, (u) => (f.alpha = mix(wait ? 0 : from, to, u)));
      }
    });
    if (last === undefined || Math.abs(next.won[boardOf(last)]!) === 1) this.spot.alpha = 0;
    else {
      const { x, z } = square(last);
      Object.assign(this.spot, { x, z, alpha: 0.99 });
    }
    if (pick === undefined) this.ghost = undefined;
    else if (this.ghost?.cell !== pick) {
      const g = (this.ghost = this.small(next.turn, pick)),
        { y } = g;
      g.alpha = 0.55;
      if (next.moving) this.act(0, 160, (u) => (g.y = y + 0.4 * (1 - out(u))));
    }
  }
}
export const openTiles = (canvas: HTMLCanvasElement, onView: () => void) =>
  new TileStage(canvas, onView);
