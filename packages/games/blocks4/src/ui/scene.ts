import {
  Stage,
  bounce,
  ease,
  hall,
  knock,
  mix,
  out,
  play,
  rounded,
  thing,
  type Shape,
  type StageInput,
  type Strike,
  type Thing,
  type World,
} from '@jackdaw/boards/solid';
import {
  normalizeCells,
  pieceBounds,
  PIECES,
  PIECE_BY_ID,
  STONES,
  uniqueOrientations,
  type Coord,
  type StoneId,
} from '../pieces';

/** A piece held over the floor: which way it's turned, and the corner its squares count from. */
export interface Pose {
  id: string;
  rotation: number;
  flipped: boolean;
  x: number;
  y: number;
}
export interface FloorInput extends StageInput {
  size: number;
  board: readonly number[];
  stones: readonly StoneId[];
  starts: readonly Coord[];
  /** Whose corners these are, and where they are. */
  seat: number;
  anchors: readonly Coord[];
  held: (Pose & { cells: readonly Coord[]; legal: boolean }) | null;
  last: readonly Coord[];
  /** The winners' seats once it's over. */
  won: readonly number[];
}

/** How much of a square is left bare round a piece, how wide its edge is cut, and how thick it is. */
const GAP = 0.035,
  CUT = 0.09,
  THICK = 0.34;
/** How high a held piece hangs. */
const HANG = 0.34;

/** One slab of stone cut to `cells`, its edges cut at a slant. Its middle is at a square's corner. */
function cut(cells: readonly Coord[], px: number, py: number): Shape {
  const o: number[] = [],
    has = new Set(cells.map(([x, y]) => x + ',' + y));
  const lines = [0, GAP, GAP + CUT, 1 - GAP - CUT, 1 - GAP, 1];
  const face = (a: number[], b: number[], c: number[]) => {
    const u = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!],
      v = [c[0]! - a[0]!, c[1]! - a[1]!, c[2]! - a[2]!];
    const n = [
        u[1]! * v[2]! - u[2]! * v[1]!,
        u[2]! * v[0]! - u[0]! * v[2]!,
        u[0]! * v[1]! - u[1]! * v[0]!,
      ],
      l = Math.hypot(...n);
    if (l < 1e-9) return;
    for (const p of [a, b, c]) o.push(...p, n[0]! / l, n[1]! / l, n[2]! / l);
  };
  // How far a spot in this square is from the nearest square that isn't stone.
  const from = (x: number, y: number, u: number, v: number) => {
    let least = 1;
    for (const dx of [-1, 0, 1])
      for (const dy of [-1, 0, 1])
        if (!has.has(x + dx + ',' + (y + dy)))
          least = Math.min(
            least,
            Math.max(dx < 0 ? u : dx ? 1 - u : 0, dy < 0 ? v : dy ? 1 - v : 0),
          );
    return least;
  };
  for (const [x, y] of cells) {
    const at = (i: number, j: number) => {
      const u = lines[i]!,
        v = lines[j]!;
      return [x - px + u, from(x, y, u, v) < GAP + CUT - 1e-6 ? THICK - CUT * 0.8 : THICK, y - py + v]; // prettier-ignore
    };
    const solid = (i: number, j: number) =>
      from(x, y, (lines[i]! + lines[i + 1]!) / 2, (lines[j]! + lines[j + 1]!) / 2) > GAP;
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 5; j++) {
        if (!solid(i, j)) continue;
        const a = at(i, j),
          b = at(i + 1, j),
          c = at(i + 1, j + 1),
          d = at(i, j + 1);
        // Split along the way that keeps an outer corner's slant even.
        if (Math.abs(a[1]! - c[1]!) < Math.abs(b[1]! - d[1]!)) {
          face(a, c, b);
          face(a, d, c);
        } else {
          face(b, a, d);
          face(b, d, c);
        }
        const wall = (p: number[], q: number[]) => {
          const pl = [p[0]!, 0, p[2]!],
            ql = [q[0]!, 0, q[2]!];
          face(p, q, ql);
          face(p, ql, pl);
        };
        const open = (di: number, dj: number) => {
          const u = (lines[i]! + lines[i + 1]!) / 2 + di * 0.0701,
            v = (lines[j]! + lines[j + 1]!) / 2 + dj * 0.0701;
          return i + di < 0 || i + di > 4 || j + dj < 0 || j + dj > 4
            ? !has.has(x + di + ',' + (y + dj))
            : from(x, y, di ? (lines[i + di]! + lines[i + di + 1]!) / 2 : u, dj ? (lines[j + dj]! + lines[j + dj + 1]!) / 2 : v) <= GAP; // prettier-ignore
        };
        if (open(0, -1)) wall(a, b);
        if (open(1, 0)) wall(b, c);
        if (open(0, 1)) wall(c, d);
        if (open(-1, 0)) wall(d, a);
      }
  }
  return new Float32Array(o);
}

