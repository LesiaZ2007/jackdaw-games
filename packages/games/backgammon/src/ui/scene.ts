import {
  Stage,
  ease,
  hall,
  knock,
  lathe,
  mix,
  mul,
  out,
  place,
  play,
  rounded,
  thing,
  type Shape,
  type StageInput,
  type Strike,
  type Thing,
  type World,
} from '@jackdaw/boards/solid';
import { pipOf, type Position, type Side } from '../board';
import { count, STEP_MS, TUMBLE_MS, type Flight, type LocKey } from './places';

export interface TablesInput extends StageInput {
  pos: Position;
  viewer: Side;
  game: number;
  /** The last throw, whose it was, and how many of it (from the left) are spent. */
  dice: readonly number[] | null;
  diceSide: Side | null;
  spent: number;
  /** Whether that throw is still being played. */
  rolled: boolean;
  /** What the cube shows and where it lies: with one side, between them, or offered to one. */
  cube: { value: number; owner: Side | null; to: Side | null } | null;
  flights: readonly Flight[];
  movable: readonly LocKey[];
  selected: LocKey | null;
  targets: readonly LocKey[];
  /** Where the last turn's checkers ended up. */
  trail: readonly LocKey[];
  /** Point the way round for the one playing, and tint their home. */
  guide: boolean;
}

/** One point's width, a checker's half width and thickness. */
const W = 0.66,
  R = 0.287,
  THICK = 0.17,
  REST = THICK / 2;
/** Left to right: six points, the bar, six points, and the tray for checkers borne off. */
const LEFT = -4.6,
  BAR = LEFT + 6 * W,
  RIGHT = BAR + 0.64,
  TRAY = RIGHT + 6 * W + 0.1,
  END = TRAY + 0.62,
  INNER = 3.2,
  RIM = 0.2;
export const HALF = END + 0.22,
  DEEP = INNER + 0.22;
const BAR_X = (BAR + RIGHT) / 2,
  TRAY_X = (TRAY + END) / 2;
/** The middle of the viewer's home, across. */
export const HOME_X = RIGHT + 3 * W;
const DIE = 0.27,
  CUBE = 0.255;

type Corner = readonly [number, number, number];
const quad = (o: number[], c: readonly Corner[], n: Corner) => {
  for (const i of [0, 1, 2, 0, 2, 3]) o.push(...c[i]!, ...n);
};
/** A bar of the case, its upper edges eased off. */
function beam(o: number[], x0: number, x1: number, z0: number, z1: number, high = RIM, b = 0.035) {
  const low = high - b;
  const ring = (x: number, z: number, y: number): Corner[] => [
    [x0 + x, y, z0 + z],
    [x1 - x, y, z0 + z],
    [x1 - x, y, z1 - z],
    [x0 + x, y, z1 - z],
  ];
  const rings = [ring(0, 0, 0), ring(0, 0, low), ring(b, b, high)];
  const out: Corner[] = [
    [0, 0, -1],
    [1, 0, 0],
    [0, 0, 1],
    [-1, 0, 0],
  ];
  out.forEach(([x, , z], i) => {
    const j = (i + 1) % 4;
    quad(o, [rings[0]![i]!, rings[0]![j]!, rings[1]![j]!, rings[1]![i]!], [x, 0, z]);
    quad(
      o,
      [rings[1]![i]!, rings[1]![j]!, rings[2]![j]!, rings[2]![i]!],
      [x * 0.7071, 0.7071, z * 0.7071],
    );
  });
  quad(o, rings[2]!, [0, 1, 0]);
}
function frame(): Shape {
  const o: number[] = [];
  beam(o, -HALF, HALF, -DEEP, -INNER);
  beam(o, -HALF, HALF, INNER, DEEP);
  beam(o, -HALF, LEFT, -INNER, INNER);
  beam(o, END, HALF, -INNER, INNER);
  beam(o, BAR, RIGHT, -INNER, INNER);
  beam(o, TRAY - 0.1, TRAY, -INNER, INNER);
  return new Float32Array(o);
}
/** A cube with its edges and corners rounded. */
function cubic(half: number, r: number): Shape {
  const o: number[] = [],
    flat = half - r,
    cuts = [-half, -half + r * 0.3, -half + r * 0.65, -flat, flat, half - r * 0.65, half - r * 0.3, half]; // prettier-ignore
  const at = (axis: number, sign: number, u: number, v: number) => {
    const p = [0, 0, 0];
    p[axis] = sign * half;
    p[(axis + 1) % 3] = u;
    p[(axis + 2) % 3] = v;
    const inner = p.map((c) => Math.max(-flat, Math.min(flat, c))),
      n = p.map((c, i) => c - inner[i]!),
      l = Math.hypot(...n);
    n.forEach((c, i) => (n[i] = c / l));
    return [...inner.map((c, i) => c + n[i]! * r), ...n];
  };
  for (const axis of [0, 1, 2])
    for (const sign of [-1, 1])
      for (let i = 0; i < 7; i++)
        for (let j = 0; j < 7; j++) {
          const c = [
            at(axis, sign, cuts[i]!, cuts[j]!),
            at(axis, sign, cuts[i + 1]!, cuts[j]!),
            at(axis, sign, cuts[i + 1]!, cuts[j + 1]!),
            at(axis, sign, cuts[i]!, cuts[j + 1]!),
          ];
          for (const k of [0, 1, 2, 0, 2, 3]) o.push(...c[k]!);
        }
  return new Float32Array(o);
}

