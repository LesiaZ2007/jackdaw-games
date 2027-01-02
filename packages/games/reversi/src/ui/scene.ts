import {
  Stage,
  bounce,
  ease,
  hall,
  knock,
  lathe,
  mix,
  out,
  play,
  rounded,
  thing,
  type StageInput,
  type Strike,
  type Thing,
  type World,
} from '@jackdaw/boards/solid';

export interface DiscInput extends StageInput {
  cells: number[];
  turn: number;
  last?: { to: number };
  flips: number[];
  /** Where a disc would go, and the ones it would turn. */
  pick?: number;
  would: number[];
  hints: number[];
  /** The winner's side once the round is over. */
  over: boolean;
  won: number;
}
interface Disc extends Thing {
  v: number;
  cell: number;
}

export const across = (i: number) => (i % 8) - 3.5;
export const down = (i: number) => (i >> 3) - 3.5;

type Noise = 'set' | 'turn';
const strike: Strike<Noise> = (ac, to, kind, at) =>
  kind === 'set' ? knock(ac, to, at, 610, 0.5) : knock(ac, to, at, 900 + ((at * 977) % 160), 0.16);
const sound = (kind: Noise) => play(strike, kind);

/** Half a disc's thickness. It's shell above the middle and lacquer below. */
const THICK = 0.075;
const R = 0.42;

