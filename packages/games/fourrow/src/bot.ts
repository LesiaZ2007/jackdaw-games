import { deepen, type Action } from '@jackdaw/boards';
import type { BotLevel, Rng } from '@jackdaw/engine';
import type { Rack } from './rules';

// Each column has a spare high bit. A shifted run cannot wrap to the next column.
export function choose(p: Rack, level: BotLevel, rng: Rng): Action {
  const { w, h, target } = p,
    stride = h + 1;
  const shifts = [1n, BigInt(stride), BigInt(stride - 1), BigInt(stride + 1)].map((d) => ({
    d,
    double: 2n * d,
    quad: 4n * d,
  }));
  const order = Array.from({ length: w }, (_, i) => i).sort(
    (a, b) => Math.abs(a - w / 2 + 0.5) - Math.abs(b - w / 2 + 0.5),
  );
  const bottom = order.map((x) => 1n << BigInt(stride * x)),
    mask = bottom.map((bit) => bit * ((1n << BigInt(h)) - 1n));
  let us = 0n,
    them = 0n;
  p.cells.forEach((v, i) => {
    const bit = 1n << BigInt((i % w) * stride + h - 1 - Math.floor(i / w));
    if (v === p.turn) us |= bit;
    if (v === -p.turn) them |= bit;
  });
  function win(a: bigint) {
    for (const { d, double, quad } of shifts) {
      const two = a & (a >> d),
        four = two & (two >> double);
      if (target === 4 ? four : four & (a >> quad)) return true;
    }
    return false;
  }
  const drop = (all: bigint, i: number) => (all + bottom[i]!) & mask[i]!;
  const choices = order.map((x, i) => ({ x, i, bit: drop(us | them, i) })).filter((m) => m.bit);
  const play = (to: number): Action => ({ type: 'move', to });
  if (level === 'easy' || (level === 'normal' && rng.next() < 0.12))
    return play(rng.pick(choices).x);
  for (const side of [us, them]) {
    const must = choices.find((m) => win(side | m.bit));
    if (must) return play(must.x);
  }
  const viable = choices.filter((m) => {
    const next = drop(us | them | m.bit, m.i);
    return !next || !win(them | next);
  });
  const roots = viable.length ? viable : choices;
  const best = deepen(
    roots[0]!,
    level === 'hard' ? 11 : 4,
    level === 'hard' ? 3300 : 950,
    (depth, tick, previous) => {
      function search(a: bigint, b: bigint, d: number, alpha: number, beta: number): number {
        tick();
        let best = -Infinity,
          threats = 0,
          block = 0n;
        const all = a | b;
        for (let i = 0; i < w; i++) {
          const bit = drop(all, i);
          if (!bit) continue;
          if (win(a | bit)) return 10000 + d;
          if (win(b | bit)) {
            block = bit;
            threats++;
          }
        }
        if (threats > 1) return -9999 - d;
        if (!d) {
          let score = 0;
          for (let i = 0; i < w; i++) {
            const v = w - i;
            let u = a & mask[i]!,
              t = b & mask[i]!;
            while (u) {
              u &= u - 1n;
              score += v;
            }
            while (t) {
              t &= t - 1n;
              score -= v;
            }
          }
          return score;
        }
        for (let i = 0; i < w; i++) {
          const bit = drop(all, i);
          if (!bit || (block && block !== bit)) continue;
          best = Math.max(best, -search(b, a | bit, d - 1, -beta, -alpha));
          alpha = Math.max(alpha, best);
          if (alpha >= beta) break;
        }
        return best === -Infinity ? 0 : best;
      }
      let high = -Infinity,
        choice = previous;
      for (const m of [previous, ...roots.filter((m) => m !== previous)]) {
        const score = -search(them, us | m.bit, depth - 1, -Infinity, -high);
        if (score > high) {
          high = score;
          choice = m;
        }
      }
      return choice;
    },
  );
  return play(best.x);
}