const n = (v: number) => v.toFixed(4);
const measures = `
const float W=${n(W)},LEFT=${n(LEFT)},BAR=${n(BAR)},RIGHT=${n(RIGHT)},TRAY=${n(TRAY)},INNER=${n(INNER)};`;

const world: World = {
  shapes: {
    disc: lathe(
      [
        [0, -REST],
        [R * 0.9, -REST],
        [R, -REST * 0.55],
        [R, REST * 0.55],
        [R * 0.93, REST],
        [R * 0.8, REST],
        [R * 0.75, REST * 0.72],
        [0, REST * 0.72],
      ],
      40,
    ),
    halo: lathe(
      [
        [R * 1.28, 0],
        [R * 1.28, 0.02],
        [R * 1.03, 0.02],
        [R * 1.03, 0],
      ],
      40,
    ),
    die: cubic(DIE, 0.075),
    cube: cubic(CUBE, 0.05),
    frame: frame(),
  },
  outline: () => rounded(HALF, DEEP, 0.05),
  depth: 0.4,
  tilt: 0,
  tall: 0.1,
  dull: true,
  long: true,
  marks: [26, 1],
  letters: '0123456789',
  // Told apart by their gloss: checkers, checkers with a count on, dice, the cube, the case.
  skin: `
uniform sampler2D uNames;${measures}
float digit(float d,vec2 z){return z.x>.12&&z.y>0.&&z.x<.88&&z.y<1.?textureLod(uNames,vec2((d+z.x)/32.,z.y),0.).a:0.;}
float number(float v,vec2 z){
  if(v<9.5) return digit(v,z+.5);
  return max(digit(floor(v/10.),z+vec2(.75,.5)),digit(mod(v,10.),z+vec2(.25,.5)));
}
float pip(vec2 p,vec2 at){return smoothstep(.2,.155,length(p-at));}
vec3 skin(vec3 own,vec3 n,vec4 g,vec3 body,vec3 vein,inout float gloss){
  float kind=floor(gloss*100.+.5),count=floor(uSeed*100.+.5);
  vec3 c=body*(.95+.1*g.g);
  if(kind>80.&&kind<85.){
    gloss=.45;
    if(n.y<.6) return c;
    vec2 p=own.xz/${n(R)};
    float r=length(p);
    if(kind>82.5) return mix(c,vein,number(count,p/1.05));
    // A rosette of eight petals inside a fine ring.
    float a=atan(p.y,p.x),leaf=.6*pow(abs(cos(a*4.)),.7);
    float cut=smoothstep(.05,-.02,r-leaf)*smoothstep(.1,.16,r)+smoothstep(.03,.012,abs(r-.69));
    return mix(c,vein,.55*min(cut,1.));
  }
  if(kind>84.5&&kind<86.5){
    gloss=.8;
    vec3 m=abs(n);vec2 p;float v;
    if(m.y>m.x&&m.y>m.z){p=own.xz;v=n.y>0.?1.:6.;}
    else if(m.x>m.z){p=own.zy;v=n.x>0.?2.:5.;}
    else{p=own.xy;v=n.z>0.?3.:4.;}
    p/=${n(DIE)};
    float d=0.,q=.5;
    if(mod(v,2.)>.5) d=max(d,pip(p,vec2(0.)));
    if(v>1.5) d=max(d,max(pip(p,vec2(q)),pip(p,vec2(-q))));
    if(v>3.5) d=max(d,max(pip(p,vec2(q,-q)),pip(p,vec2(-q,q))));
    if(v>5.5) d=max(d,max(pip(p,vec2(0.,q)),pip(p,vec2(0.,-q))));
    return mix(c,vein,d);
  }
  if(kind>86.5){
    gloss=.6;
    if(n.y<.8) return c;
    vec2 p=own.xz/${n(CUBE)};
    vec2 b=abs(p);
    c=mix(c,vein,.5*smoothstep(.035,.015,abs(max(b.x,b.y)-.76)));
    return mix(c,vein,number(count,p/1.3));
  }
  if(kind>20.5&&kind<22.5){
    // The case: tooled leather, a thin line pressed in, and the count of each point along it.
    c=body*(.86+.28*texture(uGrain,own.xz*1.7).g);
    gloss=.25;
    if(n.y<.9) return c;
    vec2 q=abs(own.xz);
    if(own.x>BAR&&own.x<RIGHT&&q.y<INNER) c*=1.-.45*smoothstep(.02,.008,abs(own.x-(BAR+RIGHT)*.5));
    if(kind<21.5&&q.y>INNER){
      float x=own.x<BAR?(own.x-LEFT)/W:own.x>RIGHT&&own.x<TRAY-.1?6.+(own.x-RIGHT)/W:-1.;
      if(x>0.&&x<12.){
        float k=floor(x),v=own.z<0.?13.+k:12.-k;
        c=mix(c,vein,number(v,vec2((fract(x)-.5)*W,own.z-sign(own.z)*(INNER+.11))/.19));
      }
    }
    return c;
  }
  return body;
}`,
  floor: `
uniform vec3 uFelt,uFeltDeep,uRose,uRoseLine,uSlate,uSlateLine,uWell,uGold,uCloth1,uCloth2,uCloth3;uniform float uFar;${measures}
vec3 top(vec2 p,float ww,inout float mirror){
  float cloud=texture(uGrain,p*.09).g,fuzz=texture(uGrain,p*1.9).g;
  vec3 c=mix(uFelt,uFeltDeep,.45*cloud+.3*fuzz);
  mirror=0.;
  if(p.x>TRAY){
    c=uWell*(.9+.2*fuzz);
    if(texelFetch(uMarks,ivec2(25,0),0).r==1u&&p.y>0.) c=mix(c,uGold,.55);
    return c;
  }
  float x=p.x<BAR?(p.x-LEFT)/W:p.x>RIGHT?6.+(p.x-RIGHT)/W:-1.;
  if(x<0.||x>=12.) return c;
  if(texelFetch(uMarks,ivec2(25,0),0).g==1u){
    // Your home is the near right quarter.
    if(p.y>0.&&x>6.) c=mix(c,uGold,.2);
    // Which way you go: left along the far side, back along the near one.
    float w=max(ww,.004),lane=abs(p.y)-.16,on=fract((p.y<0.?-p.x:p.x)*1.55+abs(lane)*1.55)-.5;
    c=mix(c,uRoseLine,.62*edge(abs(on)/1.55-.034,w)*edge(abs(lane)-.1,w));
  }
  float k=floor(x),across=abs(fract(x)-.5)*W;
  bool far=p.y<0.;
  int pt=int(far?12.+k:11.-k);
  uint m=texelFetch(uMarks,ivec2(pt,0),0).r;
  float t=(INNER-abs(p.y))/2.86;
  // How far inside the point's long side this is.
  float in_=(W*.46*(1.-t)-across)*.99;
  bool rose=mod(k+(far?1.:0.),2.)<.5;
  vec3 body=(rose?uRose:uSlate)*(.92+.16*fuzz),line=rose?uRoseLine:uSlateLine;
  // Let into the felt: a dark seam round it and a fine line inside.
  c=mix(c,c*.62,smoothstep(.035,.0,abs(in_))*step(t,1.));
  if(t<1.){
    if(m==1u) body=mix(body,uGold,.62);
    float w=max(ww,.004);
    vec3 f=mix(body,line,.8*edge(abs(in_-.055)-.008,w)*step(t,.86));
    if(m==2u) f=mix(f,uGold,edge(abs(in_-.055)-.018,w)*step(t,.86));
    c=mix(c,f,edge(-in_,w));
  }
  return c;
}
// A cloth with broad soft stripes.
vec3 table(vec2 p,float ww){
  float thread=texture(uGrain,p*vec2(2.6,.5)).g*.5+texture(uGrain,p*vec2(.5,2.6)).g*.5;
  float fold=texture(uGrain,p*.035).g;
  float s=fract((p.x+p.y*.0)/2.4);
  float band=smoothstep(0.,.012+ww*.4,s-.3)*smoothstep(0.,.012+ww*.4,.8-s);
  vec3 c=mix(uCloth1,uCloth2,band);
  float fine=min(abs(s-.24),abs(s-.86));
  c=mix(c,uCloth3,.8*edge(fine-.012,ww*.45));
  c*=.84+.2*thread+.12*fold;
  return c*mix(1.,uFar,smoothstep(4.,13.,length(p)));
}`,
  looks: {
    light: hall(
      {
        uFelt: '#9f93ab',
        uFeltDeep: '#8a7d98',
        uRose: '#b87772',
        uRoseLine: '#f0d3c6',
        uSlate: '#4d5f88',
        uSlateLine: '#c3cfe3',
        uWell: '#66566f',
        uGold: '#f6dc98',
        uCloth1: '#cbc4c4',
        uCloth2: '#c0bcc6',
        uCloth3: '#aea6b5',
        uFar: 0.95,
        uBody0: '#4d3a55',
        uBody1: '#f6ecd6',
        uVein1: '#a98f66',
        uBody2: '#262430',
        uVein2: '#a58fb4',
        uBody3: '#5a4463',
        uVein3: '#e9d9e6',
        uBody4: '#f6ecd6',
        uVein4: '#5b2433',
        uBody5: '#262430',
        uVein5: '#f3e6cf',
        uBody6: '#f1e4c6',
        uVein6: '#4b2d50',
        uBody7: '#fbe08f',
        uEdge1: 0.35,
        uEdge2: 0.1,
      },
      { uSunColor: [1.8, 1.72, 1.58], uSky: [0.46, 0.48, 0.54], uFloorGlow: [0.26, 0.24, 0.27] },
    ),
    dark: hall(
      {
        uFelt: '#655a73',
        uFeltDeep: '#554b63',
        uRose: '#9a625f',
        uRoseLine: '#dcb3a6',
        uSlate: '#3d4d75',
        uSlateLine: '#96a6c8',
        uWell: '#3a3145',
        uGold: '#eccb7e',
        uCloth1: '#35303f',
        uCloth2: '#2a2b3b',
        uCloth3: '#403a4b',
        uFar: 0.75,
        uBody0: '#33273b',
        uBody1: '#f4ead4',
        uVein1: '#a98f66',
        uBody2: '#1b1a24',
        uVein2: '#a890ba',
        uBody3: '#3e2f48',
        uVein3: '#d9c6d8',
        uBody4: '#f4ead4',
        uVein4: '#5b2433',
        uBody5: '#1b1a24',
        uVein5: '#f3e6cf',
        uBody6: '#eee0c0',
        uVein6: '#4b2d50',
        uBody7: '#f6d67e',
        uEdge1: 0.3,
        uEdge2: 0,
        uRim2: '#4a3f5c',
      },
      { uSunColor: [1.65, 1.52, 1.32], uSky: [0.38, 0.42, 0.52], uFloorGlow: [0.2, 0.2, 0.26] },
    ),
  },
};
/** What each skin is, by number: see `skin` above. Checkers with a count on are 8 and 9. */
for (const look of Object.values(world.looks)) {
  for (const [to, from] of [
    [8, 1],
    [9, 2],
    [10, 3],
  ] as const)
    // prettier-ignore
    for (const k of ['uBody', 'uEdge', 'uRim', 'uVein'])
      if (look[k + from] !== undefined) look[k + to] = look[k + from]!;
  look.uVein8 = look.uVein4!;
  look.uVein9 = look.uVein5!;
  const codes = { 0: 0.1, 1: 0.81, 2: 0.82, 3: 0.21, 4: 0.85, 5: 0.86, 6: 0.87, 7: 0.1, 8: 0.83, 9: 0.84, 10: 0.22 }; // prettier-ignore
  for (const [k, v] of Object.entries(codes)) look['uGloss' + k] = v;
}

