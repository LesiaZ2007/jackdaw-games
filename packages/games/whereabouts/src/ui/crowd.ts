/*
 * Room for everything on the last map: pins that landed together are moved apart just enough to
 * tell them apart, and each place's name goes on whichever side of it is freest.
 */

export interface Disc {
  x: number;
  y: number;
  r: number;
}

/** Moves discs off each other and off the ones that stay put, staying inside the picture. */
export function apart<T extends Disc>(pins: T[], fixed: Disc[], w: number, h: number): T[] {
  const out = pins.map((p) => ({ ...p }));
  for (let round = 0; round < 80; round++) {
    let moved = false;
    out.forEach((a, i) => {
      [...out.slice(0, i), ...fixed].forEach((b, j) => {
        const loose = j < i;
        const far = a.r + b.r;
        const [dx, dy] = [a.x - b.x, a.y - b.y];
        const d = Math.hypot(dx, dy);
        if (d >= far - 0.5) return;
        moved = true;
        // Right on top of each other: each goes its own way.
        const turn = i * 2.4;
        const [ux, uy] = d > 0.01 ? [dx / d, dy / d] : [Math.cos(turn), Math.sin(turn)];
        const by = (far - d) * (loose ? 0.5 : 1);
        a.x += ux * by;
        a.y += uy * by;
        if (loose) {
          b.x -= ux * by;
          b.y -= uy * by;
        }
      });
      a.x = Math.max(a.r, Math.min(w - a.r, a.x));
      a.y = Math.max(a.r, Math.min(h - a.r, a.y));
    });
    if (!moved) break;
  }
  return out;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
const shared = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** How far a box stands from a point. */
const gap = (b: Box, p: { x: number; y: number }) =>
  Math.hypot(Math.max(b.x - p.x, 0, p.x - b.x - b.w), Math.max(b.y - p.y, 0, p.y - b.y - b.h));

/** Where a name can stand by its mark: square on to it first, then slid along, then cornerwise. */
const SIDES = [0, 0.5, -0.5, 1, -1].flatMap((slid) => [
  [1, slid],
  [-1, slid],
  [slid, -1],
  [slid, 1],
]) as [number, number][];

/**
 * A box for each name beside its mark, clear of the pins and of each other where it can be, and
 * never so near another mark that it reads as that one's name.
 */
export function letter(
  marks: (Disc & { w: number; h: number })[],
  pins: Disc[],
  w: number,
  h: number,
): Box[] {
  const taken: Box[] = [...pins, ...marks].map(({ x, y, r }) => ({
    x: x - r,
    y: y - r,
    w: 2 * r,
    h: 2 * r,
  }));
  return marks.map((m) => {
    let best: Box | null = null;
    let least = Infinity;
    for (const out of [4, 15, 26, 52])
      for (const [ax, ay] of SIDES) {
        const box = {
          x: m.x + ax * (m.r + out) - ((1 - ax) / 2) * m.w,
          y: m.y + ay * (m.r + out) - ((1 - ay) / 2) * m.h,
          w: m.w,
          h: m.h,
        };
        const gone = m.w * m.h - shared(box, { x: 8, y: 8, w: w - 16, h: h - 16 });
        const own = gap(box, m) + 3;
        const wrong = marks.some((o) => o !== m && gap(box, o) < own) ? m.w * m.h : 0;
        const cost = taken.reduce((sum, t) => sum + shared(box, t), gone * 4 + wrong) + out;
        if (cost < least) [least, best] = [cost, box];
      }
    taken.push(best!);
    return best!;
  });
}
