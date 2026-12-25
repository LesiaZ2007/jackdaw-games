/*
 * The war table's camera. The board is a flat drawing tipped back like a map on a table; pieces
 * that stand on it (soldiers, counts, ships) are drawn upright in the frame, at the spots these
 * functions give. Drawing it is slow, so it's never redrawn while the view moves: a drawing of the
 * whole board and a sharp one of the part you're looking at (sheets) are slid and scaled instead,
 * and the sharp one is drawn afresh once the view holds still.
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

/** Sea kept round the lands, in map units (more behind them, where soldiers stand up). */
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

/** The part of the drawing on the page, in map units, and the pixels per map unit it's drawn at. */
export interface Sheet {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  px: number;
}

/** What one view needs drawn: all that's in the frame. */
export function sheetAt(l: Lens): Sheet {
  const r = reach(l);
  const half = r.half / l.px;
  return {
    x0: l.cx - half,
    y0: l.cy + r.top / l.px,
    x1: l.cx + half,
    y1: l.cy + r.bottom / l.px,
    px: l.px,
  };
}

/** Whether a sheet has all that a view shows. */
export function covers(s: Sheet, l: Lens): boolean {
  const v = sheetAt(l);
  const slip = 0.01;
  return v.x0 >= s.x0 - slip && v.y0 >= s.y0 - slip && v.x1 <= s.x1 + slip && v.y1 <= s.y1 + slip;
}

/** The sharp sheet for a view: all that's in the frame, and some room to drag it about in. */
export function sharpSheet(l: Lens): Sheet {
  const s = sheetAt(l);
  const room = (0.1 * Math.min(l.w, l.h)) / l.px;
  return { x0: s.x0 - room, y0: s.y0 - room, x1: s.x1 + room, y1: s.y1 + room, px: l.px };
}

/** The sheet that's always there under the sharp one has this many frames' worth of pixels. */
const UNDER_FRAMES = 2.5;

/** Moves the camera so the map point `at` sits at the spot (sx, sy) of the frame. */
export function pin(l: Lens, at: [number, number], sx: number, sy: number): Camera {
  const [x, y] = unproject(l, sx, sy);
  return { cx: l.cx + at[0] - x, cy: l.cy + at[1] - y, px: l.px, tilt: l.tilt };
}

/** What floats over the frame, in pixels: buttons at its top and bottom, a panel down its left. */
export interface Clear {
  room: number;
  side: number;
}
const NOTHING: Clear = { room: 0, side: 0 };

/** Sea kept round the lands, in map units: the coast's shadow, and the names lettered below. */
const LAND = { left: 10, right: 10, up: 8, down: 28 };

/** The points a board must show: the corners of each land, and the head of the soldier on it. */
export function extent(
  lands: readonly { path: string; label: readonly [number, number] }[],
): [number, number][] {
  return lands.flatMap(({ path, label: [x, y] }) => {
    const n = (path.match(/-?[\d.]+/g) ?? []).map(Number);
    const xs = [x, ...n.filter((_, i) => i % 2 === 0)];
    const ys = [y - 46, ...n.filter((_, i) => i % 2 === 1)];
    const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
    const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
    return [
      [x0, y0],
      [x1, y0],
      [x0, y1],
      [x1, y1],
    ] as [number, number][];
  });
}

/** The part of the frame these points and the sea round them take up, in pixels. */
export function spread(l: Lens, lands: readonly (readonly [number, number])[]) {
  const all = lands.map(([x, y]) => {
    const p = project(l, x, y);
    const unit = l.px * p.f;
    return {
      x0: p.x - LAND.left * unit,
      x1: p.x + LAND.right * unit,
      y0: p.y - LAND.up * unit,
      y1: p.y + LAND.down * unit,
    };
  });
  return {
    x0: Math.min(...all.map((a) => a.x0)),
    x1: Math.max(...all.map((a) => a.x1)),
    y0: Math.min(...all.map((a) => a.y0)),
    y1: Math.max(...all.map((a) => a.y1)),
  };
}

/**
 * The camera that shows every land as big as they'll all go in the clear part of the frame, and
 * the closer one that fills it both ways.
 */