type Noise = 'set' | 'hit' | 'die' | 'cube';
const strike: Strike<Noise> = (ac, to, kind, at) => {
  const [hz, loud] = { set: [620, 0.3], hit: [430, 0.42], die: [1650, 0.2], cube: [880, 0.3] }[kind] as [number, number]; // prettier-ignore
  knock(ac, to, at, hz + ((at * 977) % 90), loud);
};
const sound = (kind: Noise) => play(strike, kind);

/** The middle of a point, as the viewer sees the board: their home is on the right, nearest them. */
export function column(viewer: Side, point: number) {
  const pip = pipOf(viewer, point),
    far = pip > 12,
    k = far ? pip - 13 : 12 - pip;
  return { x: (k < 6 ? LEFT : RIGHT - 6 * W) + (k + 0.5) * W, far };
}

interface Pose {
  x: number;
  y: number;
  z: number;
  tip: number;
}
/** Where the k-th checker of a stack goes: five along the point, then on top of those, between them. */
function slot(viewer: Side, key: LocKey, side: Side, k: number): Pose {
  const near = side === viewer ? 1 : -1;
  if (key === 'off')
    return { x: TRAY_X, y: 0.13, z: near * (INNER - 0.12 - k * 0.182), tip: Math.PI / 2 };
  let layer = 0,
    i = k;
  const most = key === 'bar' ? 4 : 5;
  while (layer < most - 1 && i >= most - layer) i -= most - layer++;
  const along = (i + layer / 2) * R * 2.03,
    y = REST + layer * THICK;
  if (key === 'bar') return { x: BAR_X, y: y + RIM, z: near * (0.62 + along), tip: 0 };
  const { x, far } = column(viewer, Number(key.slice(1)));
  return { x, y, z: (far ? -1 : 1) * (INNER - 0.02 - R - along), tip: 0 };
}

