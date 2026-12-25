import { GRID, type Dir } from '../fleet';

/** Two seas on one table: 0 is yours (near, or on the left), 1 is theirs (far, or on the right). */
export type Side = 0 | 1;

/** Squares across the frame, the point it looks at, and how far it leans from straight down. */
export interface Cam {
  x: number;
  y: number;
  span: number;
  tilt: number;
}

export interface Frame {
  w: number;
  h: number;
  /** Both seas side by side. Otherwise one lies behind the other and the view travels. */
  wide: boolean;
}

export const isWide = (w: number, h: number) => w > h * 1.25;

/** World x runs right, y toward you, z up. Returns screen x, screen y, and pixels to a square. */
export function project(cam: Cam, f: Frame, x: number, y: number, z = 0): [number, number, number] {
  return lens(cam, f)(x, y, z);
}

export type Lens = (x: number, y: number, z?: number) => [number, number, number];

/** `project` for one view, for drawing thousands of points through it. */
export function lens({ x: cx, y: cy, span, tilt }: Cam, { w, h }: Frame): Lens {
  const far = span * 2.1;
  const s = Math.sin(tilt);
  const c = Math.cos(tilt);
  const scale = (far * w) / span;
  return (x, y, z = 0) => {
    const dy = y - cy;
    const k = scale / (far - dy * s - z * c);
    return [w / 2 + (x - cx) * k, h / 2 + (dy * c - z * s) * k, k];
  };
}

/** The point on the water under a point on the screen. */
export function unproject(cam: Cam, f: Frame, px: number, py: number): [number, number] {
  const k = f.w / cam.span;
  const far = cam.span * 2.1;
  const s = Math.sin(cam.tilt);
  const c = Math.cos(cam.tilt);
  const v = (py - f.h / 2) / k;
  const dy = (v * far) / (c * far + v * s);
  return [cam.x + (px - f.w / 2) / ((far / (far - dy * s)) * k), cam.y + dy];
}

/** The top left corner of a sea. */
export function corner(f: Frame, side: Side): [number, number] {
  if (f.wide) return [side ? 1.15 : -11.15, -5];
  return [-5, side ? -11.6 : 0];
}

export function centre(f: Frame, side: Side, cell: number): [number, number] {
  const [x, y] = corner(f, side);
  return [x + (cell % GRID) + 0.5, y + Math.floor(cell / GRID) + 0.5];
}

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

/** A whole sea laid nearly flat across a phone, to aim or to lay ships on. Wide frames show both. */
export function flat(f: Frame, side: Side): Cam {
  if (f.wide) return over(f, side);
  const span = Math.max(11.75, (12.1 * f.w) / f.h);
  const tall = (span * f.h) / f.w;
  // Spare height goes to the other sea: under theirs lies yours, and over yours lies theirs.
  const y = side ? Math.max(4.95, tall / 2 - 1.05) : 4.95;
  return { x: 0, y: corner(f, side)[1] + y, span, tilt: 0.14 };
}

/** A sea seen at a lean, drawn toward one square when something happens there. */
export function over(f: Frame, side: Side, near?: number, zoom = 1): Cam {
  const spot = near === undefined ? null : centre(f, side, near);
  const { w, h } = f;
  if (f.wide) {
    return {
      x: spot ? spot[0] * 0.42 : 0,
      y: spot ? spot[1] * 0.3 : 0.4,
      span: Math.max(25.4, (12.2 * w) / h) * zoom,
      tilt: 0.5,
    };
  }
  const middle =
    corner(f, side)[1] +
    5 +
    (side ? clamp((h / w) * 1.5 - 0.6, 0, 2.2) : -clamp((h / w) * 1.3 - 0.6, 0, 1.6));
  return {
    x: spot ? spot[0] * 0.5 : 0,
    y: spot ? (middle + spot[1]) / 2 : middle,
    span: Math.max(12.8, (11.6 * w) / h) * zoom,
    tilt: side ? 0.36 : 0.46,
  };
}

/** Both seas from your own guns, while a shell is on its way across. */
export function across(f: Frame): Cam {
  if (f.wide) return over(f, 0);
  const from = corner(f, 0)[1] + 5;
  const to = corner(f, 1)[1] + 5;
  return {
    x: 0,
    y: from + (to - from) * 0.42,
    span: Math.max(12.5, (20 * f.w) / f.h),
    tilt: 0.62,
  };
}

/** The bow square for a ship held at `held` squares along its length over a spot, kept on the sea. */
export function bowAt(spot: [number, number], dir: Dir, len: number, held: number): number {
  const along = (n: number) => clamp(Math.floor(n - held), 0, GRID - len);
  const still = (n: number) => clamp(Math.floor(n), 0, GRID - 1);
  const col = dir === 'h' ? along(spot[0]) : still(spot[0]);
  const row = dir === 'v' ? along(spot[1]) : still(spot[1]);
  return row * GRID + col;
}