const world: World = {
  shapes: {
    disc: lathe([
      [0, -THICK],
      [R * 0.8, -THICK],
      [R * 0.93, -THICK * 0.82],
      [R * 0.99, -THICK * 0.4],
      [R, 0],
      [R * 0.99, THICK * 0.4],
      [R * 0.93, THICK * 0.82],
      [R * 0.8, THICK],
      [0, THICK],
    ]),
  },
  outline: (narrow) => rounded(narrow ? 4.34 : 4.42, narrow ? 4.34 : 4.42, narrow ? 0.12 : 0.22),
  depth: 0.5,
  tilt: 0,
  tall: 0.35,
  letters: 'abcdefgh12345678',
  marks: [8, 8],
  skin: `
vec3 skin(vec3 own,vec3 n,vec4 g,vec3 body,vec3 vein,inout float gloss){
  if(gloss<.2) return body*(.85+g.g*.3);
  float up=smoothstep(-.004,.004,own.y),r=length(own.xz);
  // Shell above, with the lines it grew in; lacquer below.
  float grown=sin((own.x*.8+own.z*.6)*52.+g.g*7.)*.5+.5;
  vec3 c=mix(vein,body*(.93+.07*grown),up);
  c*=1.-.3*smoothstep(.018,.004,abs(r-.31))*step(.5,abs(n.y));
  gloss=.7;
  return c;
}`,
  floor: `
uniform vec3 uFace,uFaceDeep,uLine,uGold,uLacquer,uHint,uWater,uDeep,uGlint,uKoiA,uKoiB,uKoiC;
uniform vec4 uKoi0,uKoi1,uKoi2,uKoi3,uKoi4,uKoi5,uPond;
vec3 top(vec2 p,float ww,inout float mirror){
  float m=max(abs(p.x),abs(p.y));
  if(m>4.){
    vec3 c=uLacquer;
    c=mix(c,uGold,edge(abs(m-4.03)-.022,ww));
    {
      if(uNarrow<.5)c=mix(c,uGold,edge(abs(m-4.36)-.012,ww)*.7);
      vec2 u=p*uTurn+4.;float ink=0.;
      if(u.x<0.&&u.y>0.&&u.y<8.)ink=letter(uTurn>0.?15.-floor(u.y):8.+floor(u.y),vec2((u.x+.34)/.28,(fract(u.y)-.36)/.28));
      if(u.y>8.&&u.x>0.&&u.x<8.)ink=letter(uTurn>0.?floor(u.x):7.-floor(u.x),vec2((fract(u.x)-.36)/.28,(u.y-8.07)/.28));
      c=mix(c,uGold*1.5,ink);
    }
    mirror=.12;return c;
  }
  vec4 g=texture(uGrain,p*.07),g2=texture(uGrain,p*.33+.4);
  // Celadon: a glaze that pools deeper toward the lines, crazed all over.
  vec2 q=p+4.;ivec2 s=ivec2(floor(q));vec2 f=fract(q),e=min(f,1.-f);float rim=min(e.x,e.y);
  vec3 c=mix(uFace,uFaceDeep,g.g*.45+.4*smoothstep(.16,0.,rim));
  c*=1.-.1*smoothstep(.025,0.,abs(g2.r-.5));
  uvec4 k=texelFetch(uMarks,s,0);
  float d=distance(f,vec2(.5));
  if(k.r==1u)c=mix(c,uGold,edge(abs(rim-.07)-.016,ww));
  if(k.g==1u){
    // A ring pressed into the glaze: dark on the side away from the light.
    float ring=edge(abs(d-.15)-.03,ww);
    c=mix(c,uHint*(.8+.5*smoothstep(-.12,.12,(f.x-f.y))),ring*.9);
  }
  c=mix(c,uLine,edge(rim-.016,ww)*.92);
  // The four small studs where the middle begins.
  c=mix(c,uLine,edge(distance(abs(p),vec2(2.))-.065,ww));
  mirror=.17;
  return c;
}
// How far inside a koi this is: nose at +.5, tail at -.5 and fins past it.
float fish(vec2 l,out float fin){
  float t=clamp((l.x+.46)/.96,0.,1.);
  float body=.29*pow(t,.62)*pow(1.-t,.42)-abs(l.y);
  float back=-.36-l.x,y=abs(l.y);
  float tail=min(min(back*.62+.03-y,y-(back-.2)*.75),.34-back);
  vec2 s=vec2(l.x-.17,y-.17),q=vec2(s.x*.5+s.y*.86,s.x*.86-s.y*.5);
  float side=.5-length(q/vec2(.11,.055))*.5;
  fin=max(tail,side*.1);
  return body;
}
void koi(vec2 p,vec4 k,float size,float kind,inout vec3 c){
  vec2 d=p-k.xy;
  if(dot(d,d)>size*size*1.2) return;
  vec2 way=vec2(cos(k.z),sin(k.z));
  vec2 l=vec2(dot(d,way),dot(d,vec2(-way.y,way.x)))/size;
  vec2 under=d-vec2(.16,-.1);
  vec2 m=vec2(dot(under,way),dot(under,vec2(-way.y,way.x)))/size;
  float sway=.075*sin(l.x*5.5+k.w)*smoothstep(.45,-.7,l.x);
  float fin,dim;
  c*=1.-.28*smoothstep(-.03,.05,max(fish(vec2(m.x,m.y-sway),dim),dim));
  l.y-=sway;
  float body=fish(l,fin),w=fwidth(l.x)+.006;
  vec4 g=texture(uGrain,l*.42+kind*.23);
  float patchy=smoothstep(.5,.56,g.g+.1*sin(l.x*9.+kind*2.));
  vec3 skin=kind<1.5?mix(uKoiB,uKoiA,patchy):kind<2.5?uKoiA:kind<3.5?mix(uKoiB,mix(uKoiA,uKoiC,step(.56,g.r)),patchy):kind<4.5?mix(uKoiB,uKoiC,patchy*.9):mix(uKoiA,uKoiB,patchy*.8);
  vec3 web=mix(skin,c,.45)*(.9+.2*sin((l.y/(abs(l.x)+.2))*40.));
  c=mix(c,web,smoothstep(-w,w,fin)*.85);
  float round_=smoothstep(0.,.11,body);
  skin*=.74+.34*round_;
  skin+=.1*smoothstep(.02,0.,abs(l.y))*step(l.x,.25);
  skin*=1.-.8*smoothstep(.022,.014,distance(vec2(l.x,abs(l.y)),vec2(.38,.075)));
  c=mix(c,mix(skin,uWater,.16),smoothstep(-w,w,body));
}
// A pond: clouded green water with koi under it, and a ring that runs out as a disc comes down.
vec3 table(vec2 p,float ww){
  float time=uPond.x;
  vec4 g=texture(uGrain,p*.045+time*.002),h=texture(uGrain,p*.11-time*.004+g.rg*.1);
  vec3 c=mix(uWater,uDeep,smoothstep(.15,.85,g.g));
  koi(p,uKoi0,2.1,1.,c);koi(p,uKoi1,1.8,2.,c);koi(p,uKoi2,2.3,3.,c);
  koi(p,uKoi3,1.6,4.,c);koi(p,uKoi4,1.9,5.,c);koi(p,uKoi5,1.5,1.3,c);
  c=mix(c,uGlint,.2*smoothstep(.05,0.,abs(h.r-.5)));
  vec2 q=abs(p)-4.2;
  float off=length(max(q,0.))+min(max(q.x,q.y),0.);
  for(int i=0;i<2;i++){
    float at=uPond.y*4.5-float(i)*.55;
    c=mix(c,uGlint,uPond.z*step(0.,at)*smoothstep(.07+ww,.0,abs(off-at))*(.8-.35*float(i)));
  }
  return c;
}`,
  looks: {
    light: hall(
      {
        uFace: '#7ba092',
        uFaceDeep: '#5d8578',
        uLine: '#1e3f3a',
        uGold: '#a98a54',
        uLacquer: '#18232a',
        uHint: '#264c45',
        uWater: '#a9cdbf',
        uDeep: '#84b3a8',
        uGlint: '#dcefe2',
        uKoiA: '#e07a3f',
        uKoiB: '#f7efe0',
        uKoiC: '#3a3d46',
        uBody0: '#1b272e',
        uBody1: '#efe6d2',
        uVein1: '#15191f',
        uSunlit1: 0.72,
        uEdge1: 0.4,
        uGloss0: 0.1,
      },
      {
        uSunColor: [1.95, 1.84, 1.6],
        uSky: [0.44, 0.49, 0.54],
        uFloorGlow: [0.18, 0.24, 0.23],
        uRim1: [0.16, 0.2, 0.22],
      },
    ),
    dark: hall(
      {
        uFace: '#52796f',
        uFaceDeep: '#3b5f58',
        uLine: '#112c2a',
        uGold: '#a5854c',
        uLacquer: '#0b1218',
        uHint: '#152f2c',
        uWater: '#17414a',
        uDeep: '#0f2f3a',
        uGlint: '#3f7377',
        uKoiA: '#c9622f',
        uKoiB: '#d8cfbf',
        uKoiC: '#14181f',
        uBody0: '#0e161c',
        uBody1: '#e8dfca',
        uVein1: '#0f1217',
        uSunlit1: 0.72,
        uEdge1: 0.4,
        uGloss0: 0.1,
      },
      {
        uSunColor: [1.85, 1.6, 1.24],
        uSky: [0.34, 0.41, 0.52],
        uFloorGlow: [0.14, 0.2, 0.22],
        uRim1: [0.24, 0.3, 0.36],
      },
    ),
  },
};