/** Each place that can be tapped. */
export const places: { key: LocKey; spot: (viewer: Side) => Spot }[] = [
  ...Array.from({ length: 24 }, (_, i) => ({
    key: `p${i + 1}` as LocKey,
    spot: (viewer: Side) => {
      const { x, far } = column(viewer, i + 1);
      return { x, z: (far ? -1 : 1) * (INNER / 2), r: W / 2, d: INNER / 2 };
    },
  })),
  { key: 'bar', spot: () => ({ x: BAR_X, z: INNER / 2, r: 0.32, d: INNER / 2 }) },
  { key: 'off', spot: () => ({ x: TRAY_X, z: INNER / 2, r: 0.33, d: INNER / 2 }) },
];
interface Spot {
  x: number;
  z: number;
  r: number;
  d: number;
}

/** Which way each number faces on a die that hasn't been turned. */
const FACES: Corner[] = [
  [0, 1, 0],
  [1, 0, 0],
  [0, 0, 1],
  [0, 0, -1],
  [-1, 0, 0],
  [0, -1, 0],
];
/** How to turn a die, last of all round `axis`, so that `value` is on top. */
function upright(value: number, axis: number) {
  const f = FACES[value - 1]!,
    round = [Math.cos(axis), 0, Math.sin(axis)] as const;
  for (const tip of [0, Math.PI / 2, Math.PI])
    for (let k = 0; k < 4; k++)
      for (const way of [-1, 1]) {
        const yaw = (k * Math.PI) / 2 + way * axis,
          m = mul(place(round, tip, [0, 0, 0]), place([0, 1, 0], yaw, [0, 0, 0]));
        if (m[1]! * f[0] + m[5]! * f[1] + m[9]! * f[2] > 0.999) return { tip, yaw };
      }
  return { tip: 0, yaw: 0 };
}

