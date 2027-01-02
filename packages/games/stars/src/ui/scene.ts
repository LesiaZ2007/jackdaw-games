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
  type StageInput,
  type Strike,
  type Thing,
  type World,
} from '@jackdaw/boards/solid';
import { HOLES, POINTS } from '../board';
import { legs } from '../flight';

export interface StarInput extends StageInput {
  board: readonly number[];
  /** The way the last move went, from its first hole to its last. */
  path: readonly number[];
  /** Whose color each point is painted, or -1. */
  owners: readonly number[];
  pick?: number;
  /** Where the picked stone can go, where it's been told to, and the way there. */
  reach: readonly number[];
  to?: number;
  way: readonly number[];
  /** Who has got home. */
  won: readonly number[];
}

/** From one hole to the next. */
export const GAP = 0.53;
/** Half the board's width and depth, in holes: six sides, a corner at each point of the star. */
export const LONG = 7.76,
  WIDE = LONG * Math.cos(Math.PI / 6);
const ROUND = 0.405 * GAP,
  /** How far up a stone's middle is when it sits in its hole. */
  REST = 0.26 * GAP;
export const spot = (i: number) => ({ x: HOLES[i]!.x * GAP, z: HOLES[i]!.y * GAP });

const hexagon = Array.from({ length: 6 }, (_, i) => {
  const a = ((i * 60 - 90) * Math.PI) / 180;
  // Each corner is taken off a little.
  return [-0.045, 0.045].map(
    (d) => [LONG * GAP * Math.cos(a + d), LONG * GAP * Math.sin(a + d)] as const,
  );
}).flat();