const side = (v: number) => (v === 1 ? Math.PI : 0);
const set = (v: number, cell: number): Disc => ({
  ...thing('disc', across(cell), down(cell), {
    y: THICK,
    tip: side(v),
    foot: R,
    seed: (cell * 0.37) % 1,
  }),
  v,
  cell,
});

/** Where each koi starts on its round, how often it goes across and along, and how fast. */
const KOI = [
  { at: 0.4, x: 2, z: 3, off: 0.9, speed: 0.95 },
  { at: 2.1, x: 3, z: 2, off: 2.2, speed: 1.15 },
  { at: 3.3, x: 1, z: 2, off: 0.3, speed: 0.8 },
  { at: 4.4, x: 2, z: 1, off: 1.4, speed: 1.25 },
  { at: 5.2, x: 3, z: 4, off: 2.8, speed: 1 },
  { at: 1.2, x: 1, z: 3, off: 3.9, speed: 1.35 },
];
/** They swim on for this long after each move, slowing at the end. */
const SWIM = 9000;

export class DiscStage extends Stage<DiscInput> {
  private discs: Disc[] = [];
  private ghost?: Disc;
  private koi = KOI.map((k) => ({ ...k, beat: k.at * 3 }));
  private swim = SWIM;
  private time = 0;
  /** How long ago the last disc came down. */
  private ring = Infinity;

  constructor(canvas: HTMLCanvasElement, onView: () => void) {
    super(canvas, world, onView);
  }

  protected override drift(ms: number) {
    this.swim = Math.max(0, this.swim - ms);
    this.ring += ms / 1000;
    const pace = ease(Math.min(1, this.swim / 2500)),
      go = (ms / 1000) * pace;
    this.time += go;
    for (const k of this.koi) {
      const { dx, dz } = this.course(k);
      k.at += (go * k.speed) / Math.max(1.5, Math.hypot(dx, dz));
      k.beat += go * k.speed * 5;
    }
    return this.swim > 0;
  }
  /** Round the whole pond, under the board and out again. */
  private course(k: { at: number; x: number; z: number; off: number }) {
    const { left, right, top, bottom } = this.room,
      wide = (right - left) / 2,
      deep = (bottom - top) / 2,
      a = k.at * k.x,
      b = k.at * k.z + k.off;
    return {
      x: (left + right) / 2 + wide * 0.94 * Math.sin(a),
      z: (top + bottom) / 2 + deep * 0.94 * Math.sin(b),
      dx: wide * k.x * Math.cos(a),
      dz: deep * k.z * Math.cos(b),
    };
  }
  protected override live() {
    const all: Record<string, readonly number[]> = {
      uPond: [this.time, this.ring, Math.max(0, 1 - this.ring / 1.6), 0],
    };
    this.koi.forEach((k, i) => {
      const { x, z, dx, dz } = this.course(k);
      all['uKoi' + i] = [x, z, Math.atan2(dz, dx), -k.beat];
    });
    return all;
  }