class TablesStage extends Stage<TablesInput> {
  private stacks = new Map<string, Thing[]>();
  private dice: Thing[] = [];
  private cube?: Thing;
  private signs: Thing[] = [];
  private frameOf = [thing('frame', 0, 0, { skin: 3, foot: 0 })];
  /** Until when checkers are on the move, and nothing is offered yet. */
  private until = 0;

  constructor(canvas: HTMLCanvasElement, onView: () => void) {
    super(canvas, world, onView);
  }

  protected things() {
    // Figures are kept the right way up for whoever's looking.
    const yaw = this.turned ? Math.PI / 2 : 0;
    this.frameOf[0]!.skin = this.turned || this.narrow ? 10 : 3;
    if (this.cube) this.cube.yaw = yaw;
    const all = [...this.stacks.values()].flat();
    for (const t of all) if (t.skin > 7) t.yaw = yaw;
    return [
      ...this.frameOf,
      ...all,
      ...this.dice,
      ...(this.cube ? [this.cube] : []),
      ...(performance.now() < this.until ? [] : this.signs),
    ];
  }

  private stack(side: Side, key: LocKey) {
    const id = `${side}:${key}`;
    let s = this.stacks.get(id);
    if (!s) this.stacks.set(id, (s = []));
    return s;
  }

