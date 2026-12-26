import type { Layout } from '../../geometry';

/** The coast: closed loops round every piece of land, pushed out and roughened for the cliffs,
 * the beach and the shallows. */

export interface Spot2 {
  x: number;
  z: number;
}

/** A small repeatable number source, so a coast is drawn the same way every time. */
export function scatter(seed: number): () => number {
  let s = (seed * 16807 + 11) % 2147483647;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Loops round the land, clockwise (a lake's runs the other way). */
export function coastOf(L: Layout, land: (tile: number) => boolean): Spot2[][] {
  const sides = new Set<string>();
  L.tiles.forEach((t, i) => {
    if (!land(i)) return;
    for (let k = 0; k < 6; k++) sides.add(`${t.corners[k]}>${t.corners[(k + 1) % 6]}`);
  });
  const from = new Map<string, string>();
  for (const key of sides) {
    const [a, b] = key.split('>') as [string, string];
    if (!sides.has(`${b}>${a}`)) from.set(a, b);
  }
  const loops: Spot2[][] = [];
  while (from.size) {
    const loop: Spot2[] = [];
    let at: string | undefined = from.keys().next().value;
    while (at !== undefined && from.has(at)) {
      const c = L.corners[at]!;
      loop.push({ x: c.x, z: c.y });
      const to: string = from.get(at)!;
      from.delete(at);
      at = to;
    }
    loops.push(loop);
  }
  return loops;
}

/** The loop pushed out to sea by d. */
export function pushed(loop: readonly Spot2[], d: number): Spot2[] {
  const n = loop.length;
  const out = (a: Spot2, b: Spot2) => {
    const x = b.x - a.x;
    const z = b.z - a.z;
    const l = Math.hypot(x, z) || 1;
    return { x: z / l, z: -x / l };
  };
  return loop.map((p, i) => {
    const m = out(loop[(i + n - 1) % n]!, p);
    const q = out(p, loop[(i + 1) % n]!);
    const k = d / (1 + m.x * q.x + m.z * q.z);
    return { x: p.x + (m.x + q.x) * k, z: p.z + (m.z + q.z) * k };
  });
}

/** Each side cut in n, every cut nudged by up to `by`: a hand-cut edge. */
export function rough(loop: readonly Spot2[], n: number, by: number, seed: number): Spot2[] {
  const r = scatter(seed);
  const nudge = () => (r() * 2 - 1) * by;
  return loop.flatMap((p, i) => {
    const q = loop[(i + 1) % loop.length]!;
    return Array.from({ length: n }, (_, k) => ({
      x: p.x + ((q.x - p.x) * k) / n + nudge(),
      z: p.z + ((q.z - p.z) * k) / n + nudge(),
    }));
  });
}
