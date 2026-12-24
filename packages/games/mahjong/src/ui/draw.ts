import type { MahjongTableView } from '../rules';
import { tileCorner, tileSpriteCell, WIND_NAMES, WIND_SHORT } from '../tiles';
import { HALF, TILE, type Move, type Piece, type Pose } from './scene';

type P3 = readonly [number, number, number];
type P2 = readonly [number, number];

/** The table's edge, past the rail. */
const EDGE = HALF + 0.9;
/** How far away the camera is, in tile widths. */
const FAR = 44;
const THICK = 1.3;

export interface Camera {
  sin: number;
  cos: number;
  scale: number;
  ox: number;
  oy: number;
}

const raw = (sin: number, cos: number, [x, y, z]: P3): P2 => {
  const depth = FAR + y * cos - z * sin;
  return [x / depth, -(y * sin + z * cos) / depth];
};

/** Tilts the camera until the table fills the space: a tall phone looks down on it more. */
export function aim(w: number, h: number): Camera {
  const box = (deg: number) => {
    const a = (deg * Math.PI) / 180;
    const [sin, cos] = [Math.sin(a), Math.cos(a)];
    const near = raw(sin, cos, [EDGE, -EDGE, -THICK]);
    // The far player's standing tiles are the highest thing on screen.
    const top = raw(sin, cos, [0, EDGE, 0.9])[1];
    return {
      sin,
      cos,
      wide: Math.max(near[0], raw(sin, cos, [EDGE, -EDGE, 0])[0]) * 2,
      top,
      bottom: near[1],
    };
  };
  let [lo, hi] = [44, 74];
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2;
    const b = box(mid);
    if (b.wide / (b.bottom - b.top) > w / h) lo = mid;
    else hi = mid;
  }
  const b = box((lo + hi) / 2);
  const scale = Math.min(w / b.wide, h / (b.bottom - b.top));
  return {
    sin: b.sin,
    cos: b.cos,
    scale,
    ox: w / 2,
    oy: h / 2 - ((b.top + b.bottom) / 2) * scale,
  };
}

const project = (c: Camera, p: P3): P2 => {
  const [x, y] = raw(c.sin, c.cos, p);
  return [c.ox + x * c.scale, c.oy + y * c.scale];
};

export interface Look {
  bone: string;
  boneSide: string;
  boneDeep: string;
  jade: string;
  jadeSide: string;
  jadeDeep: string;
  line: string;
  frame: string;
  frameDeep: string;
  inlay: string;
  seal: string;
  text: string;
  shadow: string;
  font: string;
}
export interface Art {
  /** The tile faces at full, half and quarter size, so small ones stay crisp. */
  tiles: CanvasImageSource[];
  ground: CanvasImageSource;
}

const quad = (ctx: CanvasRenderingContext2D, pts: readonly P2[]) => {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
};

/** The still parts: the tabletop laid out in perspective, row by row, and its front edge. */
export function drawGround(
  ctx: CanvasRenderingContext2D,
  c: Camera,
  look: Look,
  ground: CanvasImageSource & { width: number; height: number },
) {
  const [, top] = project(c, [0, EDGE, 0]);
  const [, bottom] = project(c, [0, -EDGE, 0]);
  for (let row = Math.floor(top); row < bottom; row++) {
    // Which line across the table this row of the screen shows.
    const v = (c.oy - Math.max(top, row)) / c.scale;
    const y = (v * FAR) / (c.sin - v * c.cos);
    const half = (EDGE / (FAR + y * c.cos)) * c.scale;
    const sy = Math.min(1, Math.max(0, (EDGE - y) / (2 * EDGE))) * (ground.height - 2);
    ctx.drawImage(ground, 0, sy, ground.width, 2, c.ox - half, row, half * 2, 1.6);
  }
  const [a, b] = [project(c, [-EDGE, -EDGE, 0]), project(c, [EDGE, -EDGE, 0])];
  quad(ctx, [a, b, project(c, [EDGE, -EDGE, -THICK]), project(c, [-EDGE, -EDGE, -THICK])]);
  ctx.fillStyle = look.frameDeep;
  ctx.fill();
  ctx.fillStyle = look.inlay;
  ctx.fillRect(a[0], a[1], b[0] - a[0], Math.max(1, c.scale * 0.0012));
}

interface Box {
  at: P3;
  a: P3;
  b: P3;
  n: P3;
}
function axes(p: Pose): Box {
  const t = (p.tip * Math.PI) / 180;
  const r = (p.turn * Math.PI) / 2;
  const [ct, st, cr, sr] = [Math.cos(t), Math.sin(t), Math.cos(r), Math.sin(r)];
  const [w, h, d] = [(TILE.w * p.size) / 2, (TILE.h * p.size) / 2, (TILE.d * p.size) / 2];
  return {
    at: [p.x, p.y, p.z],
    a: [cr * w, sr * w, 0],
    b: [-sr * ct * h, cr * ct * h, st * h],
    n: [sr * st * d, -cr * st * d, ct * d],
  };
}
const corner = (o: Box, i: number, j: number, k: number): P3 => [
  o.at[0] + o.a[0] * i + o.b[0] * j + o.n[0] * k,
  o.at[1] + o.a[1] * i + o.b[1] * j + o.n[1] * k,
  o.at[2] + o.a[2] * i + o.b[2] * j + o.n[2] * k,
];
const area = (p: readonly P2[]) =>
  p.reduce((s, [x, y], i) => {
    const [u, v] = p[(i + 1) % p.length]!;
    return s + x * v - u * y;
  }, 0);