  protected lay(next: TablesInput) {
    this.stacks.clear();
    this.until = 0;
    for (const side of [0, 1] as const)
      for (const { key } of places)
        for (let k = 0; k < count(next.pos, key, side); k++) {
          const p = slot(next.viewer, key, side, k);
          this.stack(side, key).push(
            thing('disc', p.x, p.z, {
              ...p,
              skin: side + 1,
              yaw: k * 0.9,
              seed: 0,
              foot: key === 'off' || key === 'bar' || k > 4 ? 0 : R * 1.12,
            }),
          );
        }
    this.dice = this.thrown(next);
    this.cube = this.cubed(next);
  }

  private thrown({ dice, diceSide, viewer }: TablesInput) {
    if (!dice || diceSide === null) return [];
    const mid = diceSide === viewer ? RIGHT + 3 * W : LEFT + 3 * W;
    return dice.map((v, i) => {
      const x = mid + (i - (dice.length - 1) / 2) * 0.78,
        // No two lie at quite the same angle.
        axis = [0.16, -0.12, 0.07, -0.2][i % 4]!;
      return thing('die', x, 0, {
        y: DIE,
        skin: diceSide + 4,
        axis,
        ...upright(v, axis),
        foot: DIE * 1.2,
      });
    });
  }

  private cubed({ cube, viewer }: TablesInput) {
    if (!cube) return;
    const { value, owner, to } = cube,
      z = owner === null ? 0 : owner === viewer ? 0.34 : -0.34;
    return thing('cube', to === null ? TRAY_X : (to === viewer ? RIGHT : LEFT) + 3 * W, z, {
      y: CUBE,
      skin: 6,
      seed: value / 100,
      foot: CUBE * 1.2,
    });
  }

