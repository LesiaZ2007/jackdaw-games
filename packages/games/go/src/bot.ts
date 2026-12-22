import type { BotLevel, Rng } from '@jackdaw/engine';
import type { Action } from '@jackdaw/boards';
import { grid, group, place, type Go } from './board';

// Rank captures, escapes from atari, liberties and pressure. Short local replies on nine lines.
export function choose(p: Go, level: BotLevel, rng: Rng): Action {
  if (p.passes === 2) {
    // Dispute a generous death claim. Changing the marks clears both signatures.
    const disputed = p.dead.find(
      (i) => p.cells[i] === p.turn && group(p.cells, i, p.n).liberties.length >= 3,
    );
    return disputed === undefined ? { type: 'agree' } : { type: 'move', to: disputed };
  }
  const { cells: b, turn: s, n } = p,
    g = grid(n),
    save = new Map<number, number>(),
    seen = new Set<number>();
  b.forEach((v, i) => {
    if (v !== s || seen.has(i)) return;
    const chain = group(b, i, n);
    for (const j of chain.stones) seen.add(j);
    if (chain.liberties.length === 1) save.set(chain.liberties[0]!, chain.stones.size);
  });
  // Small settled regions. Another stone in your own only fills it, and one in theirs is lost.
  const settled = new Set<number>(),
    walked = new Set<number>();
  b.forEach((v, i) => {
    if (v || walked.has(i)) return;
    const region = [i],
      borders = new Set<number>();
    walked.add(i);
    for (const j of region)
      for (const k of g[j]!) {
        if (b[k]) borders.add(b[k]!);
        else if (!walked.has(k)) {
          walked.add(k);
          region.push(k);
        }
      }
    if (borders.size === 1 && region.length < (n * n) / 5) for (const j of region) settled.add(j);
  });
  const options = b.flatMap((v, i) => {
    if (v || p.banned.includes(i)) return [];
    const near = g[i]!;
    if (near.every((j) => b[j] === s)) return [];
    const q = place(b, i, s, n);
    if (!q) return [];
    const air = q.own.liberties.length;
    const x = i % n,
      y = Math.floor(i / n),
      edge = Math.min(x, y, n - 1 - x, n - 1 - y);
    const pressure = near.filter((j) => b[j] === -s).length;
    const atari = near.some(
      (j) => q.cells[j] === -s && group(q.cells, j, n).liberties.length === 1,
    );
    const value =
      q.taken * 48 +
      (air > 1 ? (save.get(i) ?? 0) * 35 : 0) +
      (atari ? 11 : 0) +
      pressure * 3 +
      Math.min(5, air) * 2 -
      (air === 1 ? 22 : 0) -
      (settled.has(i) ? 45 : 0) +
      Math.min(edge, 2) * 3 +
      rng.next() * (level === 'normal' ? 10 : 4);
    return [{ i, q, value }];
  });
  if (!options.length) return { type: 'pass' };
  options.sort((a, b) => b.value - a.value);
  if (p.passes && options[0]!.value < 28 && p.moves > n * n * 0.45) return { type: 'pass' };
  if (level === 'easy') {
    const worth = options.filter((o) => o.value > 0);
    return worth.length ? { type: 'move', to: rng.pick(worth).i } : { type: 'pass' };
  }
  if (level === 'hard' && n === 9) {
    const until = performance.now() + 14;
    for (const opt of options.slice(0, 6)) {
      if (performance.now() > until) break;
      let loss = 0;
      for (const j of opt.q.own.liberties.slice(0, 8)) {
        const reply = place(opt.q.cells, j, -s, n);
        if (reply)
          loss = Math.max(loss, reply.taken * 45 + Math.min(5, reply.own.liberties.length));
      }
      opt.value -= loss;
    }
    options.sort((a, b) => b.value - a.value);
  }
  return options[0]!.value < 0 ? { type: 'pass' } : { type: 'move', to: options[0]!.i };
}
