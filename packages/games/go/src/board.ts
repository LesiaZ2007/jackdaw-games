import { coord, seat, type Board } from '@jackdaw/boards';
export interface Go extends Board {
  n: number;
  komi: number;
  territory: boolean;
  captures: number[];
  passes: number;
  dead: number[];
  agreed: boolean;
  resume: number;
  banned: number[];
  moves: number;
}
export const point = (i: number, n: number) => coord(i, n, n, 'ABCDEFGHJKLMNOPQRST');
export function handicap(n: number, count: number) {
  if (count < 2) return [];
  const a = n === 9 ? 2 : 3,
    b = n - 1 - a,
    c = n >> 1;
  const pairs = [
    [b, a],
    [a, b],
    [b, b],
    [a, a],
    [a, c],
    [b, c],
    [c, a],
    [c, b],
  ];
  return [
    ...pairs.slice(0, count === 3 ? 3 : count - (count % 2)),
    ...(count >= 5 && count % 2 ? [[c, c]] : []),
  ].map(([x, y]) => y! * n + x!);
}
// Nine ternary digits per character. Exact comparison, including the empty opening.
export function key(p: Board) {
  let out = '';
  for (let i = 0; i < p.cells.length; i += 9) {
    let v = 0;
    for (let j = i; j < i + 9; j++) v = v * 3 + (p.cells[j] ?? 0) + 1;
    out += String.fromCharCode(256 + v);
  }
  return out;
}
const grids = new Map<number, number[][]>();
export function grid(n: number) {
  if (!grids.has(n))
    grids.set(
      n,
      Array.from({ length: n * n }, (_, i) =>
        [i - n, i + n, i - 1, i + 1].filter(
          (j) => j >= 0 && j < n * n && Math.abs((i % n) - (j % n)) <= 1,
        ),
      ),
    );
  return grids.get(n)!;
}
export function group(b: number[], i: number, n: number) {
  const g = grid(n),
    stones = new Set([i]),
    edge = new Set<number>();
  for (const k of stones)
    for (const j of g[k]!)
      if (b[j] === b[i]) stones.add(j);
      else edge.add(j);
  const liberties = [...edge].filter((j) => !b[j]);
  return { stones, edge, liberties };
}
export function place(b: number[], i: number, s: number, n: number) {
  if (b[i] !== 0) return null;
  const cells = b.slice();
  cells[i] = s;
  let taken = 0;
  for (const j of grid(n)[i]!) {
    if (cells[j] !== -s) continue;
    const g = group(cells, j, n);
    if (!g.liberties.length)
      for (const k of g.stones) {
        cells[k] = 0;
        taken++;
      }
  }
  const own = group(cells, i, n);
  return own.liberties.length ? { cells, taken, own } : null;
}
// The only newly occupied point of a repeated board identifies the forbidden move.
export function bans(p: Go, keys: string[]) {
  const banned = new Set<number>();
  for (const k of keys) {
    let to = -1,
      possible = true;
    for (let i = 0; i < p.cells.length; i++) {
      const old =
        (Math.floor((k.charCodeAt(Math.floor(i / 9)) - 256) / 3 ** (8 - (i % 9))) % 3) - 1;
      if (old === p.cells[i]) continue;
      if (old === p.turn && p.cells[i] === 0 && to < 0) to = i;
      else if (old !== 0 || p.cells[i] !== -p.turn) {
        possible = false;
        break;
      }
    }
    if (possible && to >= 0 && !banned.has(to)) {
      const q = place(p.cells, to, p.turn, p.n);
      if (q && key({ ...p, cells: q.cells }) === k) banned.add(to);
    }
  }
  return [...banned];
}
export function tally(p: Go) {
  const owners = Array<number>(p.cells.length).fill(0);
  const b = p.cells.slice(),
    seen = new Set<number>(),
    total = [0, p.komi];
  if (p.territory) for (const s of [0, 1]) total[s]! += p.captures[s]!;
  for (const i of p.dead) {
    if (p.territory) total[seat(-b[i]!)]!++;
    b[i] = 0;
  }
  b.forEach((v, i) => {
    if (v) {
      if (!p.territory) total[seat(v)]!++;
      return;
    }
    if (seen.has(i)) return;
    const g = group(b, i, p.n);
    for (const j of g.stones) seen.add(j);
    const borders = new Set([...g.edge].map((j) => b[j]!));
    if (borders.size === 1) {
      const owner = [...borders][0]!;
      total[seat(owner)]! += g.stones.size;
      for (const j of g.stones) owners[j] = owner;
    }
  });
  return { total, owners };
}
export function score(p: Go) {
  return tally(p).total;
}