  protected play(before: TablesInput, next: TablesInput) {
    if (before.game !== next.game || before.viewer !== next.viewer) {
      this.lay(next);
      this.deal();
      return;
    }
    const { viewer } = next;
    let end = 0;
    for (const f of next.flights) {
      const s = this.stack(f.side, f.from),
        one = s.pop();
      if (!one) break;
      const stops = [...(f.via ?? []), f.to].map((key) =>
        slot(viewer, key, f.side, this.stack(f.side, key).length),
      );
      this.stack(f.side, f.to).push(one);
      end = Math.max(end, f.hit ? this.tumble(one, stops[0]!, f.delay) : this.slide(one, stops, f.delay)); // prettier-ignore
    }
    // Whatever that doesn't account for goes straight where it belongs.
    for (const side of [0, 1] as const) {
      const spare = places.flatMap(({ key }) => {
        const s = this.stack(side, key);
        return s.splice(count(next.pos, key, side));
      });
      for (const { key } of places) {
        const s = this.stack(side, key);
        while (s.length < count(next.pos, key, side) && spare.length) {
          const one = spare.shift()!;
          end = Math.max(end, this.slide(one, [slot(viewer, key, side, s.length)], 0));
          s.push(one);
        }
      }
    }
    this.until = end ? performance.now() + end : 0;
    if (end) this.act(end, 0, () => {});

    const was = this.dice,
      now = next.dice;
    const same =
      before.diceSide === next.diceSide &&
      before.dice?.join() === now?.join() &&
      (before.rolled || !next.rolled);
    if (!same) {
      this.dice = this.thrown(next);
      if (now) this.throw(next.diceSide === viewer ? 1 : -1);
      else was.length = 0;
    }

    const cube = this.cubed(next),
      old = this.cube;
    this.cube = cube;
    if (cube && old && (cube.x !== old.x || cube.z !== old.z || cube.seed !== old.seed)) {
      const [x, z, seed] = [cube.x, cube.z, cube.seed];
      cube.seed = old.seed;
      this.act(0, 760, (u) => {
        const go = ease(u);
        cube.x = mix(old.x, x, go);
        cube.z = mix(old.z, z, go);
        cube.y = CUBE + Math.sin(u * Math.PI) * 1.3;
        cube.axis = 0;
        cube.tip = u < 1 ? go * Math.PI * 2 : 0;
        // The new number comes up as it turns over.
        if (u > 0.5) cube.seed = seed;
      });
      this.act(760, 0, () => sound('cube'));
    }
  }

  /** From point to point: drawn off, along the open middle and in again, as a hand would. */
  private slide(one: Thing, stops: Pose[], delay: number) {
    let from: Pose | undefined;
    stops.forEach((to, i) => {
      const last = i === stops.length - 1;
      let a: Pose | undefined;
      this.act(delay + i * STEP_MS, STEP_MS, (u) => {
        a ??= i ? stops[i - 1]! : (from ??= { x: one.x, y: one.y, z: one.z, tip: one.tip });
        const t = ease(u),
          v = 1 - t,
          lane = (z: number) => z * 0.45;
        one.x = mix(a.x, to.x, t * t * (3 - 2 * t));
        one.z = v ** 3 * a.z + 3 * v * v * t * lane(a.z) + 3 * v * t * t * lane(to.z) + t ** 3 * to.z; // prettier-ignore
        one.y = mix(a.y, to.y, t) + Math.sin(u * Math.PI) * 0.42;
        one.axis = 0;
        one.tip = mix(a.tip, to.tip, t);
        one.foot = u < 1 || to.tip || to.y > REST * 1.5 ? 0 : R * 1.12;
      });
      this.act(delay + (i + 1) * STEP_MS, 0, () => sound('set'));
      if (last) return;
    });
    return delay + stops.length * STEP_MS;
  }

  /** Knocked off its point: up toward you, over and over, and down on the bar. */
  private tumble(one: Thing, to: Pose, delay: number) {
    const a = { x: one.x, y: one.y, z: one.z };
    this.act(delay, 0, () => sound('hit'));
    this.act(delay, TUMBLE_MS, (u) => {
      const go = ease(u);
      one.x = mix(a.x, to.x, go);
      one.z = mix(a.z, to.z, go);
      one.y = mix(a.y, to.y, u) + Math.sin(u * Math.PI) * 2.1;
      one.axis = Math.atan2(a.x - to.x, to.z - a.z);
      one.tip = u < 1 ? go * Math.PI * 4 : 0;
      one.foot = 0;
    });
    this.act(delay + TUMBLE_MS, 200, (u) => {
      one.y = to.y + Math.sin(u * Math.PI) * 0.09;
    });
    this.act(delay + TUMBLE_MS, 0, () => sound('set'));
    return delay + TUMBLE_MS + 200;
  }