const pivot = (id: string) => {
  const { width, height } = pieceBounds(PIECE_BY_ID[id]!.cells);
  return [Math.floor(width / 2), Math.floor(height / 2)] as const;
};
const shapes: Record<string, Shape> = {};
function slabs() {
  if (!shapes.I1)
    for (const { id, cells } of PIECES) {
      const [px, py] = pivot(id);
      shapes[id] = cut(cells, px, py);
      shapes[id + '-'] = cut(
        cells.map(([x, y]) => [-1 - x, y]),
        -px,
        py,
      );
    }
  return shapes;
}

/** Where a piece's middle lies on a floor of `n` squares, 8 across. */
function spot({ id, rotation, flipped, x, y }: Pose, n: number) {
  const { width, height } = pieceBounds(PIECE_BY_ID[id]!.cells),
    [px, py] = pivot(id);
  const turn = (a: number, b: number) => {
    let p = [flipped ? -a : a, b];
    for (let i = 0; i < rotation; i++) p = [-p[1]!, p[0]!];
    return p as [number, number];
  };
  const a = turn(0, 0),
    b = turn(width, height),
    p = turn(px, py);
  return {
    x: ((p[0] - Math.min(a[0], b[0]) + x - n / 2) * 8) / n,
    z: ((p[1] - Math.min(a[1], b[1]) + y - n / 2) * 8) / n,
  };
}

const known = new Map<string, Pick<Pose, 'id' | 'rotation' | 'flipped'>>();
const keyOf = (cells: readonly Coord[]) => cells.map(([x, y]) => `${x},${y}`).join(';');
/** The pieces on the floor. One player's never touch along a side, so each patch is one piece. */
export function pieces(board: readonly number[], n: number) {
  if (!known.size)
    for (const { id } of PIECES)
      for (const { cells, rotation, flipped } of uniqueOrientations(id))
        known.set(keyOf(cells), { id, rotation, flipped });
  const seen = new Set<number>(),
    all: (Pose & { seat: number; key: string })[] = [];
  board.forEach((seat, first) => {
    if (seat < 0 || seen.has(first)) return;
    const cells: Coord[] = [],
      todo = [first];
    seen.add(first);
    while (todo.length) {
      const i = todo.pop()!,
        x = i % n,
        y = Math.floor(i / n);
      cells.push([x, y]);
      for (const [j, ok] of [
        [i - 1, x > 0],
        [i + 1, x < n - 1],
        [i - n, y > 0],
        [i + n, y < n - 1],
      ] as const)
        if (ok && board[j] === seat && !seen.has(j)) {
          seen.add(j);
          todo.push(j);
        }
    }
    const it = known.get(keyOf(normalizeCells(cells)));
    if (it)
      all.push({
        ...it,
        seat,
        key: seat + ':' + first,
        x: Math.min(...cells.map((c) => c[0])),
        y: Math.min(...cells.map((c) => c[1])),
      });
  });
  return all;
}

const strike: Strike<'set' | 'hop'> = (ac, to, kind, at) =>
  kind === 'set' ? knock(ac, to, at, 430, 0.55) : knock(ac, to, at, 700 + ((at * 977) % 160), 0.16);