const world: World = {
  shapes: {
    stone: lathe(
      Array.from({ length: 17 }, (_, i) => {
        const a = (i / 16 - 0.5) * Math.PI;
        return [i % 16 ? Math.cos(a) * ROUND : 0, Math.sin(a) * ROUND] as const;
      }),
      32,
    ),
    pearl: lathe(
      [
        [0.2 * GAP, 0],
        [0.19 * GAP, 0.03],
        [0.12 * GAP, 0.062],
        [0, 0.075],
      ],
      24,
    ),
  },
  outline: () => hexagon,
  depth: 0.42,
  tilt: 0,
  tall: 0.05,
  dull: true,
  marks: [17, 18],
  skin: `
vec3 skin(vec3 own,vec3 n,vec4 g,vec3 body,vec3 vein,inout float gloss){
  if(gloss<.5) return body;
  // Each polished stone has markings of its own.
  vec3 p=own/${ROUND.toFixed(4)};
  float kind=floor((gloss-.8)*100.+.5);
  gloss=.9;
  float w=0.;
  if(kind<1.5) w=.8*smoothstep(.25,.9,sin(p.y*9.+p.x*3.+g.g*7.));
  else if(kind<2.5) w=smoothstep(.8,.88,texture(uGrain,p.xz*.9+p.y*.4).g);
  else if(kind<3.5) w=.75*smoothstep(.2,1.,sin(p.x*4.+p.z*3.+g.g*9.));
  else if(kind<4.5) w=smoothstep(.07,.02,abs(texture(uGrain,p.xz*.35+p.y*.3).r-.5));
  else if(kind<5.5) w=.85*smoothstep(.1,.8,sin(abs(p.x+p.y*.4)*8.+p.z*7.));
  else w=.7*smoothstep(.3,.9,sin(length(p-vec3(.5,.8,.2))*15.+g.g*2.));
  return mix(body*(.92+.16*g.g),vein,w);
}`,
  floor: `
uniform vec3 uStar,uStarVein,uRule,uPit,uTileA,uTileB,uTileC,uJoint,uMark,uFacetA,uFacetB,uGold;
uniform vec3 uBody1,uBody2,uBody3,uBody4,uBody5,uBody6;uniform float uFar,uTint;
const float GAP=${GAP};
vec3 three(vec2 q){return vec3(q.y,dot(q,vec2(.8660254,-.5)),dot(q,vec2(-.8660254,-.5)));}
float most(vec3 a){return max(a.x,max(a.y,a.z));}
vec3 paint(uint s){return s==1u?uBody1:s==2u?uBody2:s==3u?uBody3:s==4u?uBody4:s==5u?uBody5:uBody6;}
vec3 top(vec2 p,float ww,inout float mirror){
  vec2 q=p/GAP;float w=ww/GAP;
  vec3 a=three(q);
  // Marble: soft clouds, and a few fine veins.
  float cloud=texture(uGrain,p*.07).g,fine=texture(uGrain,p*.21+cloud*.12).r;
  vec3 c=mix(uStar,uStarVein,.3*cloud+.5*smoothstep(.035,.0,abs(fine-.5)));
  // The six points, inlaid in the color of whoever is on the way there.
  float far=max(most(a),most(-a));
  int point=far==a.x?0:far==-a.x?3:far==a.y?2:far==-a.y?5:far==a.z?4:1;
  uint own=texelFetch(uMarks,ivec2(point,17),0).r;
  float out_=min(most(a),most(-a))-3.964;
  if(out_>-.12||far>7.36){
    // The board round the star: folded in the middle of each side, so one half takes the light.
    float turn=atan(q.y,q.x),side=floor(turn/1.0471976+.5),back=-side*1.0471976;
    vec2 v=vec2(q.x*cos(back)-q.y*sin(back),q.x*sin(back)+q.y*cos(back));
    float half_=side*1.0471976+sign(v.y)*.5,lit=dot(vec2(cos(half_),sin(half_)),vec2(-.82,.57));
    c=mix(uFacetA,uFacetB,.5+.42*lit)*(.95+.1*cloud);
    // A star or a moon let into each side, with small stars by it.
    vec2 e=vec2(v.x-5.72,v.y);
    float odd=mod(side+6.,2.),shape;
    if(odd<.5) shape=min(dot(sqrt(abs(e)),vec2(1.))-.66,dot(sqrt(abs(vec2(e.x+e.y,e.x-e.y)*.7071)),vec2(1.))-.5)*.5;
    else shape=max(length(e)-.34,.3-length(e-vec2(.1,.15)));
    vec2 f=vec2(e.x-.4,abs(e.y)-1.25);
    shape=min(shape,(dot(sqrt(abs(f)),vec2(1.))-.42)*.4);
    f=vec2(e.x-.62,abs(e.y)-2.15);
    shape=min(shape,length(f)-.06);
    f=vec2(e.x-.05,abs(e.y)-.72);
    shape=min(shape,length(f)-.045);
    c=mix(c,uGold,edge(shape,w));
    // The star stands a little proud of it.
    c*=1.-.34*smoothstep(.34,0.,max(out_,far-7.36))*smoothstep(-.5,.6,dot(normalize(q),vec2(.82,-.57))+.35);
    float rim=6.72-max(abs(q.x),max(abs(dot(q,vec2(.5,.8660254))),abs(dot(q,vec2(.5,-.8660254)))));
    c=mix(c,uGold,.75*edge(abs(rim-.12)-.02,w));
    c=mix(c,uGold,edge(abs(max(out_,far-7.36))-.045,w));
    mirror=0.;
    if(max(out_,far-7.36)>0.) return c;
  }
  if(own>0u) c=mix(c,paint(own)*(.86+.28*fine),uTint*edge(3.95-far,w)*edge(out_+.17,w));
  c=mix(c,uRule,.85*edge(abs(far-3.95)-.022,w)*step(out_,-.17));
  c=mix(c,uRule,.85*edge(abs(max(out_,far-7.47)+.17)-.022,w));
  // Which hole this is.
  float r=q.y/.8660254,x=q.x-r*.5;
  vec3 h=vec3(x,r,-x-r),n=floor(h+.5),d=abs(n-h);
  if(d.x>d.y&&d.x>d.z) n.x=-n.y-n.z; else if(d.y>d.z) n.y=-n.x-n.z;
  vec3 m=abs(n);
  if(max(m.x,max(m.y,m.z))<8.5&&step(m.x,4.5)+step(m.y,4.5)+step(m.z,4.5)>1.5){
    vec2 e=q-vec2(n.x+n.y*.5,n.y*.8660254);
    float l=length(e);
    uvec4 k=texelFetch(uMarks,ivec2(int(n.x)+8,int(n.y)+8),0);
    // A round hollow: its far wall takes the light and its near one is in the dark.
    vec2 way=e/.31;
    float wall=clamp(dot(way,vec2(.62,-.45)),-1.,1.);
    vec3 hole=uPit*(.8-.72*wall*smoothstep(.1,1.,length(way)));
    c=mix(c,c*1.12+.03,edge(abs(l-.335)-.02,w)*.7);
    c=mix(c,hole,edge(l-.31,w));
    // Thin round where it could go, heavier along the way, and solid under the one that's picked.
    if(k.r==4u) c=mix(c,uMark,edge(l-.49,w));
    else if(k.r>0u){
      float pen=k.r==1u?.024:k.r==2u?.04:.055;
      c=mix(c,uMark,edge(abs(l-(k.r==1u?.38:.44))-pen,w));
    }
  }
  mirror=0.;
  return c;
}
// A floor of three-sided tiles, laid to the same angles as the star.
vec3 table(vec2 p,float ww){
  vec3 a=three(p/1.62),f=fract(a),k=floor(a);
  float odd=mod(k.x+k.y+k.z,2.);
  float seam=min(min(min(f.x,1.-f.x),min(f.y,1.-f.y)),min(f.z,1.-f.z));
  vec4 g=texture(uGrain,p*.12+k.xy*.17);
  float pick=fract(sin(dot(k,vec3(12.9,78.2,37.7)))*4375.5);
  vec3 c=odd>.5?uTileA:mix(uTileB,uTileC,step(.6,pick));
  c*=.93+.14*g.g;
  c=mix(c,uJoint,.7*smoothstep(.012+ww*.5,.004,seam));
  return c*mix(1.,uFar,smoothstep(4.,13.,length(p)));
}`,
  looks: {
    light: hall(
      {
        uStar: '#cfccca',
        uStarVein: '#aaa8ac',
        uRule: '#6d7276',
        uPit: '#77757c',
        uTint: 0.6,
        uMark: '#1f2c33',
        uTileA: '#d2ab93',
        uTileB: '#dcbda2',
        uTileC: '#d9b08f',
        uFacetA: '#5f8c98',
        uFacetB: '#a3c6c9',
        uGold: '#f0d48a',
        uJoint: '#bd937b',
        uFar: 0.94,
        uBody0: '#c4c0be',
        uBody1: '#b93a28',
        uVein1: '#e2866a',
        uBody2: '#2247a8',
        uVein2: '#d9b75c',
        uBody3: '#dd9a1f',
        uVein3: '#f6d172',
        uBody4: '#1f9a94',
        uVein4: '#164e52',
        uBody5: '#71379a',
        uVein5: '#b78ad2',
        uBody6: '#f4efe6',
        uVein6: '#a9a29a',
        uBody7: '#1f2c33',
        uEdge6: 0.45,
        uSunlit6: 0.75,
        uGloss0: 0.2,
        uGloss7: 0.2,
      },
      {
        uSunColor: [1.8, 1.72, 1.55],
        uSky: [0.46, 0.5, 0.54],
        uFloorGlow: [0.24, 0.27, 0.25],
      },
    ),
    dark: hall(
      {
        uStar: '#5d6470',
        uStarVein: '#7d8590',
        uRule: '#aab2ba',
        uPit: '#2c313b',
        uTint: 0.6,
        uMark: '#f4efdc',
        uTileA: '#35283a',
        uTileB: '#3f2f42',
        uTileC: '#4a3542',
        uFacetA: '#1b3350',
        uFacetB: '#3a5c7e',
        uGold: '#d8b768',
        uJoint: '#251b29',
        uFar: 0.75,
        uBody0: '#454b56',
        uBody1: '#cc4530',
        uVein1: '#ee9477',
        uBody2: '#3563d6',
        uVein2: '#e6c66e',
        uBody3: '#e6a52b',
        uVein3: '#fadb86',
        uBody4: '#2fb3aa',
        uVein4: '#175054',
        uBody5: '#8c4cba',
        uVein5: '#cba3e2',
        uBody6: '#f4efe6',
        uVein6: '#aaa39b',
        uBody7: '#f4efdc',
        uEdge6: 0.4,
        uSunlit6: 0.75,
        uGloss0: 0.2,
        uGloss7: 0.2,
      },
      {
        uSunColor: [1.7, 1.55, 1.3],
        uSky: [0.36, 0.42, 0.5],
        uFloorGlow: [0.18, 0.22, 0.22],
      },
    ),
  },
};
for (const look of Object.values(world.looks))
  for (let i = 1; i <= 6; i++) look['uGloss' + i] = 0.8 + i / 100;