  protected things() {
    return this.ghost ? [...this.discs, this.ghost] : this.discs;
  }

  protected lay(next: DiscInput) {
    this.discs = next.cells.flatMap((v, cell) => (v ? [set(v, cell)] : []));
  }

  protected play(before: DiscInput, next: DiscInput) {
    this.swim = SWIM;
    const to = next.last?.to,
      changed = next.cells.flatMap((v, i) => (v !== before.cells[i] ? [i] : []));
    // Only one new disc at a time is a move; anything else is a new board.
    const fresh = changed.filter((i) => !before.cells[i]);
    if (changed.length && (to === undefined || fresh.length !== 1 || fresh[0] !== to)) {
      this.lay(next);
      this.discs.forEach((d) => {
        this.drop(d, 60 * ((d.cell * 5) % 7), 1.4);
      });
      return;
    }
    let end = 0;
    if (to !== undefined && changed.length) {
      const d = set(next.cells[to]!, to);
      this.discs.push(d);
      this.drop(d, 0, 1.1);
      const land = 240;
      for (const i of changed) {
        const it = this.discs.find((x) => x.cell === i);
        if (!it || i === to) continue;
        const dx = across(i) - across(to),
          dz = down(i) - down(to),
          far = Math.max(Math.abs(dx), Math.abs(dz));
        it.v = next.cells[i]!;
        const wait = land + (far - 1) * 85,
          from = side(-it.v),
          goal = from + Math.PI;
        // It turns over away from the disc that caught it, as if pushed.
        this.act(wait, 0, () => (it.axis = Math.atan2(-dx, dz)));
        this.act(wait, 430, (u) => {
          const y = Math.sin(Math.PI * Math.min(1, u / 0.86));
          it.y = THICK + y * (0.62 + far * 0.05);
          it.tip = u === 1 ? side(it.v) : mix(from, goal, ease(Math.min(1, u / 0.88)));
          if (u === 1) it.axis = 0;
        });
        this.act(wait + 370, 0, () => sound('turn'));
        end = Math.max(end, wait + 430);
      }
    }
    if (next.over && !before.over && next.won) {
      // The winner's discs hop in a wave from the last one played.
      const from = to ?? 27;
      for (const d of this.discs)
        if (d.v === next.won) {
          const wait =
            end + 350 + 90 * Math.hypot(across(d.cell) - across(from), down(d.cell) - down(from));
          this.act(wait, 460, (u) => {
            d.y = THICK + Math.sin(Math.PI * u) * 0.5;
            d.glow = Math.sin(Math.PI * u) * 0.8;
          });
          this.act(wait + 440, 0, () => sound('turn'));
        }
    }
  }

  private drop(d: Disc, wait: number, high: number) {
    d.alpha = 0;
    this.act(wait, 330, (u) => {
      d.y = THICK + bounce(u, 0.7) * high;
      d.alpha = Math.min(1, u * 5);
    });
    this.act(wait + 231, 0, () => {
      sound('set');
      this.ring = 0;
    });
  }

  protected override settle(next: DiscInput, before?: DiscInput) {
    const { pick } = next;
    if (pick === undefined) this.ghost = undefined;
    else if (this.ghost?.cell !== pick) {
      const g = (this.ghost = set(next.turn, pick));
      g.alpha = 0.72;
      if (next.moving)
        this.act(0, 160, (u) => {
          g.y = THICK + 0.3 * (1 - out(u)) + 0.05;
        });
    }
    // The discs it would turn lift off the board to show it.
    if (before?.pick === pick) return;
    for (const d of this.discs) {
      const up = next.would.includes(d.cell) ? THICK + 0.17 : THICK,
        y = d.y;
      if (Math.abs(y - up) < 0.001 || (this.busy && !before?.would.includes(d.cell) && up === THICK)) continue; // prettier-ignore
      if (next.moving && before?.revision === next.revision)
        this.act(0, 150, (u) => (d.y = mix(y, up, out(u))));
    }
  }

  protected override mark(next: DiscInput, m: Uint8Array) {
    if (next.last) m[next.last.to * 4] = 1;
    for (const i of next.hints) if (i !== next.pick) m[i * 4 + 1] = 1;
  }
}