const floor = (n: number) => `
const float N=${n}.;
uniform vec3 uMarble,uMarbleDeep,uGrout,uBand,uChipA,uChipB,uEdging,uGold,uHalo,uBad,uTableA,uTableB,uJoint,uBody1,uBody2,uBody3,uBody4;uniform float uFar;
vec3 stone(uint k){return k==1u?uBody1:k==2u?uBody2:k==3u?uBody3:uBody4;}
// A band set with small triangles, across it v and along it u.
vec3 band(vec3 c,float v,float u,float wide,float ww){
  float in_=edge(abs(v)-wide,ww);
  c=mix(c,uBand,in_*.75);
  float s=wide*1.55,k=fract(u/s),tri=(1.-abs(k*2.-1.))*s-(v+wide*.7)/1.4*s/wide*.9;
  float set=clamp(tri/ww+.5,0.,1.)*edge(abs(v)-wide*.7,ww);
  return mix(c,mod(floor(u/s),2.)<.5?uChipA:uChipB,set*.62);
}
vec3 ringed(vec3 c,vec2 p,float r,float ww){
  float d=length(p),a=atan(p.y,p.x);
  c=mix(c,uMarbleDeep,edge(d-r,ww)*.6);
  float round_=floor(6.2832*r/.248/2.+.5)*2.;
  c=band(c,d-r,(a+3.14159)/6.2832*round_*.248,.16,ww);
  c=mix(c,uBand,edge(d-r*.46,ww)*.6);
  return c;
}
vec3 top(vec2 p,float ww,inout float mirror){
  float m=max(abs(p.x),abs(p.y));
  vec4 g=texture(uGrain,p*.09),g2=texture(uGrain,p*.31+.4);
  if(m>4.){
    vec3 c=uEdging*(.9+.2*g2.g);
    float v=m-4.22,u=abs(p.x)>abs(p.y)?p.y:p.x;
    if(uNarrow<.5)c=band(c,v,u+8.,.11,ww);
    return mix(c,uGrout,edge(m-4.02,ww));
  }
  vec3 c=mix(uMarble,uMarbleDeep,g.g*.5+.35*smoothstep(.09,.0,abs(g.r-.5)));
  // Five roundels joined by bands, faint in the marble.
  vec3 was=c;
  float di=(abs(p.x)+abs(p.y)-3.68)*.7071;
  vec2 along=vec2(p.x-p.y,p.x+p.y)*.7071;
  c=band(c,di,(p.x*p.y>0.?along.x:along.y)+8.,.16,ww);
  c=ringed(c,abs(p)-2.16,1.3,ww);
  if(length(p)<1.75)c=ringed(was,p,1.6,ww);
  vec2 q=(p+4.)*N/8.;ivec2 s=ivec2(clamp(floor(q),0.,N-1.));vec2 f=fract(q),e=min(f,1.-f);
  float rim=min(e.x,e.y),w=ww*N/8.;
  // Each square is a tile of its own, a little worn at the edges.
  c*=1.+.035*(f.y>f.x?1.:-1.)*smoothstep(.16,.03,rim);
  c=mix(c,uGrout,edge(rim-.022,w)*.85);
  uvec4 k=texelFetch(uMarks,s,0);
  if(k.r==2u){
    float d=max(abs(f.x-.5),abs(f.y-.5));
    c=mix(c,uGold,edge(d-.42,w));c=mix(c,stone(k.b),edge(d-.33,w));
  }
  if(k.r==1u){
    float d=abs(f.x-.5)+abs(f.y-.5);
    c=mix(c,uHalo,edge(d-.41,w));c=mix(c,stone(k.b),edge(d-.29,w));
  }
  if(k.g==1u)c=mix(c,uGold,.75);
  if(k.g==2u){
    vec2 x=abs(f-.5);
    c=mix(c,uBad,.3+.7*edge(max(abs(x.x-x.y)-.07,max(x.x,x.y)-.3),w));
  }
  return c;
}
vec3 table(vec2 p,float ww){
  vec4 g=texture(uGrain,p*.05+.2),g2=texture(uGrain,p*.21);
  vec3 c=mix(uTableA,uTableB,g.g*.7+.3*smoothstep(.05,0.,abs(g.r-.5)));
  vec2 e=abs(fract(p/5.2+.5)-.5)*5.2;
  c=mix(c,uJoint,edge(min(e.x,e.y)-.012,ww)*.6);
  return c*(.97+.06*g2.g)*mix(1.,uFar,smoothstep(4.,14.,length(p)));
}`;

