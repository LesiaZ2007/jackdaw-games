/*
 * The war table's camera. The board is a flat drawing tipped back like a map on a table; pieces
 * that stand on it (soldiers, counts, ships) are drawn upright in the frame, at the spots these
 * functions give. The drawing itself is panned and zoomed by its viewBox, so it stays sharp.
 */

/** What's in the frame: the map point at its center, pixels per map unit there, and the tilt. */
export interface Camera {
  cx: number;
  cy: number;
  px: number;
  /** Degrees the board leans back (0 is flat on). */
  tilt: number;
}

export interface Lens extends Camera {
  /** The frame, in pixels. */
  w: number;
  h: number;
  /** The eye's distance from the board, in pixels. */
  eye: number;
  sin: number;
  cos: number;
}

/** Wood left round the board, in map units (more behind it, where soldiers stand up). */
export const EDGE = { side: 16, top: 34, bottom: 20 };

const rad = (d: number) => (d * Math.PI) / 180;

export function lens(cam: Camera, w: number, h: number): Lens {
  const a = rad(cam.tilt);
  return {
    ...cam,
    w,
    h,
    eye: Math.max(700, 1.25 * Math.max(w, h)),
    sin: Math.sin(a),
    cos: Math.cos(a),
  };
}

/** How much nearer (above 1) or farther (below 1) a row of the board is than its center. */
const near = (l: Lens, down: number) => l.eye / Math.max(l.eye * 0.2, l.eye - down * l.sin);

/** Where a map point is in the frame, and how big things look there. */
export function project(l: Lens, x: number, y: number): { x: number; y: number; f: number } {
  const down = (y - l.cy) * l.px;
  const f = near(l, down);
  return { x: l.w / 2 + (x - l.cx) * l.px * f, y: l.h / 2 + down * l.cos * f, f };
}

/** How far down the board (in pixels, from its center) a spot in the frame is. */
const downAt = (l: Lens, sy: number) => {
  const s = sy - l.h / 2;
  return (s * l.eye) / Math.max(l.eye * 0.1, l.eye * l.cos + s * l.sin);
};

/** The map point under a spot in the frame. */
export function unproject(l: Lens, sx: number, sy: number): [number, number] {
  const down = downAt(l, sy);
  return [l.cx + (sx - l.w / 2) / near(l, down) / l.px, l.cy + down / l.px];
}

/** The part of the board that fills the frame, in pixels from the camera's point on it. */
export function reach(l: Lens): { half: number; top: number; bottom: number } {
  const top = downAt(l, 0);
  return { half: l.w / 2 / near(l, top), top, bottom: downAt(l, l.h) };
}

/** Moves the camera so the map point `at` sits at the spot (sx, sy) of the frame. */
export function pin(l: Lens, at: [number, number], sx: number, sy: number): Camera {
  const [x, y] = unproject(l, sx, sy);
  return { cx: l.cx + at[0] - x, cy: l.cy + at[1] - y, px: l.px, tilt: l.tilt };
}

/** The camera that shows the whole board, and how much closer it can come before it fills the frame. */
export function wholeMap(
  [mw, mh]: [number, number],
  w: number,
  h: number,
  tilt: number,
): { cam: Camera; cover: number } {
  const [y0, y1] = [-EDGE.top, mh + EDGE.bottom];
  const at = (px: number) => {
    let cy = mh / 2;
    let l = lens({ cx: mw / 2, cy, px, tilt }, w, h);
    // Slide up or down until the board's near and far edges are as far from the frame's.
    for (let i = 0; i < 12; i++) {
      const off = project(l, 0, y0).y + project(l, 0, y1).y - h;
      cy += off / 2 / px;
      l = lens({ cx: mw / 2, cy, px, tilt }, w, h);
    }
    return { l, wide: project(l, mw + EDGE.side, y1).x * 2 - w, tall: project(l, 0, y1).y * 2 - h };
  };
  const biggest = (fits: (px: number) => boolean) => {
    let [lo, hi] = [0.01, 12];
    for (let i = 0; i < 22; i++) {
      const m = Math.sqrt(lo * hi);
      if (fits(m)) lo = m;
      else hi = m;
    }
    return lo;
  };
  const byWidth = biggest((px) => at(px).wide <= w);
  const byHeight = biggest((px) => at(px).tall <= h);
  const px = Math.min(byWidth, byHeight);
  const { cx, cy } = at(px).l;
  return {
    cam: { cx, cy, px, tilt },
    cover: Math.min(2.4, Math.max(byWidth, byHeight) / px),
  };
}

/** Keeps the board in the frame: no panning far past its edges, no zooming out past all of it. */
export function hold(
  cam: Camera,
  [mw, mh]: [number, number],
  w: number,
  h: number,
  whole: Camera,
  maxZoom: number,
): Camera {
  const px = Math.min(whole.px * maxZoom, Math.max(whole.px, cam.px));
  const r = reach(lens({ ...cam, px }, w, h));
  const fit = (c: number, lo: number, hi: number, middle: number) =>
    lo >= hi ? middle : Math.min(hi, Math.max(lo, c));
  const half = w / 2 / px;
  return {
    tilt: cam.tilt,
    px,
    cx: fit(cam.cx, half - EDGE.side, mw + EDGE.side - half, mw / 2),
    cy: fit(cam.cy, -EDGE.top - r.top / px, mh + EDGE.bottom - r.bottom / px, whole.cy),
  };
}

/** The camera brought down to a border two armies are fighting over. */
export function battleCamera(
  a: [number, number],
  b: [number, number],
  w: number,
  h: number,
  whole: Camera,
): Camera {
  const [dx, dy] = [Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])];
  const px = Math.min(h * 0.0048, (w * 0.62) / Math.max(dx, 1), (h * 0.6) / Math.max(dy, 1));
  return {
    cx: (a[0] + b[0]) / 2,
    cy: (a[1] + b[1]) / 2 - 8,
    px: Math.max(px, whole.px),
    tilt: whole.tilt + 8,
  };
}

/** Part of the way from one camera to another, zooming evenly. */
export function between(a: Camera, b: Camera, u: number): Camera {
  const mix = (x: number, y: number) => x + (y - x) * u;
  return {
    cx: mix(a.cx, b.cx),
    cy: mix(a.cy, b.cy),
    px: a.px * Math.pow(b.px / a.px, u),
    tilt: mix(a.tilt, b.tilt),
  };
}