  /** The dice come in from the thrower's side, bounce and roll to a stop. */
  private throw(way: 1 | -1) {
    this.dice.forEach((d, i) => {
      const { x, z, axis, tip } = d,
        far = 2.6 * way,
        // Along its own axis's square, so it rolls the way it's going.
        off = -Math.tan(axis) * far;
      d.alpha = 0;
      this.act(i * 70, 660, (u) => {
        const go = out(u);
        d.alpha = Math.min(1, u * 12);
        d.x = x + off * (1 - go);
        d.z = z + far * (1 - go);
        d.y = DIE + 1.5 * (1 - u) ** 2 * Math.abs(Math.cos(u * Math.PI * 2.5));
        d.tip = tip + way * Math.PI * 4 * (1 - go);
      });
      for (const at of [0.2, 0.6]) this.act(i * 70 + 660 * at, 0, () => sound('die'));
    });
  }

  /** A new game: each side's checkers are set out, stack by stack. */
  private deal() {
    let k = 0;
    for (const s of this.stacks.values())
      for (const one of s) {
        const y = one.y;
        one.alpha = 0;
        const at = k++ * 26;
        this.act(at, 260, (u) => {
          one.alpha = Math.min(1, u * 5);
          one.y = y + (1 - u * u) * 1.2;
        });
        if (k % 3 === 0) this.act(at + 260, 0, () => sound('set'));
      }
    this.until = performance.now() + k * 26 + 260;
  }

  protected override settle(next: TablesInput, before?: TablesInput) {
    const { viewer, movable, targets, selected } = next;
    this.dice.forEach((d, i) => {
      if (i < next.spent) d.alpha = 0.4;
      else if (!this.busy) d.alpha = 1;
    });
    // A tall stack has its count on top.
    for (const [id, s] of this.stacks) {
      const side = Number(id[0]) as Side,
        off = id.endsWith('off');
      s.forEach((one, k) => {
        const told = !off && k === s.length - 1 && s.length > (id.endsWith('bar') ? 4 : 5);
        one.skin = told ? side + 8 : side + 1;
        one.seed = told ? s.length / 100 : 0;
        if (!told && one.yaw === Math.PI / 2) one.yaw = k * 0.9;
      });
    }
    this.signs = [];
    for (const key of movable) {
      const n = this.stack(viewer, key).length;
      if (!n) continue;
      const p = slot(viewer, key, viewer, n - 1);
      if (key !== selected)
        this.signs.push(thing('halo', p.x, p.z, { y: p.y + REST * 0.5, skin: 7, foot: 0 }));
    }
    for (const key of targets) {
      if (key === 'off') continue;
      const p = slot(viewer, key, viewer, this.stack(viewer, key).length),
        hit = count(next.pos, key, viewer ? 0 : 1);
      this.signs.push(
        thing('disc', p.x, p.z, { y: p.y + (hit ? 0.3 : 0), skin: viewer + 1, alpha: 0.62, foot: 0 }), // prettier-ignore
      );
    }
    // The picked one is lifted off its stack.
    const top = (key: LocKey | null | undefined) =>
      key ? this.stack(viewer, key).at(-1) : undefined;
    const up = top(selected),
      was = before && before.revision === next.revision ? top(before.selected) : undefined;
    if (up === was) return;
    const wait = Math.max(0, this.until - performance.now());
    const move = (one: Thing | undefined, key: LocKey | null | undefined, high: number) => {
      if (!one || !key || !next.moving) return;
      const rest = slot(viewer, key, viewer, this.stack(viewer, key).length - 1).y;
      let y: number | undefined;
      this.act(wait, 170, (u) => {
        y ??= one.y;
        one.y = mix(y, rest + high, out(u));
        one.size = mix(high ? 1 : 1.07, high ? 1.07 : 1, out(u));
      });
    };
    move(was, before?.selected, 0);
    move(up, selected, 0.45);
  }

  protected override mark(next: TablesInput, m: Uint8Array) {
    const at = (key: LocKey) =>
      (key === 'bar' ? 24 : key === 'off' ? 25 : pipOf(next.viewer, Number(key.slice(1))) - 1) * 4;
    next.trail.forEach((k) => (m[at(k)] = 2));
    next.targets.forEach((k) => (m[at(k)] = 1));
    if (next.guide) m[25 * 4 + 1] = 1;
  }
}
export const openTables = (canvas: HTMLCanvasElement, onView: () => void) =>
  new TablesStage(canvas, onView);
