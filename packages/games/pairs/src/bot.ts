import { botSlips, type BotLevel, type Rng } from '@jackdaw/engine';
import type { PairsView } from './rules';

// The room parses bot actions in process. A phone sending JSON can't construct this instance.
export class Recall {
  constructor(
    readonly ply: number,
    readonly level: BotLevel,
  ) {}
}
export type Memory = { at: number; face: number }[];

export function choose(v: PairsView, shown: Memory, level: BotLevel, rng: Rng) {
  const open = v.cards.flatMap((card, i) => (card === 'down' ? [i] : []));
  const remembered = shown
    .slice(-{ easy: 3, normal: 8, hard: 18 }[level])
    .filter((c) => open.includes(c.at));
  const first = v.cards.find((c) => typeof c === 'number');
  if (!botSlips(level, rng)) {
    const match = remembered.find((c) =>
      first === undefined
        ? remembered.some((b) => b.at !== c.at && b.face === c.face)
        : c.face === first,
    );
    if (match) return match.at;
    const fresh = open.filter((at) => !remembered.some((c) => c.at === at));
    if (fresh.length) return rng.pick(fresh);
  }
  return rng.pick(open);
}