const world = (n: number): World => ({
  shapes: slabs(),
  outline: (narrow) => rounded(narrow ? 4.04 : 4.42, narrow ? 4.04 : 4.42, narrow ? 0.03 : 0.05),
  depth: 0.22,
  tilt: 0,
  tall: 0.1,
  dull: true,
  marks: [20, 20],
  // The seed says which stone's inlay it has, and a half more that it was the last one laid.
  skin: `
uniform vec3 uGold,uFresh;
vec3 skin(vec3 own,vec3 n,vec4 g,vec3 body,vec3 vein,inout float gloss){
  if(gloss<.2) return body*(.85+g.g*.3);
  float kind=floor(uSeed+.01),fresh=step(.3,uSeed-kind);
  vec2 f=fract(own.xz+8.),d=abs(f-.5);
  float w=max(fwidth(own.x),fwidth(own.z))*1.1,r=length(f-.5),m;
  if(kind<.5)m=clamp(.5-(d.x+d.y-.33)/w*.7,0.,1.);
  else if(kind<1.5){
    float a=clamp(.5-(f.x+f.y-1.)/w*.7,0.,1.),b=clamp(.5+(min(f.x,f.y)-.5)/w,0.,1.)*clamp(.5-(f.x+f.y-1.5)/w*.7,0.,1.);
    m=max(a,b)*clamp(.5+(min(min(f.x,f.y),1.-max(f.x,f.y))-.1)/w,0.,1.);
  }
  else if(kind<2.5)m=clamp(.5-(abs(r-.23)-.085)/w,0.,1.);
  else m=clamp(.5-(abs(d.y-.2)-.085)/w,0.,1.);
  vec3 c=body*(.84+.32*g.g)*(1.+.12*smoothstep(.06,0.,abs(g.r-.5)));
  if(n.y>.95)c=mix(c,vein*(.92+.16*g.g),m*.8);
  else if(n.y>.1)c=mix(c*1.12,uFresh,fresh*.9);
  gloss=.35;
  return c;
}`,
  floor: floor(n),
  looks: {
    light: hall(
      {
        uMarble: '#e6e0d3',
        uMarbleDeep: '#d3cbbb',
        uGrout: '#a59d8e',
        uBand: '#cfc6b4',
        uChipA: '#b98f8c',
        uChipB: '#8fa896',
        uEdging: '#6f8a7d',
        uGold: '#d9a83e',
        uFresh: '#fff3cf',
        uHalo: '#fffdf4',
        uBad: '#a8433f',
        uTableA: '#a9b8ae',
        uTableB: '#bdc9be',
        uJoint: '#8b9b91',
        uFar: 0.95,
        uBody0: '#5f786c',
        uGloss0: 0.1,
        uBody1: '#94404f',
        uVein1: '#d29a9c',
        uBody2: '#2f7159',
        uVein2: '#93c2a6',
        uBody3: '#bd8630',
        uVein3: '#f0d692',
        uBody4: '#3d5f9c',
        uVein4: '#a3bce2',
      },
      {
        uSunColor: [1.75, 1.66, 1.48],
        uSky: [0.46, 0.49, 0.53],
        uFloorGlow: [0.24, 0.25, 0.23],
      },
    ),
    dark: hall(
      {
        uMarble: '#71807a',
        uMarbleDeep: '#5c6b66',
        uGrout: '#33403c',
        uBand: '#5a6863',
        uChipA: '#8a6664',
        uChipB: '#4c6a5c',
        uEdging: '#2c4039',
        uGold: '#d8a743',
        uFresh: '#fff0c4',
        uHalo: '#e9e4d2',
        uBad: '#7d2c2b',
        uTableA: '#1d2a27',
        uTableB: '#293a35',
        uJoint: '#121b19',
        uFar: 0.7,
        uBody0: '#22332d',
        uGloss0: 0.1,
        uBody1: '#8a3545',
        uVein1: '#d79a9d',
        uBody2: '#1f5a45',
        uVein2: '#86bd9e',
        uBody3: '#bf8a35',
        uVein3: '#f3da98',
        uBody4: '#34558f',
        uVein4: '#a5c0ea',
      },
      {
        uSunColor: [1.6, 1.42, 1.14],
        uSky: [0.36, 0.42, 0.5],
        uFloorGlow: [0.16, 0.2, 0.2],
      },
    ),
  },
});

