import {
  Stage,
  ease,
  hall,
  knock,
  lathe,
  mix,
  out,
  play,
  slab,
  thing,
  type Shape,
  type StageInput,
  type Strike,
  type Thing,
  type World,
} from '@jackdaw/boards/solid';

export interface RackInput extends StageInput {
  cells: number[];
  turn: number;
  last?: number;
  /** Where the next disc would land. */
  pick?: number;
  /** The winning discs, in order. */
  line: number[];
  over: boolean;
}
interface Disc extends Thing {
  v: number;
  cell: number;
}

const strike: Strike<'land' | 'win' | 'spill'> = (ac, to, kind, at) =>
  kind === 'land'
    ? knock(ac, to, at, 430 + ((at * 977) % 50), 0.55)
    : knock(ac, to, at, kind === 'win' ? 1500 : 620 + ((at * 977) % 260), 0.16);
const sound = (kind: 'land' | 'win' | 'spill') => play(strike, kind);

/** Where a hole of the rack is. The rack is 8 across, and stands: +z is down. */
export const hole = (i: number, w: number, h: number) => ({
  x: ((i % w) + 0.5 - w / 2) * (8 / w),
  z: (Math.floor(i / w) + 0.5 - h / 2) * (8 / w),
});

/** The rack's front: a sheet of `w` by `h` cells with a round hole in each, its lip eased. */
function sieve(w: number, h: number): Shape {
  const o: number[] = [],
    round = 40,
    r = 0.415,
    lip = 0.04,
    high = 0.27,
    low = 0.13;
  const put = (a: number[], b: number[], c: number[], d: number[], n: number[][]) => {
    o.push(...a, ...n[0]!, ...b, ...n[1]!, ...c, ...n[1]!);
    o.push(...a, ...n[0]!, ...c, ...n[1]!, ...d, ...n[0]!);
  };
  for (let i = 0; i < w * h; i++) {
    const x = (i % w) + 0.5 - w / 2,
      z = Math.floor(i / w) + 0.5 - h / 2;
    for (let k = 0; k < round; k++) {
      const at = (j: number, far: number | null, y: number) => {
        const a = (j / round) * Math.PI * 2,
          c = Math.cos(a),
          s = Math.sin(a),
          d = far ?? 0.5 / Math.max(Math.abs(c), Math.abs(s));
        return [x + c * d, y, z + s * d];
      };
      const way = (j: number, y: number) => {
        const a = (j / round) * Math.PI * 2;
        return [-Math.cos(a) * Math.sqrt(1 - y * y), y, -Math.sin(a) * Math.sqrt(1 - y * y)];
      };
      const up = [0, 1, 0],
        j = k + 1;
      put(at(k, r + lip, high), at(j, r + lip, high), at(j, null, high), at(k, null, high), [
        up,
        up,
      ]);
      put(at(k, r, high - lip), at(j, r, high - lip), at(j, r + lip, high), at(k, r + lip, high), [
        way(k, 0.7),
        way(j, 0.7),
      ]);
      put(at(k, r, low), at(j, r, low), at(j, r, high - lip), at(k, r, high - lip), [
        way(k, 0),
        way(j, 0),
      ]);
    }
  }
  return new Float32Array(o);
}
/** Two posts on feet, and the bar along the bottom that keeps the discs in. */
function stand(w: number, h: number, post: number): Shape {
  const x = w / 2,
    z = h / 2,
    box = (x0: number, z0: number, x1: number, z1: number, low: number, high: number) =>
      slab(
        [
          [x0, z0],
          [x1, z0],
          [x1, z1],
          [x0, z1],
        ].map(([a, b]) => [a!, b!] as const),
        low,
        high,
      );
  // `slab` faces its sides outward from the middle of the rack, so each is built there and moved.
  const move = (s: Shape, dx: number, dz: number) => {
    for (let i = 0; i < s.length; i += 6) {
      s[i]! += dx;
      s[i + 2]! += dz;
    }
    return s;
  };
  const parts = [-1, 1].flatMap((s) => [
    move(box(-post / 2, -z - 0.2, post / 2, z + 0.42, -0.25, 0.34), s * (x + post / 2), 0),
    move(box(-post, -0.1, post, 0.1, -0.3, 0.42), s * (x + post / 2), z + 0.42),
  ]);
  parts.push(move(box(-x, -0.17, x, 0.17, -0.2, 0.3), 0, z + 0.17));
  const all = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.length;
  }
  return all;
}

