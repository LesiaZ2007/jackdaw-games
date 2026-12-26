/** Solid shapes made in code: six numbers a corner (where it is, which way it faces). */
export type Shape = Float32Array;
type Spot = readonly [number, number];

const face = (o: number[], corners: number[][], normals: number[][]) => {
  for (const i of [0, 1, 2]) o.push(...corners[i]!, ...normals[i]!);
};

/** A profile (out from the middle, up) turned round the upright axis, bottom to top. */
export function lathe(profile: Spot[], round = 48): Shape {
  const o: number[] = [];
  const sides = profile.slice(1).map(([r, y], i) => {
    const [pr, py] = profile[i]!,
      l = Math.hypot(r - pr, y - py) || 1;
    return [(y - py) / l, -(r - pr) / l] as const;
  });
  // Corners under 40 degrees are rounded over; sharper ones stay sharp.
  const lean = (i: number, end: number) => {
    const own = sides[i]!,
      next = sides[i + (end ? 1 : -1)];
    if (!next || own[0] * next[0] + own[1] * next[1] < 0.77) return own;
    const x = own[0] + next[0],
      y = own[1] + next[1],
      l = Math.hypot(x, y);
    return [x / l, y / l] as const;
  };
  sides.forEach((_, i) => {
    const [r0, y0] = profile[i]!,
      [r1, y1] = profile[i + 1]!,
      n0 = lean(i, 0),
      n1 = lean(i, 1);
    for (let k = 0; k < round; k++) {
      const at = (r: number, y: number, n: readonly [number, number], j: number) => {
        const a = (j / round) * Math.PI * 2,
          c = Math.cos(a),
          s = Math.sin(a);
        return [
          [r * c, y, r * s],
          [n[0] * c, n[1], n[0] * s],
        ];
      };
      const a = at(r0, y0, n0, k),
        b = at(r0, y0, n0, k + 1),
        c = at(r1, y1, n1, k + 1),
        d = at(r1, y1, n1, k);
      if (r0) face(o, [a[0]!, c[0]!, b[0]!], [a[1]!, c[1]!, b[1]!]);
      if (r1) face(o, [a[0]!, d[0]!, c[0]!], [a[1]!, d[1]!, c[1]!]);
    }
  });
  return new Float32Array(o);
}

/** A slab of any outline that bulges outward (seen from above), from `low` up to `high`. */
export function slab(outline: Spot[], low: number, high: number): Shape {
  const o: number[] = [],
    up = [0, 1, 0];
  outline.forEach(([x0, z0], i) => {
    const [x1, z1] = outline[(i + 1) % outline.length]!,
      l = Math.hypot(x1 - x0, z1 - z0) || 1;
    let n = [(z1 - z0) / l, 0, -(x1 - x0) / l];
    if (n[0]! * (x0 + x1) + n[2]! * (z0 + z1) < 0) n = n.map((v) => -v);
    const a = [x0, low, z0],
      b = [x1, low, z1],
      c = [x1, high, z1],
      d = [x0, high, z0];
    face(o, [a, b, c], [n, n, n]);
    face(o, [a, c, d], [n, n, n]);
    face(o, [[0, high, 0], c, d], [up, up, up]);
  });
  return new Float32Array(o);
}

/** A rectangle with its corners rounded off. */
export function rounded(x: number, z: number, r: number, steps = 6): Spot[] {
  const o: Spot[] = [];
  for (const [i, [sx, sz]] of (
    [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ] as const
  ).entries())
    for (let k = 0; k <= steps; k++) {
      const a = ((i + k / steps) * Math.PI) / 2;
      o.push([sx * (x - r) + r * Math.cos(a), sz * (z - r) + r * Math.sin(a)]);
    }
  return o;
}

/** A square frame with its corners mitred: a profile of (half its width, height), from the inside out. */
export function moulding(profile: Spot[]): Shape {
  const o: number[] = [];
  profile.slice(1).forEach(([r1, y1], i) => {
    const [r0, y0] = profile[i]!,
      l = Math.hypot(r1 - r0, y1 - y0) || 1,
      out = (y0 - y1) / l,
      up = (r1 - r0) / l;
    for (const [c, s] of [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ] as const) {
      const at = (r: number, y: number, way: number) => [
          r * c - way * r * s,
          y,
          r * s + way * r * c,
        ],
        n = [out * c, up, out * s];
      face(o, [at(r0, y0, -1), at(r1, y1, -1), at(r1, y1, 1)], [n, n, n]);
      face(o, [at(r0, y0, -1), at(r1, y1, 1), at(r0, y0, 1)], [n, n, n]);
    }
  });
  return new Float32Array(o);
}