const pattern = (stone: StoneId) =>
  Math.max(
    0,
    STONES.findIndex((s) => s.id === stone),
  );
type Slab = Thing & { key: string; seat: number };

class FloorStage extends Stage<FloorInput> {
  private laid: Slab[] = [];
  private held?: Slab & { pose: Pose };
  /** Goes up each time the held piece is sent somewhere new, so an older move gives way. */
  private chase = 0;

  constructor(canvas: HTMLCanvasElement, onView: () => void, n: number) {
    super(canvas, world(n), onView);
  }

  protected things() {
    return this.held ? [...this.laid, this.held] : this.laid;
  }

  private slab(p: Pose, seat: number, key: string, n: FloorInput): Slab {
    const stone = pattern(n.stones[seat]!);
    return {
      ...thing(p.id + (p.flipped ? '-' : ''), 0, 0, {
        ...spot(p, n.size),
        yaw: (-p.rotation * Math.PI) / 2,
        size: 8 / n.size,
        skin: stone + 1,
        seed: stone,
        foot: 0,
      }),
      key,
      seat,
    };
  }

  protected lay(next: FloorInput) {
    this.laid = pieces(next.board, next.size).map((p) => this.slab(p, p.seat, p.key, next));
  }

  protected play(_before: FloorInput, next: FloorInput) {
    const now = pieces(next.board, next.size),
      old = new Map(this.laid.map((s) => [s.key, s])),
      fresh = now.filter((p) => !old.has(p.key));
    if (fresh.length !== 1 || now.length !== old.size + 1) this.lay(next);
    else {
      const p = fresh[0]!,
        s = this.slab(p, p.seat, p.key, next),
        mine = this.held;
      this.laid.push(s);
      if (mine?.pose.id === p.id && mine.seat === p.seat) {
        // The one that was held goes down where it hung.
        this.held = undefined;
        this.chase++;
        const { x, z, y, yaw, shape } = mine,
          to = { ...spot(mine.pose, next.size), yaw: (-mine.pose.rotation * Math.PI) / 2 };
        Object.assign(s, { shape, x, z, y, yaw });
        this.act(0, 190, (u) => {
          const e = ease(Math.min(1, u * 1.6));
          s.x = mix(x, to.x, e);
          s.z = mix(z, to.z, e);
          s.yaw = mix(yaw, to.yaw, e);
          s.y = y * (1 - u * u);
        });
        this.act(180, 0, () => play(strike, 'set'));
      } else {
        // Anyone else's is brought in from their own corner.
        const { x, z } = s,
          start = next.starts[p.seat]!,
          way = [start[0] * 2 < next.size ? -1 : 1, start[1] * 2 < next.size ? -1 : 1];
        s.alpha = 0;
        this.act(0, 520, (u) => {
          const e = out(Math.min(1, u / 0.62));
          s.x = x + way[0]! * 1.5 * (1 - e);
          s.z = z + way[1]! * 1.5 * (1 - e);
          s.y = u < 0.45 ? 0.9 : 0.9 * bounce((u - 0.45) / 0.55, 0.7);
          s.alpha = Math.min(1, u * 5);
        });
        this.act(430, 0, () => play(strike, 'set'));
      }
    }
    if (next.won.length) {
      // The winner's floor ripples out from their first corner.
      const c = next.starts[next.won[0]!]!,
        [cx, cz] = c.map((v) => ((v - next.size / 2) * 8) / next.size) as [number, number];
      for (const s of this.laid)
        if (next.won.includes(s.seat)) {
          const wait = 700 + 110 * Math.hypot(s.x - cx, s.z - cz);
          this.act(wait, 460, (u) => {
            s.y = Math.sin(Math.PI * u) * 0.5;
            s.glow = Math.sin(Math.PI * u) * 0.8;
          });
          this.act(wait + 440, 0, () => play(strike, 'hop'));
        }
    }
  }

