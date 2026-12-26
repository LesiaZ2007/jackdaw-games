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
  outline: (narrow) => rounded(narrow ? 4.12 : 4.42, narrow ? 4.12 : 4.42, narrow ? 0.12 : 0.22),
  depth: 0.5,
  tall: 0.35,
  letters: 'abcdefgh12345678',
  marks: [8, 8],
  cloth: '/games/go/brocade.webp',
  skin: `
vec3 skin(vec3 own,vec3 n,vec4 g,vec3 body,vec3 vein,inout float gloss){
  if(gloss<.2) return body*(.85+g.g*.3);
  float up=smoothstep(-.004,.004,own.y),r=length(own.xz);
  // Shell above, with the lines it grew in; lacquer below.
  float grown=sin((own.x*.8+own.z*.6)*52.+g.g*7.)*.5+.5;
  vec3 c=mix(vein,body*(.93+.07*grown),up);
  c*=1.-.3*smoothstep(.018,.004,abs(r-.31))*step(.5,abs(n.y));
  gloss=mix(1.5,.7,up);
  return c;
}`,
  floor: `
uniform vec3 uFace,uFaceDeep,uLine,uGold,uLacquer,uHint,uTableA,uTableB;uniform float uFar;
vec3 top(vec2 p,float ww,inout float mirror){
  float m=max(abs(p.x),abs(p.y));
  if(m>4.){
    float wide=uNarrow>.5?.12:.42;
    vec3 c=uLacquer;
    c=mix(c,uGold,edge(abs(m-4.03)-.022,ww));
    if(uNarrow<.5){
      c=mix(c,uGold,edge(abs(m-4.36)-.012,ww)*.7);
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
vec3 table(vec2 p,float ww){
  float weave=dot(texture(uCloth,p*uTurn*.22).rgb,vec3(.3,.6,.1));
  float far=length(p);
  return mix(uTableA,uTableB,smoothstep(.05,.75,weave))*mix(1.,uFar,smoothstep(4.,13.,far));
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
        uTableA: '#8fa8a2',
        uTableB: '#bccbc0',
        uBody0: '#1b272e',
        uBody1: '#efe6d2',
        uVein1: '#15191f',
        uSunlit1: 0.72,
        uEdge1: 0.4,
        uFar: 0.92,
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
        uTableA: '#0c1a24',
        uTableB: '#2a4350',
        uBody0: '#0e161c',
        uBody1: '#e8dfca',
        uVein1: '#0f1217',
        uSunlit1: 0.72,
        uEdge1: 0.4,
        uFar: 0.62,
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

export class DiscStage extends Stage<DiscInput> {
  private discs: Disc[] = [];
  private ghost?: Disc;

  constructor(canvas: HTMLCanvasElement, onView: () => void) {
    super(canvas, world, onView);
  }

  protected things() {
    return this.ghost ? [...this.discs, this.ghost] : this.discs;
  }

  protected lay(next: DiscInput) {
    this.discs = next.cells.flatMap((v, cell) => (v ? [set(v, cell)] : []));
  }

  protected play(before: DiscInput, next: DiscInput) {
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
    this.act(wait + 231, 0, () => sound('set'));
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
