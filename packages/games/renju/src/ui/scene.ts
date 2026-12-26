import {
  PointStage,
  crossing,
  hall,
  knock,
  lathe,
  moulding,
  out,
  play,
  ring,
  rounded,
  slab,
  thing,
  type PointInput,
  type Strike,
  type Thing,
  type World,
} from '@jackdaw/boards/solid';
import { LETTERS, SIZE, STAR_POINTS, colOf, rowOf } from '../board';
import type { Flight } from './dragon';
import { FLAME } from './pearls';

export interface PearlInput extends PointInput {
  /** Crossings Black may not take. */
  fouls: number[];
  /** Fours, or the winning five, strung on a gold cord. */
  cords: number[][];
  /** The winning five, and when the dragon lights each. */
  lit: Flight | null;
  /** Goes up each time a pearl is refused. */
  shake: number;
}

type Noise = 'set' | 'take' | 'light';
const strike: Strike<Noise> = (ac, to, kind, at) => {
  if (kind === 'light') ring(ac, to, at, 900 + ((at * 977) % 500), 0.5, 0.05);
  else knock(ac, to, at, 1080 + ((at * 977) % 140), kind === 'set' ? 0.42 : 0.12);
};

const STEP = 8 / SIZE;
const HIGH = 0.82;

/** The flame's outline, from the same drawing as the flat board's. */
function flame() {
  const curves = FLAME.slice(1, -1).split('C'),
    read = (s: string) => (s.match(/-?\d*\.?\d+/g) ?? []).map(Number),
    points: [number, number][] = [];
  let [x, y] = read(curves[0]!) as [number, number];
  for (const c of curves.slice(1)) {
    const [ax, ay, bx, by, cx, cy] = read(c) as [number, number, number, number, number, number];
    for (let k = 1; k <= 6; k++) {
      const t = k / 6,
        s = 1 - t;
      points.push([
        s ** 3 * x + 3 * s * s * t * ax + 3 * s * t * t * bx + t ** 3 * cx,
        s ** 3 * y + 3 * s * s * t * ay + 3 * s * t * t * by + t ** 3 * cy,
      ]);
    }
    [x, y] = [cx, cy];
  }
  return slab(points, 0, 0.012);
}
/** A rail that rolls over from the inside out. */
const rail = (from: number, to: number, high: number) =>
  moulding(
    [
      [0, -0.05],
      [0, 0.72],
      [0.12, 0.95],
      [0.24, 1],
      [0.76, 1],
      [0.88, 0.95],
      [1, 0.72],
      [1, -1.6],
    ].map(([u, y]) => [from + (to - from) * u!, y! * high] as const),
  );

