import { HEIGHT, WIDTH } from './geo';

/*
 * The coastline, only as fine as it can be seen: at a given size, points less than half a pixel
 * apart are one point, and whatever's outside the picture is left out.
 */

export interface Line {
  /** x, y, x, y… in map units */
  at: number[];
  closed: boolean;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
/** The lines of a path of `M`, `l` and `z`. */
export function lines(d: string): Line[] {
  return d
    .split('M')
    .slice(1)
    .map((part) => {
      const n = (part.match(/-?[\d.]+/g) ?? []).map(Number);
      for (let i = 2; i < n.length; i++) n[i]! += n[i - 2]!;
      const xs = n.filter((_, i) => i % 2 === 0);
      const ys = n.filter((_, i) => i % 2 === 1);
      return {
        at: n,
        closed: part.endsWith('z'),
        x0: Math.min(...xs),
        x1: Math.max(...xs),
        y0: Math.min(...ys),
        y1: Math.max(...ys),
      };
    });
}

export interface Part {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export const WORLD: Part = { x0: 0, y0: 0, x1: WIDTH, y1: HEIGHT };

/** Which side of the part a point is past: points past the same one have nothing in it between. */
const past = (p: Part, x: number, y: number) =>
  x < p.x0 ? 1 : x > p.x1 ? 2 : y < p.y0 ? 3 : y > p.y1 ? 4 : 0;

/** A path of what shows in this part of the map at `k` pixels to a map unit. */
export function seen(all: Line[], k: number, part: Part): string {
  const near = 0.5 / k;
  let d = '';
  for (const { at, closed, x0, y0, x1, y1 } of all) {
    if (x1 < part.x0 || x0 > part.x1 || y1 < part.y0 || y0 > part.y1) continue;
    let [x, y] = [at[0]!, at[1]!];
    d += `M${x} ${y}`;
    let side = past(part, x, y);
    const last = at.length - 2;
    for (let i = 2; i <= last; i += 2) {
      const [nx, ny] = [at[i]!, at[i + 1]!];
      const now = past(part, nx, ny);
      if (i < last) {
        if (Math.abs(nx - x) < near && Math.abs(ny - y) < near) continue;
        if (now && now === side && now === past(part, at[i + 2]!, at[i + 3]!)) continue;
      }
      d += `L${nx} ${ny}`;
      [x, y, side] = [nx, ny, now];
    }
    if (closed) d += 'Z';
  }
  return d;
}