type Noise = 'set' | 'tap';
const strike: Strike<Noise> = (ac, to, kind, at) =>
  knock(ac, to, at, 1480 + ((at * 977) % 160), kind === 'set' ? 0.34 : 0.14);
const sound = (kind: Noise) => play(strike, kind);

class StarStage extends Stage<StarInput> {
  private stones = new Map<number, Thing>();
  private beads: Thing[] = [];

  constructor(canvas: HTMLCanvasElement, onView: () => void) {
    super(canvas, world, onView);
  }
  protected things() {
    return [...this.beads, ...this.stones.values()];
  }

  protected lay(next: StarInput) {
    this.stones.clear();
    next.board.forEach((seat, i) => {
      if (seat < 0) return;
      const { x, z } = spot(i);
      this.stones.set(
        i,
        thing('stone', x, z, {
          y: REST,
          skin: (seat % 6) + 1,
          yaw: i * 2.4,
          seed: (i * 0.37) % 1,
          foot: ROUND * 1.15,
        }),
      );
    });
  }

  protected play(before: StarInput, next: StarInput) {
    const from = next.path[0],
      to = next.path.at(-1),
      s = from === undefined ? undefined : this.stones.get(from);
    const same =
      s &&
      to !== undefined &&
      next.board.every((v, i) =>
        i === to ? v === before.board[from!] : i === from ? v < 0 : v === before.board[i],
      );
    if (!same) {
      this.lay(next);
      this.deal();
      return;
    }
    this.stones.delete(from!);
    this.stones.set(to, s);
    const plan = legs(next.path),
      held = s.y;
    plan.forEach((leg, k) => {
      const [dx, dz] = [leg.to.x - leg.from.x, leg.to.y - leg.from.y];
      this.act(leg.start, leg.ms, (u) => {
        const go = leg.hop ? u : ease(u);
        s.x = mix(leg.from.x, leg.to.x, go) * GAP;
        s.z = mix(leg.from.y, leg.to.y, go) * GAP;
        s.y = mix(k ? REST : held, REST, u) + 4 * u * (1 - u) * (leg.hop ? 0.95 : 0.16);
        // It turns over once as it goes, so it lands looking just as it did.
        s.axis = Math.atan2(-dx, dz);
        s.tip = u < 1 ? go * Math.PI * 2 : 0;
        s.size = mix(k ? 1 : s.size, 1, u);
      });
      this.act(leg.start + leg.ms, 0, () => sound(k === plan.length - 1 ? 'set' : 'tap'));
      // The one it goes over rocks in its hole.
      const under = leg.over === null ? undefined : this.stones.get(leg.over);
      if (under)
        this.act(leg.start + leg.ms * 0.3, leg.ms, (u) => {
          under.axis = Math.atan2(-dx, dz);
          under.tip = Math.sin(u * Math.PI * 2) * (1 - u) * 0.5;
        });
    });
    const last = plan.at(-1)!,
      end = last.start + last.ms;
    this.act(end, 260, (u) => (s.y = REST + Math.sin(u * Math.PI) * 0.07 * (1 - u)));
    // Home: the ten hop up one after another.
    for (const seat of next.won)
      if (!before.won.includes(seat)) {
        const point = next.owners.findIndex(
          (o, p) => o === seat && POINTS[p]!.every((i) => next.board[i]! >= 0),
        );
        POINTS[point]?.forEach((i, k) => {
          const one = this.stones.get(i)!;
          this.act(end + 320 + k * 70, 460, (u) => {
            one.y = REST + Math.sin(u * Math.PI) * 0.6;
          });
          this.act(end + 780 + k * 70, 0, () => sound('tap'));
        });
      }
  }