export function wholeMap(
  lands: readonly (readonly [number, number])[],
  w: number,
  h: number,
  tilt: number,
  { room, side } = NOTHING,
): { cam: Camera; close: Camera } {
  const at = (px: number) => {
    let cam: Camera = { cx: 500, cy: 300, px, tilt };
    let s = spread(lens(cam, w, h), lands);
    // Slide the board until there's as much sea on either side of the lands.
    for (let i = 0; i < 14; i++) {
      const x = (s.x0 + s.x1 - side - w) / 2 / px;
      const y = (s.y0 + s.y1 - h) / 2 / px;
      cam = { ...cam, cx: cam.cx + x, cy: cam.cy + y };
      s = spread(lens(cam, w, h), lands);
    }
    return { cam, wide: s.x1 - s.x0, tall: s.y1 - s.y0 };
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
  const byWidth = biggest((px) => at(px).wide <= w - side);
  const byHeight = biggest((px) => at(px).tall <= h - 2 * room);
  const px = Math.min(byWidth, byHeight);
  return {
    cam: at(px).cam,
    // Where the two are much the same, closer still means closer.
    close: at(Math.min(px * 3, Math.max(byWidth, byHeight, px * 1.35))).cam,
  };
}

/**
 * Keeps the board in the frame: no panning far past its edges (only as far as brings them out from
 * under what floats there), no zooming out past all of it.
 */
export function hold(
  cam: Camera,
  [mw, mh]: [number, number],
  w: number,
  h: number,
  whole: Camera,
  maxZoom: number,
  { room, side } = NOTHING,
): Camera {
  const px = Math.min(whole.px * maxZoom, Math.max(whole.px, cam.px));
  const l = lens({ ...cam, px }, w, h);
  const [top, bottom] = [downAt(l, room), downAt(l, h - room)];
  // Wherever all of it is seen from is always allowed.
  const fit = (c: number, lo: number, hi: number, home: number) =>
    Math.min(Math.max(hi, home), Math.max(Math.min(lo, home), c));
  const half = w / 2 / px;
  return {
    tilt: cam.tilt,
    px,
    cx: fit(cam.cx, half - side / px - EDGE.side, mw + EDGE.side - half, whole.cx),
    cy: fit(cam.cy, -EDGE.top - top / px, mh + EDGE.bottom - bottom / px, whole.cy),
  };
}

/** The camera brought down to a border two armies are fighting over. */
export function battleCamera(
  a: [number, number],
  b: [number, number],
  w: number,
  h: number,
  whole: Camera,
  { room, side } = NOTHING,
): Camera {
  const tall = h - 2 * room;
  const [dx, dy] = [Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])];
  const px = Math.max(
    whole.px,
    Math.min(tall * 0.0048, ((w - side) * 0.62) / Math.max(dx, 1), (tall * 0.6) / Math.max(dy, 1)),
  );
  // Lands as far apart as Alaska and Kamchatka: the whole board, leaning back like any battle.
  if (px === whole.px) return { ...whole, tilt: whole.tilt + 8 };
  return {
    cx: (a[0] + b[0]) / 2 - side / 2 / px,
    cy: (a[1] + b[1]) / 2 - 8,
    px,
    tilt: whole.tilt + 8,
  };
}

/** One sheet with everything any view can show, softer than the sharp one when you're close. */
export function underSheet(
  size: [number, number],
  w: number,
  h: number,
  whole: Camera,
  clear = NOTHING,
): Sheet {
  // As far as a hand can drag the map, from all of it to close up, and battles in its corners.
  const ends = [[0, 0], [0, size[1]], [size[0], 0], size] as const;
  const views = ends.flatMap(([x, y]) => [
    ...[1, 1.3, 1.8, 3].map((by) =>
      hold(
        { ...whole, cx: x ? 1e5 : -1e5, cy: y ? 1e5 : -1e5, px: whole.px * by },
        size,
        w,
        h,
        whole,
        3,
        clear,
      ),
    ),
    battleCamera([x, y], [x, y], w, h, whole, clear),
    { ...whole, tilt: whole.tilt + 8 },
  ]);
  const all = views.map((v) => sheetAt(lens(v, w, h)));
  const room = (0.03 * w) / whole.px;
  const s = {
    x0: Math.min(...all.map((v) => v.x0)) - room,
    y0: Math.min(...all.map((v) => v.y0)) - room,
    x1: Math.max(...all.map((v) => v.x1)) + room,
    y1: Math.max(...all.map((v) => v.y1)) + room,
  };
  return { ...s, px: Math.sqrt((UNDER_FRAMES * w * h) / ((s.x1 - s.x0) * (s.y1 - s.y0))) };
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
