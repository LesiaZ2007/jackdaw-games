export function count({ cells }: { cells: number[] }): [number, number] {
  let b = 0,
    w = 0;
  for (const v of cells)
    if (v === 1) b++;
    else if (v === -1) w++;
  return [b, w];
}
const rays = Array.from({ length: 64 }, (_, i) =>
  [-9, -8, -7, -1, 1, 7, 8, 9].map((d) => {
    const ray: number[] = [];
    for (let j = i + d; j >= 0 && j < 64 && Math.abs((j % 8) - ((j - d) % 8)) <= 1; j += d)
      ray.push(j);
    return ray;
  }),
);
interface Disc {
  to: number;
  flips: number[];
}
export function moves(cells: number[], side: number) {
  const ms: Disc[] = [];
  for (let i = 0; i < 64; i++) {
    if (cells[i]) continue;
    const flips: number[] = [];
    for (const ray of rays[i]!) {
      let n = 0;
      while (n < ray.length && cells[ray[n]!] === -side) n++;
      if (n && n < ray.length && cells[ray[n]!] === side)
        for (let k = 0; k < n; k++) flips.push(ray[k]!);
    }
    if (flips.length) ms.push({ to: i, flips });
  }
  return ms;
}
export function place(cells: number[], s: number, m: Disc) {
  const b = cells.slice();
  b[m.to] = s;
  for (const i of m.flips) b[i] = s;
  return b;
}