const THICK = 0.11;
const world = (w: number, h: number): World => {
  const step = 8 / w,
    half = (h * step) / 2;
  return {
    shapes: {
      disc: lathe(
        [
          [0, -THICK],
          [0.44, -THICK],
          [0.468, -THICK * 0.6],
          [0.468, THICK * 0.6],
          [0.44, THICK],
          [0.385, THICK],
          [0.365, THICK * 0.72],
          [0, THICK * 0.72],
        ],
        44,
      ),
      sheet: sieve(w, h),
      halo: lathe(
        [
          [0.415, 0.27],
          [0.425, 0.3],
          [0.468, 0.3],
          [0.478, 0.27],
        ],
        44,
      ),
      wide: stand(w, h, 0.3),
      slim: stand(w, h, 0.12),
    },
    outline: (narrow) => {
      const x = 4 + (narrow ? 0.12 : 0.36) * step,
        top = -half - 0.24 * step,
        low = half + 0.54 * step;
      return [
        [-x, top],
        [x, top],
        [x, low],
        [-x, low],
      ];
    },
    depth: 0.5,
    tilt: 0,
    tall: 0.3,
    bare: true,
    far: true,
    sun: [-0.42, 0.78, -0.46],
    marks: [1, 1],
    skin: `
vec3 skin(vec3 own,vec3 n,vec4 g,vec3 body,vec3 vein,inout float gloss){
  if(gloss>.52){
    // A disc is stamped in the middle: a bar on red, a ring on yellow.
    float r=length(own.xz),w=.012;
    float mark=gloss<.57
      ?smoothstep(w,-w,max(abs(own.x)-.21,abs(own.z)-.052))
      :smoothstep(w,-w,abs(r-.19)-.042);
    vec3 c=body*(.94+.12*g.g);
    c=mix(c,body*.72,smoothstep(.012,0.,abs(r-.372)));
    return mix(c,vein,mark*step(.5,n.y));
  }
  // Painted boards, a little worn.
  return mix(body,vein,smoothstep(.45,.9,g.g)*.35);
}`,
    floor: `
uniform vec3 uAir,uHaze,uHill,uWater,uDeep,uGlow,uDeck,uSeam;
const float H=${half.toFixed(3)};
vec3 top(vec2 p,float ww,inout float mirror){return uDeck;}
float hill(float x,float s){return texture(uGrain,vec2(x*.021+s,s*.37)).g+.35*texture(uGrain,vec2(x*.09+s,.7)).r;}
// The river at first light, seen from the end of the pier the rack stands on.
vec3 table(vec2 p,float ww){
  float shore=-.55,deck=H-.75,w=ww+.01;
  vec2 sun=uNarrow>.5?vec2(2.7,-H-.7):vec2(9.1,-H+.75);
  vec3 c=mix(uAir,uHaze,smoothstep(-H-3.,shore,p.y));
  float d=distance(p,sun);
  c=mix(c,uGlow,.45*exp(-d*.75)+smoothstep(w,-w,d-.52)*.8);
  for(int i=0;i<3;i++){
    float k=float(i),line=shore-(1.75-k*.5)*hill(p.x,k*.31+.12)-.12+k*.1;
    vec3 tone=mix(uHill,uHaze,.62-.3*k);
    c=mix(c,mix(tone,uHaze,smoothstep(line,shore+.25,p.y)*.55),smoothstep(-w,w,p.y-line));
  }
  if(p.y>shore){
    float near=p.y-shore;
    vec4 g=texture(uGrain,vec2(p.x*.05,p.y*.5/(1.+near*.25)));
    c=mix(uWater,uDeep,smoothstep(0.,3.4,near)*.7);
    c*=.95+.1*g.g;
    // Its light on the water, broken by the ripples.
    float path=exp(-pow((p.x-sun.x)/(.35+near*.3),2.));
    float dash=smoothstep(.52,.62,texture(uGrain,vec2(p.x*.11,p.y*1.3)).g);
    c=mix(c,uGlow,path*dash*.4*smoothstep(0.,.1,near));
    c=mix(c,uHaze,.5*smoothstep(.18,0.,near));
  }
  if(p.y>deck-w){
    // Weathered planks running away toward the water.
    float t=p.y+2.2-H*.35,u=p.x/t*3.2,k=floor(u),f=fract(u),wide=fwidth(u)+.012;
    vec4 g=texture(uGrain,vec2(k*.37+f*.12,2.2/t+k*.21));
    vec3 b=uDeck*(.93+.1*fract(sin(k*12.99)*43758.5))*(.94+.14*g.g);
    b=mix(b,uSeam,smoothstep(.02+wide,.02,min(f,1.-f))*.75);
    b=mix(b,uSeam,.7*smoothstep(.09,.0,p.y-deck));
    // The dark under the rack.
    b*=1.-.38*smoothstep(1.,.3,length(vec2(max(abs(p.x)-3.9,0.)*2.2,(p.y-H-.42)*2.4)));
    c=mix(c,b,smoothstep(-w,w,p.y-deck));
  }
  return c;
}`,
    looks: {
      light: hall(
        {
          uAir: '#a9c6d2',
          uHaze: '#cddcdc',
          uHill: '#7fa1ad',
          uWater: '#a8c5cc',
          uDeep: '#86abb7',
          uGlow: '#f6e6bd',
          uDeck: '#aebcb9',
          uSeam: '#6f868b',
          uBody1: '#b1493a',
          uVein1: '#f3e3c3',
          uBody2: '#e9b956',
          uVein2: '#8a5628',
          uBody3: '#4b7788',
          uVein3: '#3d6576',
          uBody4: '#365767',
          uVein4: '#2c4857',
          uBody5: '#fbf3d8',
          uGloss1: 0.55,
          uGloss2: 0.6,
          uGloss3: 0.4,
          uGloss4: 0.35,
          uGloss5: 0.3,
          uSunlit2: 0.8,
        },
        {
          uSunColor: [1.7, 1.6, 1.42],
          uSky: [0.5, 0.55, 0.6],
          uFloorGlow: [0.3, 0.34, 0.36],
        },
      ),
      dark: hall(
        {
          uAir: '#0f1a2c',
          uHaze: '#2a3a50',
          uHill: '#141f33',
          uWater: '#1d2d42',
          uDeep: '#132033',
          uGlow: '#cdbd92',
          uDeck: '#26333f',
          uSeam: '#111a26',
          uBody1: '#b9513f',
          uVein1: '#efdcb8',
          uBody2: '#dfb35c',
          uVein2: '#7a4b24',
          uBody3: '#2f4a61',
          uVein3: '#263d52',
          uBody4: '#203448',
          uVein4: '#192a3b',
          uBody5: '#e9dcb4',
          uGloss1: 0.55,
          uGloss2: 0.6,
          uGloss3: 0.4,
          uGloss4: 0.35,
          uGloss5: 0.3,
          uSunlit2: 0.8,
        },
        {
          uSunColor: [1.6, 1.45, 1.25],
          uSky: [0.38, 0.44, 0.54],
          uFloorGlow: [0.2, 0.25, 0.31],
        },
      ),
    },
  };
};