  protected override settle(next: FloorInput, before?: FloorInput) {
    const last = next.last.map(([x, y]) => next.board[y * next.size + x] + ':' + (y * next.size + x)); // prettier-ignore
    for (const s of this.laid) s.seed = Math.floor(s.seed) + (last.includes(s.key) ? 0.5 : 0);

    const to = next.held;
    if (!to) {
      this.held = undefined;
      return;
    }
    const goal = spot(to, next.size),
      old = this.held,
      moved = next.moving && !!before;
    if (old?.pose.id !== to.id) {
      const h = (this.held = { ...this.slab(to, next.seat, 'held', next), pose: to });
      const token = ++this.chase;
      h.y = HANG;
      h.alpha = to.legal ? 1 : 0.62;
      if (moved)
        this.act(0, 170, (u) => {
          if (token === this.chase) h.y = HANG + 0.5 * (1 - out(u));
        });
      return;
    }
    old.alpha = to.legal ? 1 : 0.62;
    const p = old.pose;
    if (p.x === to.x && p.y === to.y && p.rotation === to.rotation && p.flipped === to.flipped)
      return;
    const token = ++this.chase,
      over = p.flipped !== to.flipped,
      shape = to.id + (to.flipped ? '-' : ''),
      { x, z, y, yaw } = old;
    let yawTo = (-to.rotation * Math.PI) / 2;
    while (yawTo - yaw > Math.PI + 0.01) yawTo -= 2 * Math.PI;
    while (yawTo - yaw < -Math.PI - 0.01) yawTo += 2 * Math.PI;
    old.pose = to;
    const end = () => Object.assign(old, { shape, ...goal, yaw: yawTo, y: HANG, tip: 0 });
    if (!moved) {
      end();
      return;
    }
    const time = over ? 300 : p.rotation !== to.rotation ? 200 : 90;
    this.act(0, time, (u) => {
      if (token !== this.chase) return;
      if (u === 1) {
        end();
        return;
      }
      const e = over ? ease(u) : out(u);
      old.x = mix(x, goal.x, e);
      old.z = mix(z, goal.z, e);
      old.yaw = mix(yaw, yawTo, e);
      old.y = mix(y, HANG, e) + (time > 90 ? Math.sin(Math.PI * u) * (over ? 0.7 : 0.2) : 0);
      if (over) {
        // Mirrored left to right: it turns over like a page, and changes sides edge on.
        const half = e < 0.5;
        old.axis = Math.PI / 2;
        old.tip = half ? e * Math.PI : (e - 1) * Math.PI;
        if (!half) old.shape = shape;
      } else {
        old.shape = shape;
        old.tip = 0;
      }
    });
  }

  protected override mark(next: FloorInput, m: Uint8Array) {
    const at = ([x, y]: Coord) => (y * 20 + x) * 4,
      stone = (seat: number) => pattern(next.stones[seat]!) + 1;
    next.starts.forEach((c, seat) => {
      if (next.board[c[1] * next.size + c[0]] !== -1) return;
      m[at(c)] = 2;
      m[at(c) + 2] = stone(seat);
    });
    for (const c of next.anchors)
      if (!m[at(c)]) {
        m[at(c)] = 1;
        m[at(c) + 2] = stone(next.seat);
      }
    for (const c of next.held?.cells ?? [])
      if (c[0] >= 0 && c[1] >= 0 && c[0] < next.size && c[1] < next.size)
        m[at(c) + 1] = next.held!.legal ? 1 : 2;
  }
}

type Open = (canvas: HTMLCanvasElement, onView: () => void) => Stage<FloorInput>;
const small: Open = (canvas, onView) => new FloorStage(canvas, onView, 14),
  big: Open = (canvas, onView) => new FloorStage(canvas, onView, 20);
export const openFloor = (n: number) => (n === 14 ? small : big);
