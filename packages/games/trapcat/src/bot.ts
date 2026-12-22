import { botChoose, type BotLevel, type Rng } from '@jackdaw/engine';
import { neighbors, paths, cells } from './garden';

export function step(cat: number, walls: number[], level: BotLevel, rng: Rng) {
  const { distance, ways } = paths(walls);
  const legal = neighbors[cat]!.filter((i) => !walls.includes(i));
  if (level === 'easy' && rng.next() < 0.38) return rng.pick(legal);
  const shortest = legal.filter((i) => distance[i] === distance[cat]! - 1);
  const best = Math.max(...shortest.map((i) => ways[i]!));
  return rng.pick(level === 'hard' ? shortest.filter((i) => ways[i] === best) : shortest);
}

export function block(cat: number, walls: number[], level: BotLevel, rng: Rng) {
  const open = cells.filter((i) => i !== cat && !walls.includes(i));
  const { distance } = paths(walls);
  const near = neighbors[cat]!.filter((i) => open.includes(i));
  if (level === 'easy') return rng.pick(rng.next() < 0.5 ? open : near);
  if (level === 'normal') return botChoose(rng.shuffle(near), (i) => -distance[i]!, level, rng);
  // Consider cutting off any square along a shortest route, even a distant bottleneck.
  const cuts = new Set([cat]);
  for (const i of cuts)
    for (const j of neighbors[i]!) if (distance[j] === distance[i]! - 1) cuts.add(j);
  cuts.delete(cat);
  return rng
    .shuffle([...cuts])
    .map((i) => {
      const map = paths([...walls, i]);
      return { i, d: map.distance[cat]!, ways: map.ways[cat]! };
    })
    .sort((a, b) => b.d - a.d || a.ways - b.ways)[0]!.i;
}