class RackStage extends Stage<RackInput> {
  private discs: Disc[] = [];
  /** The last board's discs, on their way out at the bottom. */
  private spilled: Disc[] = [];
  private halos: Thing[] = [];
  private ghost?: Disc;
  private step: number;

  constructor(
    canvas: HTMLCanvasElement,
    onView: () => void,
    private w: number,
    private h: number,
  ) {
    super(canvas, world(w, h), onView);
    this.step = 8 / w;
  }

  protected things(): Thing[] {
    const own = { size: this.step, foot: 0 };
    return [
      ...this.discs,
      ...this.spilled,
      thing(this.narrow ? 'slim' : 'wide', 0, 0, { ...own, skin: 4 }),
      thing('sheet', 0, 0, { ...own, skin: 3 }),
      ...this.halos,
      ...(this.ghost ? [this.ghost] : []),
    ];
  }

  private disc(v: number, cell: number): Disc {
    const { x, z } = hole(cell, this.w, this.h);
    return {
      ...thing('disc', x, z, {
        size: this.step,
        skin: v === 1 ? 1 : 2,
        yaw: Math.sin(cell * 5.1) * 0.22,
        seed: (cell * 0.37) % 1,
        foot: 0,
      }),
      v,
      cell,
    };
  }
  private ring(cell: number) {
    const { x, z } = hole(cell, this.w, this.h);
    return thing('halo', x, z, { size: this.step, skin: 5, foot: 0 });
  }
  /** What's marked: the last disc, or the ones that won. The rest stand back. */
  private crown(next: RackInput) {
    const { line, last } = next;
    this.halos = (line.length ? line : last === undefined ? [] : [last]).map((i) => this.ring(i));
    return line.length > 0;
  }