const world: World = {
  shapes: {
    stone: lathe(
      Array.from({ length: 17 }, (_, i) => {
        const a = (i / 16 - 0.5) * Math.PI;
        return [i % 16 ? 0.445 * Math.cos(a) : 0, (HIGH / 2) * (1 + Math.sin(a))] as const;
      }),
      36,
    ),
    bead: lathe(
      Array.from({ length: 7 }, (_, i) => {
        const a = (i / 6 - 0.5) * Math.PI;
        return [i % 6 ? 0.075 * Math.cos(a) : 0, 0.075 * Math.sin(a)] as const;
      }),
      12,
    ),
    halo: lathe(
      [
        [0.44, 0.01],
        [0.47, 0.06],
        [0.55, 0.06],
        [0.58, 0.01],
      ],
      36,
    ),
    flame: flame(),
    wide: rail(4.36, 4.76, 0.26),
    slim: rail(4.03, 4.14, 0.1),
  },
  outline: (narrow) => rounded(narrow ? 4.13 : 4.75, narrow ? 4.13 : 4.75, 0.01),
  depth: 0.45,
  tilt: 0,
  tall: 0.3,
  letters: LETTERS + '0123456789',
  marks: [SIZE, SIZE],
  cloth: '/games/renju/cloth.webp',
  skin: `
uniform vec3 uInlay,uLattice;
vec3 skin(vec3 own,vec3 n,vec4 g,vec3 body,vec3 vein,inout float gloss){
  if(gloss>.85){
    // Nacre: rings of another color lie under the light, no two pearls alike.
    float r=1.-n.y,w=r*5.+g.g*2.6+g.r*1.5;
    vec3 c=mix(body,vein,.5*smoothstep(.12,.75,r)*(.65+.35*sin(w*2.)));
    return c*(1.+.12*sin(w*3.+vec3(0.,2.1,4.2)));
  }
  if(gloss>.7){
    // The rail: red lacquer rounded over a dark lattice of mother-of-pearl.
    float m=max(abs(own.x),abs(own.z)),along=abs(own.x)>abs(own.z)?own.z:own.x;
    if(m>4.46&&m<4.66&&n.y>.9){
      vec2 q=vec2(along*9.,(m-4.46)*10.-1.),k=abs(fract(vec2(q.x+q.y,q.x-q.y)*.5)-.5);
      float fleck=smoothstep(.2,.26,min(k.x,k.y));
      vec3 hue=.86+.14*sin(floor(q.x+q.y)*2.4+vec3(0.,2.,4.));
      return mix(vein,uLattice*hue,fleck*.8);
    }
    return mix(body,uInlay,.8*smoothstep(.02,.008,min(abs(m-4.45),abs(m-4.67))));
  }
  return body;
}`,
  floor: `
uniform vec3 uFace,uFaceDeep,uLine,uFoul,uSilk,uThread;uniform float uFar;
const float N=${SIZE}.;
vec3 top(vec2 p,float ww,inout float mirror){
  vec4 g=texture(uGrain,p*.09),fine=texture(uGrain,p*.5+.3);
  vec3 c=mix(uFace,uFaceDeep,g.g*.55+.1*fine.r);
  float m=max(abs(p.x),abs(p.y));
  vec2 q=(p+4.)*N/8.,s=floor(q),f=fract(q)-.5;
  float wide=ww*N/8.,pen=max(.017,.5*wide);
  if(m<4.){
    float ink=max(edge(abs(f.x)-pen,wide)*step(.5-pen,q.y)*step(q.y,N-.5+pen),edge(abs(f.y)-pen,wide)*step(.5-pen,q.x)*step(q.x,N-.5+pen));
    c=mix(c,uLine,ink*.8);
    // Four-pointed stars of shell.
    float star=1e3;
    ${STAR_POINTS.map((i) => `star=min(star,dot(sqrt(abs(q-vec2(${colOf(i)}.5,${rowOf(i)}.5))),vec2(1.)));`).join('\n    ')}
    c=mix(c,uLine*1.15,edge(star*star-.34,wide*2.));
    uvec4 k=texelFetch(uMarks,ivec2(s),0);
    float d=length(f);
    if(k.r==1u){
      vec2 x=abs(vec2(f.x+f.y,f.x-f.y))*.7071;
      c=mix(c,uFace*.75,edge(d-.34,wide)*.7);
      c=mix(c,uFoul,edge(max(min(x.x,x.y)-.045,max(x.x,x.y)-.22),wide));
    }
  }else if(uNarrow<.5){
    c=mix(c,uLine,edge(abs(m-4.03)-.012,ww)*.8);
    vec2 u=p+4.;float ink=0.,z=.26,cell=8./N;
    if(u.y>8.&&u.x>0.&&u.x<8.)ink=letter(floor(q.x),vec2((u.x-(floor(q.x)+.5)*cell)/z+.5,(u.y-8.06)/z));
    if(u.x<0.&&u.y>0.&&u.y<8.){
      float row=N-floor(q.y),v=(u.y-(floor(q.y)+.5)*cell)/z+.5,x=(u.x+.19)/z;
      ink=row<10.?letter(N+row,vec2(x+.5,v)):max(letter(N+1.,vec2(x+.76,v)),letter(N+row-10.,vec2(x+.24,v)));
    }
    c=mix(c,uLine*1.1,ink);
  }
  mirror=.16;
  return c;
}
// The dragon tapestry, woven tone on tone in silk.
vec3 table(vec2 p,float ww){
  vec2 u=abs(mod((p+vec2(4.4,7.))*vec2(.105,.056)+1.,2.)-1.);
  vec3 t=texture(uCloth,u).rgb;
  float weft=.5+.5*mix(sin(p.y*70.),0.,smoothstep(.03,.08,ww));
  float l=smoothstep(.12,.62,dot(t,vec3(.35,.5,.15)));
  vec3 c=mix(uSilk,uThread,l*.85)*(.97+.05*weft);
  c=mix(c,c*(t/(dot(t,vec3(.333))+.05)),.28);
  return c*mix(1.,uFar,smoothstep(4.,13.,length(p)));
}`,
  looks: {
    light: hall(
      {
        uFace: '#a94a38',
        uFaceDeep: '#8c3528',
        uLine: '#e6c79a',
        uFoul: '#f6e3bd',
        uInlay: '#dcae62',
        uLattice: '#8fa79a',
        uSilk: '#a9b9b2',
        uThread: '#c9d2c6',
        uBody0: '#7d2f24',
        uBody1: '#1d2430',
        uVein1: '#3b6a6e',
        uBody2: '#f3ebe0',
        uVein2: '#dcb8b4',
        uBody3: '#96382a',
        uVein3: '#2b2723',
        uBody4: '#e2ab4c',
        uBody5: '#ee9a3c',
        uBody6: '#fbe7b0',
        uSunlit2: 0.74,
        uEdge2: 0.36,
        uGloss0: 0.1,
        uGloss1: 1,
        uGloss2: 0.95,
        uGloss3: 0.8,
        uGloss4: 0.6,
        uGloss5: 0.05,
        uGloss6: 0.05,
        uFar: 0.95,
      },
      {
        uSunColor: [1.9, 1.8, 1.6],
        uSky: [0.44, 0.48, 0.53],
        uFloorGlow: [0.26, 0.17, 0.15],
        uRim1: [0.2, 0.27, 0.32],
      },
    ),
    dark: hall(
      {
        uFace: '#7b3029',
        uFaceDeep: '#5c211f',
        uLine: '#c39f6b',
        uFoul: '#f0d9ae',
        uInlay: '#b48a4a',
        uLattice: '#5f786f',
        uSilk: '#131b27',
        uThread: '#263545',
        uBody0: '#481a18',
        uBody1: '#121720',
        uVein1: '#2f5b62',
        uBody2: '#eae0d4',
        uVein2: '#cfa9a8',
        uBody3: '#64231f',
        uVein3: '#151516',
        uBody4: '#cf9743',
        uBody5: '#e08c35',
        uBody6: '#f6dfae',
        uSunlit2: 0.74,
        uEdge2: 0.36,
        uGloss0: 0.1,
        uGloss1: 1,
        uGloss2: 0.95,
        uGloss3: 0.8,
        uGloss4: 0.6,
        uGloss5: 0.05,
        uGloss6: 0.05,
        uFar: 0.8,
      },
      {
        uSunColor: [1.8, 1.58, 1.28],
        uSky: [0.34, 0.4, 0.5],
        uFloorGlow: [0.22, 0.13, 0.12],
        uRim1: [0.28, 0.35, 0.42],
      },
    ),
  },
};