const SIDES: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
/** Where the bamboo back meets the bone, from the back (-1) to the face (1). */
const SEAM = -0.2;

function drawTile(
  ctx: CanvasRenderingContext2D,
  c: Camera,
  look: Look,
  art: Art,
  piece: Piece,
  marked: boolean,
  letter: boolean,
) {
  const o = axes(piece);
  const px = (piece.size * c.scale) / FAR;
  const round = Math.max(0.6, px * 0.075);
  ctx.lineJoin = 'round';
  const face = (pts: P3[], fill: string) => {
    const flat = pts.map((p) => project(c, p));
    // Turned away from us.
    if (area(flat) >= 0) return null;
    quad(ctx, flat);
    ctx.fillStyle = ctx.strokeStyle = fill;
    ctx.lineWidth = round;
    ctx.fill();
    ctx.stroke();
    return flat;
  };
  const k = 1 - 0.05;
  // A dark line all round, so tiles lying side by side stay apart.
  const hull = outline(
    [-1, 1].flatMap((i) =>
      [-1, 1].flatMap((j) => [-1, 1].map((n) => project(c, corner(o, i, j, n)))),
    ),
  );
  quad(ctx, hull);
  ctx.strokeStyle = marked ? look.seal : look.line;
  ctx.lineWidth = marked ? px * 0.2 : round * 1.1;
  ctx.stroke();

  for (const [i, j] of SIDES) {
    const [u, v] = i ? [0, i] : [-j, 0];
    const at = (s: number, n: number) =>
      corner(o, i * k + (u ? u * s * k : 0), j * k + (v ? v * s * k : 0), n);
    // Lit from above: a side facing up is pale, one facing down is dark.
    const up = i ? (o.a[2] * i) / piece.size : (o.b[2] * j) / piece.size;
    const lit = up > 0.3;
    face([at(-1, -k), at(1, -k), at(1, SEAM), at(-1, SEAM)], lit ? look.jade : look.jadeSide);
    face(
      [at(-1, SEAM), at(1, SEAM), at(1, k), at(-1, k)],
      lit ? look.bone : i ? look.boneSide : look.boneDeep,
    );
  }
  const lying = o.n[2] < -0.2 * piece.size;
  face(
    [corner(o, k, -k, -1), corner(o, -k, -k, -1), corner(o, -k, k, -1), corner(o, k, k, -1)],
    lying ? look.jade : look.jadeDeep,
  );
  const front = face(
    [corner(o, -k, -k, 1), corner(o, k, -k, 1), corner(o, k, k, 1), corner(o, -k, k, 1)],
    look.bone,
  );
  if (!front || piece.kind === null) return;
  const [bl, br, , tl] = front as [P2, P2, P2, P2];
  ctx.save();
  // One unit across and down the face.
  ctx.transform(br[0] - bl[0], br[1] - bl[1], bl[0] - tl[0], bl[1] - tl[1], tl[0], tl[1]);
  if (piece.kind === 33) {
    ctx.strokeStyle = '#2b4e74';
    ctx.lineWidth = 0.07;
    ctx.strokeRect(0.2, 0.16, 0.6, 0.68);
  } else {
    const { col, row } = tileSpriteCell(piece.kind);
    const level = px > 70 ? 0 : px > 30 ? 1 : 2;
    const cell = 120 >> level;
    const tall = 160 >> level;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(art.tiles[level]!, col * cell, row * tall, cell, tall, 0.04, 0.03, 0.92, 0.94);
  }
  if (letter) {
    ctx.scale(1, TILE.w / TILE.h);
    ctx.fillStyle = '#1d2624';
    ctx.font = `800 0.2px ${look.font}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.scale(0.01, 0.01);
    ctx.font = `800 22px ${look.font}`;
    ctx.fillText(tileCorner(piece.kind), 6, 6);
  }
  ctx.restore();
}

/** The outline round a handful of points. */
function outline(pts: P2[]): P2[] {
  const s = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: P2[]) => {
    const out: P2[] = [];
    for (const p of list) {
      while (out.length > 1) {
        const [a, b] = [out[out.length - 2]!, out[out.length - 1]!];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
        out.pop();
      }
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...half(s), ...half(s.reverse())];
}

/** Lettering inlaid in the tabletop. */
function inlaid(
  ctx: CanvasRenderingContext2D,
  c: Camera,
  look: Look,
  text: string,
  x: number,
  y: number,
  size: number,
  color: string,
) {
  const o = project(c, [x, y, 0]);
  const r = project(c, [x + 1, y, 0]);
  const u = project(c, [x, y + 1, 0]);
  ctx.save();
  ctx.transform((r[0] - o[0]) / 100, 0, (o[0] - u[0]) / 100, (o[1] - u[1]) / 100, o[0], o[1]);
  // Stand the letters a little taller than the table's slant would leave them.
  ctx.scale(1, 1.18);
  ctx.font = `700 ${size * 100}px ${look.font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

const flatQuad = (
  ctx: CanvasRenderingContext2D,
  c: Camera,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
) =>
  quad(ctx, [
    project(c, [x0, y0, 0]),
    project(c, [x1, y0, 0]),
    project(c, [x1, y1, 0]),
    project(c, [x0, y1, 0]),
  ]);

export function drawScene(
  ctx: CanvasRenderingContext2D,
  c: Camera,
  look: Look,
  art: Art,
  pieces: readonly Piece[],
  v: MahjongTableView,
  bottom: number,
  newest: string | null,
) {
  // The middle: a panel let into the table, with winds on its sides and how much wall is left.
  flatQuad(ctx, c, -2.3, -3.95, 2.3, 3.75);
  ctx.fillStyle = look.frame;
  ctx.fill();
  flatQuad(ctx, c, -2.15, -3.8, 2.15, 3.6);
  ctx.strokeStyle = look.inlay;
  ctx.lineWidth = Math.max(1, c.scale * 0.0011);
  ctx.stroke();
  const turn = v.phase === 'play' ? v.ids.indexOf(v.turn) : -1;
  for (let rel = 0; rel < 4; rel++) {
    const seat = (bottom + rel) % 4;
    const active = seat === turn;
    const [x, y] = [
      [0, -3.2],
      [1.66, 1.1],
      [0, 3],
      [-1.66, 1.1],
    ][rel]!;
    if (active) {
      flatQuad(ctx, c, x! - 0.46, y! - 0.52, x! + 0.46, y! + 0.52);
      ctx.fillStyle = look.seal;
      ctx.fill();
      // Their side of the rail is inlaid too.
      const [l, o] = [6.5, EDGE - 0.12];
      const i = EDGE - 0.6;
      if (rel % 2) flatQuad(ctx, c, rel === 1 ? i : -o, -l, rel === 1 ? o : -i, l);
      else flatQuad(ctx, c, -l, rel === 0 ? -o : i, l, rel === 0 ? -i : o);
      ctx.fill();
    }
    inlaid(ctx, c, look, WIND_SHORT[(seat - v.dealerSeat + 4) % 4]!, x!, y!, 0.92, look.text);
  }
  inlaid(ctx, c, look, String(v.wallLeft), 0, -2.05, 1.15, look.text);
  if (!newest) inlaid(ctx, c, look, WIND_NAMES[v.roundWind]!, 0, 0.3, 1.1, look.text);

  // Every shadow in one go, so they don't darken where they cross.
  ctx.beginPath();
  for (const p of pieces) {
    const o = axes(p);
    const pts = [-1, 1].flatMap((i) =>
      [-1, 1].flatMap((j) =>
        [-1, 1].map((k) => {
          const [x, y, z] = corner(o, i, j, k);
          const up = Math.max(0, z);
          return project(c, [x + up * 0.42, y - up * 0.3, 0]);
        }),
      ),
    );
    outline(pts).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  }
  ctx.fillStyle = look.shadow;
  ctx.fill();

  const depth = (p: Pose) => p.y * c.cos - p.z * c.sin;
  const letters = v.options.westernNumbers !== 'off';
  for (const p of [...pieces].sort((a, b) => depth(b) - depth(a)))
    drawTile(ctx, c, look, art, p, p.id === newest && v.claim !== null, letters && p.size > 1.5);
}

const ease = (p: number) => 1 - (1 - p) ** 2.4;
/** Where a moving tile is `t` ms after its table changed. It lands with one small bounce. */
export function poseAt(m: Move, t: number): Pose {
  const p = Math.min(1, Math.max(0, (t - m.delay) / m.ms));
  const { from, piece: to } = m;
  if (p >= 1) return to;
  const fly = Math.min(1, p / (m.arc > 1 ? 0.84 : 1));
  const e = m.arc ? fly * fly * (3 - 2 * fly) : ease(fly);
  const after = p > 0.84 && m.arc > 1 ? (p - 0.84) / 0.16 : 0;
  let turn = to.turn - from.turn;
  turn -= Math.round(turn / 4) * 4;
  const mix = (a: number, b: number) => a + (b - a) * e;
  return {
    x: mix(from.x, to.x),
    y: mix(from.y, to.y),
    z: mix(from.z, to.z) + m.arc * 4 * fly * (1 - fly) + after * (1 - after) * 0.9,
    turn: from.turn + turn * e,
    tip: mix(from.tip, to.tip) - m.spin * 360 * (1 - e) * (fly > 0 ? 1 : 0),
    size: mix(from.size, to.size),
  };
}
