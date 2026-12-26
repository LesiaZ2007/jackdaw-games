/** Column-major 4x4 matrices, as WebGL wants them. */
export type Mat = Float32Array;

export function mul(a: Mat, b: Mat): Mat {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      o[c * 4 + r] =
        a[r]! * b[c * 4]! +
        a[4 + r]! * b[c * 4 + 1]! +
        a[8 + r]! * b[c * 4 + 2]! +
        a[12 + r]! * b[c * 4 + 3]!;
  return o;
}

/** Turns by `angle` about a unit axis through the origin, then moves. */
export function place(
  [x, y, z]: readonly [number, number, number],
  angle: number,
  [tx, ty, tz]: readonly [number, number, number],
  scale = 1,
): Mat {
  const c = Math.cos(angle),
    s = Math.sin(angle),
    k = 1 - c;
  return new Float32Array([
    (x * x * k + c) * scale,
    (y * x * k + z * s) * scale,
    (z * x * k - y * s) * scale,
    0,
    (x * y * k - z * s) * scale,
    (y * y * k + c) * scale,
    (z * y * k + x * s) * scale,
    0,
    (x * z * k + y * s) * scale,
    (y * z * k - x * s) * scale,
    (z * z * k + c) * scale,
    0,
    tx,
    ty,
    tz,
    1,
  ]);
}

export type Point = readonly [number, number, number];
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}
/** How the board is looked at: `turn` is half a circle for Black, `tilt` 0 is straight down. */
export interface Eye {
  turn: number;
  tilt: number;
  /** Closer in than the whole board, toward a point on it. */
  zoom?: number;
  at?: Point;
}
export interface Lens {
  matrix: Mat;
  eye: Point;
  /** A point on the table to a spot on the canvas, in px. The third number is its distance. */
  spot(p: Point): [number, number, number];
  /** The point on the table (at height `y`) under a spot on the canvas. */
  under(px: number, py: number, y?: number): [number, number];
}

/** Squares from the eye to the middle of the board: far enough off that the lines stay calm. */
const FAR = 24;
const NEAR = 10;
const DEEP = 90;

/** The view that lays every one of `points` inside `box`, as large as it goes. */
export function look(eye: Eye, canvas: { w: number; h: number }, box: Box, points: Point[]): Lens {
  const ct = Math.cos(eye.turn),
    st = Math.sin(eye.turn),
    c = Math.cos(eye.tilt),
    s = Math.sin(eye.tilt);
  // Across, up and back, as the eye has them.
  const seen = ([x, y, z]: Point): [number, number, number] => {
    const a = x * ct - z * st,
      b = x * st + z * ct;
    return [a, y * s - b * c, FAR - (y * c + b * s)];
  };
  let l = Infinity,
    r = -Infinity,
    t = -Infinity,
    b = Infinity;
  for (const p of points) {
    const [x, y, d] = seen(p);
    l = Math.min(l, x / d);
    r = Math.max(r, x / d);
    b = Math.min(b, y / d);
    t = Math.max(t, y / d);
  }
  let k = Math.min(box.width / (r - l), box.height / (t - b));
  let ox = box.left + box.width / 2 - (k * (l + r)) / 2,
    oy = box.top + box.height / 2 + (k * (t + b)) / 2;
  if (eye.zoom && eye.zoom !== 1 && eye.at) {
    const [x, y, d] = seen(eye.at),
      px = ox + (k * x) / d,
      py = oy - (k * y) / d,
      // Partway from where it stands to the middle of the board.
      pull = Math.min(1, (eye.zoom - 1) * 1.6);
    k *= eye.zoom;
    ox = px + (box.left + box.width / 2 - px) * pull - (k * x) / d;
    oy = py + (box.top + box.height * 0.6 - py) * pull + (k * y) / d;
  }
  const sx = (2 * k) / canvas.w,
    sy = (2 * k) / canvas.h,
    mx = (2 * ox) / canvas.w - 1,
    my = 1 - (2 * oy) / canvas.h;
  const dz = (DEEP + NEAR) / (DEEP - NEAR),
    dw = (-2 * DEEP * NEAR) / (DEEP - NEAR);
  // Rows of the view, folded straight into clip space (w is the distance).
  const X = [ct, 0, -st, 0],
    Y = [-st * c, s, -ct * c, 0],
    D = [-st * s, -c, -ct * s, FAR];
  const matrix = new Float32Array(16);
  for (let i = 0; i < 4; i++) {
    matrix[i * 4] = sx * X[i]! + mx * D[i]!;
    matrix[i * 4 + 1] = sy * Y[i]! + my * D[i]!;
    matrix[i * 4 + 2] = dz * D[i]! + (i === 3 ? dw : 0);
    matrix[i * 4 + 3] = D[i]!;
  }
  return {
    matrix,
    eye: [st * s * FAR, c * FAR, ct * s * FAR],
    spot(p) {
      const [x, y, d] = seen(p);
      return [ox + (k * x) / d, oy - (k * y) / d, d];
    },
    under(px, py, h = 0) {
      const u = (px - ox) / k,
        v = (oy - py) / k;
      // y*s - b*c = v*(FAR - y*c - b*s), for the unknown b.
      const back = (h * s - v * (FAR - h * c)) / (c - v * s),
        d = FAR - (h * c + back * s),
        a = u * d;
      return [a * ct + back * st, -a * st + back * ct];
    },
  };
}

/** The CSS matrix that lays a `size` px square element over four corners (nw, ne, se, sw). */
export function drape(size: number, q: [number, number][]): string {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q as [
    [number, number],
    [number, number],
    [number, number],
    [number, number],
  ];
  const dx1 = x1 - x2,
    dx2 = x3 - x2,
    dx3 = x0 - x1 + x2 - x3,
    dy1 = y1 - y2,
    dy2 = y3 - y2,
    dy3 = y0 - y1 + y2 - y3,
    det = dx1 * dy2 - dx2 * dy1,
    g = (dx3 * dy2 - dx2 * dy3) / det,
    h = (dx1 * dy3 - dx3 * dy1) / det;
  const n = (v: number) => Number(v.toFixed(8));
  return (
    'matrix3d(' +
    [
      (x1 - x0 + g * x1) / size,
      (y1 - y0 + g * y1) / size,
      0,
      g / size,
      (x3 - x0 + h * x3) / size,
      (y3 - y0 + h * y3) / size,
      0,
      h / size,
      0,
      0,
      1,
      0,
      x0,
      y0,
      0,
      1,
    ]
      .map(n)
      .join() +
    ')'
  );
}