  /** A new board: each point fills from its tip. */
  private deal() {
    POINTS.forEach((ids, p) =>
      [...ids]
        .sort((a, b) => Math.hypot(HOLES[b]!.x, HOLES[b]!.y) - Math.hypot(HOLES[a]!.x, HOLES[a]!.y))
        .forEach((i, k) => {
          const s = this.stones.get(i);
          if (!s) return;
          s.alpha = 0;
          this.act(p * 60 + k * 70, 300, (u) => {
            s.alpha = Math.min(1, u * 5);
            s.y = REST + (1 - u * u) * 1.3;
          });
          this.act(p * 60 + k * 70 + 300, 0, () => sound('tap'));
        }),
    );
  }

  protected override settle(next: StarInput, before?: StarInput) {
    const { pick, reach, to, board } = next,
      mine = pick === undefined ? 0 : (board[pick]! % 6) + 1;
    // Where it can go, in its own color, and a faint stone where it's been told to.
    this.beads = reach
      .filter((i) => i !== to)
      .map((i) => thing('pearl', spot(i).x, spot(i).z, { skin: mine, foot: 0, y: 0.01 }));
    // They spring up one after another, the nearest first, then once more.
    if (next.moving && pick !== undefined && before?.pick !== pick)
      for (const bead of this.beads) {
        const far = Math.hypot(bead.x - spot(pick).x, bead.z - spot(pick).z) / GAP;
        bead.size = 0;
        this.act(far * 35, 620, (u) => {
          const hop = (v: number) => Math.sin(Math.PI * Math.min(1, Math.max(0, v)));
          bead.size = out(Math.min(1, u * 4)) + 0.45 * hop(u * 2.4) + 0.2 * hop(u * 2.4 - 1.3);
        });
      }
    if (to !== undefined)
      this.beads.push(
        thing('stone', spot(to).x, spot(to).z, { skin: mine, alpha: 0.6, y: REST, foot: 0 }),
      );
    if (before && before.revision !== next.revision) return;
    if (before?.pick === pick) return;
    for (const i of [before?.pick, pick]) {
      const s = i === undefined ? undefined : this.stones.get(i);
      if (!s) continue;
      const y = s.y,
        size = s.size,
        up = i === pick;
      const go = (u: number) => {
        s.y = mix(y, up ? REST + 0.5 : REST, out(u));
        s.size = mix(size, up ? 1.08 : 1, out(u));
      };
      if (next.moving) this.act(0, 170, go);
      else go(1);
    }
  }

  protected override mark(next: StarInput, m: Uint8Array) {
    const at = (i: number) => ((HOLES[i]!.r + 8) * 17 + HOLES[i]!.q + 8) * 4;
    next.owners.forEach((o, p) => (m[(17 * 17 + p) * 4] = o < 0 ? 0 : (o % 6) + 1));
    // The way the last stone went, or the way the picked one would go.
    const { pick, path, way } = next,
      line = pick === undefined ? path : way;
    next.reach.forEach((i) => (m[at(i)] = 1));
    line.forEach((i) => (m[at(i)] = 2));
    if (line.length) m[at(line.at(-1)!)] = 3;
    if (pick !== undefined) m[at(pick)] = 4;
  }
}
export const openStar = (canvas: HTMLCanvasElement, onView: () => void) =>
  new StarStage(canvas, onView);