  protected lay(next: RackInput) {
    this.spilled = [];
    this.discs = next.cells.flatMap((v, i) => (v ? [this.disc(v, i)] : []));
    if (this.crown(next))
      for (const d of this.discs) if (!next.line.includes(d.cell)) d.alpha = 0.4;
  }

  protected play(before: RackInput, next: RackInput) {
    const fresh = next.cells.flatMap((v, i) => (v && v !== before.cells[i] ? [i] : [])),
      gone = before.cells.some((v, i) => v && v !== next.cells[i]);
    if (gone) {
      // A new board: the bar slides away and the old discs pour out.
      const old = this.discs;
      this.lay(next);
      this.spilled = old;
      const floor = (this.h * this.step) / 2;
      for (const d of old) {
        const from = d.z,
          see = d.alpha;
        this.act(((d.cell % this.w) * 45) % 300, 620, (u) => {
          d.z = from + u * u * (2 * floor + 2.4);
          d.alpha = see * Math.max(0, Math.min(1, 1 - (d.z - floor) / 0.8));
          if (u === 1) this.spilled = this.spilled.filter((o) => o !== d);
        });
      }
      for (let k = 0; k < Math.min(6, old.length); k++)
        this.act(260 + k * 60, 0, () => sound('spill'));
      return;
    }
    if (fresh.length !== 1 || fresh[0] !== next.last) {
      if (fresh.length) this.lay(next);
      return;
    }
    const to = fresh[0]!,
      d = this.disc(next.cells[to]!, to);
    this.discs.push(d);
    this.halos = [];
    const { z, yaw } = d,
      top = -((this.h * this.step) / 2) - 0.7 * this.step,
      rows = (z - top) / this.step,
      fall = 165 * Math.sqrt(rows),
      all = fall + 200,
      spin = (to % 2 ? 1 : -1) * rows * 0.35;
    d.z = top;
    d.alpha = 0;
    this.act(0, all, (u) => {
      const t = u * all;
      if (t < fall) {
        const k = t / fall;
        d.z = mix(top, z, k * k);
        d.yaw = yaw + spin * (1 - k);
        d.alpha = Math.min(1, k * 4);
      } else {
        const k = (t - fall) / 200;
        d.z = z - 4 * k * (1 - k) * (0.05 + rows * 0.022) * this.step;
        d.yaw = yaw;
        d.alpha = 1;
      }
    });
    this.act(fall, 0, () => sound('land'));

    const won = this.crown(next);
    this.halos.forEach((o, k) => {
      const wait = won ? all + 120 + k * 130 : fall;
      o.alpha = 0;
      this.act(wait, 200, (u) => {
        o.alpha = u;
        o.size = this.step * (1 + 0.1 * Math.sin(Math.PI * u));
      });
      if (won) this.act(wait, 0, () => sound('win'));
    });
    if (!won) return;
    for (const o of this.discs) {
      const k = next.line.indexOf(o.cell);
      if (k < 0) this.act(all + 100, 500, (u) => (o.alpha = mix(1, 0.4, ease(u))));
      else
        this.act(all + 120 + k * 130, 520, (u) => {
          o.glow = Math.sin(Math.PI * u) * 0.9;
          o.yaw = this.disc(1, o.cell).yaw + ease(u) * Math.PI * 2;
        });
    }
  }

  protected override settle(next: RackInput) {
    const { pick } = next;
    if (pick === undefined) this.ghost = undefined;
    else if (this.ghost?.cell !== pick || this.ghost.v !== next.turn) {
      const g = (this.ghost = this.disc(next.turn, pick));
      g.alpha = 0.5;
      if (next.moving) {
        const { z } = g;
        this.act(0, 200, (u) => (g.z = z - (1 - out(u)) * 0.5 * this.step));
      }
    }
  }
}

const made = new Map<string, (canvas: HTMLCanvasElement, onView: () => void) => RackStage>();
/** Builds the scene for a rack of this size. The same function each time, as the board needs. */
export function rackStage(w: number, h: number) {
  const key = w + 'x' + h;
  if (!made.has(key)) made.set(key, (canvas, onView) => new RackStage(canvas, onView, w, h));
  return made.get(key)!;
}
