import type { Rng } from '@jackdaw/engine';
export const cells = Array.from({ length: 121 }, (_, i) => i);
export const center = 60;
export const row = (i: number) => Math.floor(i / 11);
export const col = (i: number) => i % 11;
export const edge = (i: number) => row(i) === 0 || row(i) === 10 || !col(i) || col(i) === 10;
export const x = (i: number) => col(i) + 0.5 + (row(i) % 2) / 2;
export const y = (i: number) => 0.58 + (row(i) * Math.sqrt(3)) / 2;
export const neighbors = cells.map((i) =>
  cells.filter(
    (j) =>
      j !== i &&
      Math.abs(row(i) - row(j)) <= 1 &&
      Math.abs(x(i) - x(j)) <= (row(i) === row(j) ? 1 : 0.5),
  ),
);

// Start from every open exit. All predecessors in one layer are counted before the next expands.
export function paths(walls: number[]) {
  const blocked = new Set(walls);
  const queue = cells.filter((i) => edge(i) && !blocked.has(i));
  const distance = cells.map(() => Infinity),
    ways = cells.map(() => 0);
  for (const i of queue) {
    distance[i] = 0;
    ways[i] = 1;
  }
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head]!;
    const d = distance[i]! + 1;
    for (const j of neighbors[i]!) {
      if (blocked.has(j)) continue;
      if (distance[j] === Infinity) {
        distance[j] = d;
        queue.push(j);
      }
      if (distance[j] === d) ways[j] = ways[j]! + ways[i]!;
    }
  }
  return { distance, ways };
}
export function scatter(rng: Rng) {
  const choices = cells.filter((i) => i !== center);
  for (let tries = 0; tries < 12; tries++) {
    const walls = rng.shuffle(choices).slice(0, 24);
    const map = paths(walls);
    if (neighbors[center]!.filter((i) => map.distance[i] === 4).length >= 2) return walls;
  }
  return rng.shuffle(choices.filter((i) => col(i) !== 5 && row(i) !== 5)).slice(0, 24);
}
