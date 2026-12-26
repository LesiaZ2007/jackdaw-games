import {
  PointStage,
  hall,
  knock,
  lathe,
  play,
  rounded,
  type PointInput,
  type Strike,
  type World,
} from '@jackdaw/boards/solid';
import { handicap } from '../board';

export interface StoneInput extends PointInput {
  /** Whose each point is, while the score is counted. */
  owners: number[];
}

const strike: Strike<'set' | 'take'> = (ac, to, kind, at) =>
  kind === 'set'
    ? knock(ac, to, at, 760 + ((at * 977) % 60), 0.5)
    : knock(ac, to, at, 1250 + ((at * 977) % 260), 0.12);

/** Half as high as a stone is wide, less a little, as real ones are. */
const HIGH = 0.38;
/** A stone's outline: round over and under, its edge soft. */
const lens = (steps: number) =>
  lathe(
    Array.from({ length: steps + 1 }, (_, i) => {
      const a = (i / steps - 0.5) * Math.PI;
      return [i % steps ? 0.478 * Math.cos(a) ** 0.92 : 0, (HIGH / 2) * (1 + Math.sin(a))] as const;
    }),
    steps * 3,
  );

const world = (n: number): World => ({
  shapes: {
    stone: lens(n > 13 ? 10 : 14),
    dot: lathe(
      [
        [0.13, 0],
        [0.12, 0.02],
        [0, 0.022],
      ],
      20,
    ),
  },
  outline: (narrow) => rounded(narrow ? 4.03 : 4.36, narrow ? 4.03 : 4.36, narrow ? 0.02 : 0.07),
  depth: 0.7,
  tilt: 0,
  tall: 0.3,
  dull: true,
  letters: 'ABCDEFGHJKLMNOPQRST0123456789',
  marks: [n, n],
  skin: `
vec3 skin(vec3 own,vec3 n,vec4 g,vec3 body,vec3 vein,inout float gloss){
  if(gloss<.12) return body*(.8+g.g*.4);
  // Shell shows the fine straight lines it grew in; slate only a little grain.
  if(gloss>.5) return mix(vein,body,smoothstep(-1.6,.4,sin(own.x*70.+g.g*5.)));
  return body*(.85+.3*g.g);
}`,
  floor: `
uniform vec3 uFace,uFaceDeep,uLine,uBlack,uWhite,uRush,uRushDeep;uniform float uFar;
const float N=${n}.;
float digit(float d,vec2 z){return letter(19.+d,z);}
vec3 top(vec2 p,float ww,inout float mirror){
  // Kaya, cut so that its grain runs straight up the board.
  float bend=texture(uGrain,p*vec2(.05,.012)).r;
  vec4 g=texture(uGrain,p*vec2(.9,.022)+bend*.05),fine=texture(uGrain,p*vec2(2.6,.05)+.3);
  vec3 c=mix(uFace,uFaceDeep,smoothstep(.25,.8,g.g)*.6+fine.r*.3);
  float m=max(abs(p.x),abs(p.y));
  vec2 q=(p+4.)*N/8.,s=floor(q),f=fract(q)-.5;
  float wide=ww*N/8.,pen=max(.016,.5*wide);
  if(m<4.){
    // The grid stops at its outer lines.
    vec2 in_=step(vec2(.5),q)*step(q,vec2(N-.5));
    float ink=max(edge(abs(f.x)-pen,wide)*step(.5-pen,q.y)*step(q.y,N-.5+pen),edge(abs(f.y)-pen,wide)*step(.5-pen,q.x)*step(q.x,N-.5+pen));
    ${handicap(n, n === 19 ? 9 : 5)
      .map((i) => `ink=max(ink,edge(distance(q,vec2(${i % n}.5,${Math.floor(i / n)}.5))-.1,wide));`)
      .join('\n    ')}
    c=mix(c,uLine,ink*.88);
    uvec4 k=texelFetch(uMarks,ivec2(s),0);
    if(k.r>0u){
      // Counted points: a small tile in the owner's color.
      float d=max(abs(f.x),abs(f.y));
      c=mix(c,uLine,edge(d-.225,wide)*.8);
      c=mix(c,k.r==1u?uBlack:uWhite,edge(d-.19,wide));
    }
  }else if(uNarrow<.5){
    float cell=8./N;vec2 u=p+4.;float ink=0.,z=min(.3,cell*.62);
    if(u.y>8.&&u.x>0.&&u.x<8.)ink=letter(floor(q.x),vec2((u.x-(floor(q.x)+.5)*cell)/z+.5,(u.y-8.04)/z));
    if(u.x<0.&&u.y>0.&&u.y<8.){
      float row=N-floor(q.y),v=(u.y-(floor(q.y)+.5)*cell)/z+.5,x=(u.x+.19)/z;
      ink=row<10.?digit(row,vec2(x+.5,v)):max(digit(floor(row/10.),vec2(x+.76,v)),digit(mod(row,10.),vec2(x+.24,v)));
    }
    c=mix(c,uLine,ink);
  }
  mirror=0.;
  return c;
}
// Tatami without hems: square mats of ribbed rush, every other one laid the other way.
vec3 table(vec2 p,float ww){
  vec2 q=(p+vec2(2.2,3.1))/5.4,s=floor(q),f=min(fract(q),1.-fract(q));
  float odd=mod(s.x+s.y,2.);
  vec2 r=odd>.5?p.yx:p;
  vec4 g=texture(uGrain,r*vec2(.05,.9)),b=texture(uGrain,p*.06+.2);
  float rib=mix(.5+.5*sin(r.y*62.),.5,smoothstep(.03,.09,ww));
  vec3 c=mix(uRush,uRushDeep,.22*rib+.35*g.g+.2*b.r+.16*odd);
  c*=1.-.4*smoothstep(.007+ww*.2,.0,min(f.x,f.y));
  return c*mix(1.,uFar,smoothstep(4.,13.,length(p)));
}`,
  looks: {
    light: hall(
      {
        uFace: '#dcc293',
        uFaceDeep: '#c4a26c',
        uLine: '#4b3a2c',
        uBlack: '#23272d',
        uWhite: '#f3eee0',
        uRush: '#aeb592',
        uRushDeep: '#8f9a76',
        uBody0: '#b99a68',
        uBody1: '#262b32',
        uBody2: '#f2ecdd',
        uVein2: '#dfd6c2',
        uBody3: '#b5402f',
        uSunlit2: 0.72,
        uEdge2: 0.42,
        uGloss0: 0.1,
        uGloss1: 0.4,
        uGloss2: 0.62,
        uGloss3: 0.2,
        uFar: 0.94,
      },
      {
        uSunColor: [1.9, 1.8, 1.58],
        uSky: [0.44, 0.48, 0.52],
        uFloorGlow: [0.22, 0.22, 0.18],
        uRim1: [0.16, 0.18, 0.21],
      },
    ),
    dark: hall(
      {
        uFace: '#a78f6b',
        uFaceDeep: '#8b7350',
        uLine: '#251c16',
        uBlack: '#14181e',
        uWhite: '#e8e2d4',
        uRush: '#33423d',
        uRushDeep: '#24312f',
        uBody0: '#6f5b40',
        uBody1: '#15191f',
        uBody2: '#e9e2d2',
        uVein2: '#d3cab6',
        uBody3: '#c14c38',
        uSunlit2: 0.72,
        uEdge2: 0.42,
        uGloss0: 0.1,
        uGloss1: 0.4,
        uGloss2: 0.62,
        uGloss3: 0.2,
        uFar: 0.72,
      },
      {
        uSunColor: [1.8, 1.58, 1.26],
        uSky: [0.34, 0.4, 0.5],
        uFloorGlow: [0.16, 0.18, 0.18],
        uRim1: [0.22, 0.26, 0.31],
      },
    ),
  },
});

class StoneStage extends PointStage<StoneInput> {
  protected override mark(next: StoneInput, m: Uint8Array) {
    next.owners.forEach((v, i) => (m[i * 4] = v === 1 ? 1 : v ? 2 : 0));
  }
}

const made = new Map<number, (canvas: HTMLCanvasElement, onView: () => void) => StoneStage>();
/** Builds the scene for a board of this size. The same function each time, as the board needs. */
export function stoneStage(n: number) {
  if (!made.has(n))
    made.set(
      n,
      (canvas, onView) =>
        new StoneStage(canvas, world(n), onView, n, HIGH, (kind) => play(strike, kind)),
    );
  return made.get(n)!;
}