export class PearlStage extends PointStage<PearlInput> {
  private beads: Thing[] = [];
  private flames: Thing[] = [];
  /** Round the last pearl. */
  private halo?: Thing;

  constructor(canvas: HTMLCanvasElement, onView: () => void) {
    super(canvas, world, onView, SIZE, HIGH, (kind) => play(strike, kind));
  }

  protected override things(): Thing[] {
    const rail = thing(this.narrow ? 'slim' : 'wide', 0, 0, { skin: 3, foot: 0 });
    const halo = this.halo ? [this.halo] : [];
    return [rail, ...halo, ...this.flames, ...this.beads, ...super.things()];
  }

  protected override lay(next: PearlInput) {
    super.lay(next);
    this.string(next);
    this.kindle(next);
  }

  protected override play(before: PearlInput, next: PearlInput) {
    super.play(before, next);
    this.string(next, before);
    this.kindle(next, before);
  }

  /** The pearls around a new one are knocked aside and roll back. */
  protected override landed(to: number) {
    const at = crossing(to, SIZE);
    for (const s of this.stones) {
      const x = s.x - at.x,
        z = s.z - at.z,
        far = Math.hypot(x, z) / STEP;
      if (!far || far > 2.3) continue;
      const home = crossing(s.cell, SIZE),
        push = 0.15 / far / far;
      this.act(210 + far * 34, 420, (u) => {
        const swing = Math.sin(u * Math.PI * 2) * (1 - u) * push;
        s.x = home.x + x * swing * 1.4;
        s.z = home.z + z * swing * 1.4;
        s.tip = swing * 2;
        s.axis = Math.atan2(-x, z);
        if (u === 1) s.tip = s.axis = 0;
      });
    }
  }

  /** Gold beads between the pearls of a four or a five, and past its ends. */
  private string(next: PearlInput, before?: PearlInput) {
    const old = new Set(before?.cords.map((c) => c.join()));
    this.beads = [];
    for (const cord of next.cords) {
      const a = crossing(cord[0]!, SIZE),
        b = crossing(cord.at(-1)!, SIZE),
        far = Math.hypot(b.x - a.x, b.z - a.z),
        reach = 0.72 * STEP,
        gap = 0.15 * STEP,
        fresh = before && !old.has(cord.join());
      const pearls = cord.map((i) => crossing(i, SIZE));
      for (let d = -reach; d <= far + reach + 1e-6; d += gap) {
        const x = a.x + ((b.x - a.x) * d) / far,
          z = a.z + ((b.z - a.z) * d) / far;
        if (pearls.some((p) => Math.hypot(p.x - x, p.z - z) < 0.36 * STEP)) continue;
        const bead = thing('bead', x, z, { y: 0.09 * STEP, size: STEP * 1.25, skin: 4, foot: 0.1 });
        this.beads.push(bead);
        if (!fresh) continue;
        bead.alpha = 0;
        this.act(330 + ((d + reach) / (far + 2 * reach)) * 380, 120, (u) => (bead.alpha = u));
      }
      if (!fresh) continue;
      // They hop in turn as the cord goes through.
      cord.forEach((i, k) => {
        const s = this.stones.find((p) => p.cell === i);
        if (s && i !== next.last)
          this.act(340 + k * 80, 340, (u) => (s.y = Math.sin(Math.PI * u) * 0.24 * STEP));
      });
    }
  }

  /** Each winning pearl takes fire as the dragon passes it. */
  private kindle(next: PearlInput, before?: PearlInput) {
    this.flames = [];
    next.lit?.line.forEach((i, k) => {
      const { x, z } = crossing(i, SIZE);
      const own = [
        thing('flame', x, z, { y: 0.004, size: STEP, skin: 5, foot: 0 }),
        thing('flame', x, z + 0.06 * STEP, { y: 0.02, size: STEP * 0.76, skin: 6, foot: 0 }),
      ];
      this.flames.push(...own);
      if (!before) return;
      const full = own.map((f) => f.size),
        at = next.lit!.litAt[k]!,
        s = this.stones.find((p) => p.cell === i);
      own.forEach((f) => (f.alpha = 0));
      this.act(at, 420, (u) => {
        own.forEach((f, j) => {
          f.alpha = 1;
          f.size = full[j]! * (out(u) + 0.25 * Math.sin(Math.PI * u));
        });
        if (s) {
          s.y = Math.sin(Math.PI * u) * 0.4 * STEP;
          s.glow = Math.sin(Math.PI * u) * 0.5;
        }
      });
      this.act(at, 0, () => play(strike, 'light'));
      this.act(at + 420, 5200, (u) => {
        const calm = Math.min(1, (1 - u) * 4);
        own.forEach((f, j) => {
          f.yaw = Math.sin(u * 34 + k * 1.7 + j) * 0.1 * calm;
          f.size = full[j]! * (1 + Math.sin(u * 47 + k * 2.3 + j) * 0.05 * calm);
        });
      });
    });
  }

  protected override settle(next: PearlInput, before?: PearlInput) {
    super.settle(next, before);
    const { last } = next;
    if (last === undefined || next.lit) this.halo = undefined;
    else if (!this.halo || before?.last !== last) {
      const { x, z } = crossing(last, SIZE),
        halo = (this.halo = thing('halo', x, z, { size: STEP, skin: 4, foot: 0 }));
      // It spreads out from under the pearl as that lands.
      if (this.busy) {
        halo.size = 0;
        this.act(230, 260, (u) => (halo.size = STEP * out(u) * (1 + 0.25 * Math.sin(Math.PI * u))));
      }
    }
    const g = this.ghost;
    if (g && before && next.shake !== before.shake && next.moving) {
      const { x } = crossing(g.cell, SIZE);
      this.act(0, 240, (u) => (g.x = x + Math.sin(u * Math.PI * 4) * 0.1 * STEP * (1 - u)));
    }
  }

  protected override mark(next: PearlInput, m: Uint8Array) {
    for (const i of next.fouls) m[i * 4] = 1;
  }
}
