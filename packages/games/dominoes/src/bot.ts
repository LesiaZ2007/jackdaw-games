import type { BotLevel, Rng } from '@jackdaw/engine';
import {
  canPlay,
  endsOf,
  fits,
  fivesFor,
  has,
  isDouble,
  lay,
  pips,
  type End,
  type Laid,
  type Tile,
} from './tiles';

export interface BotTable {
  line: Laid[];
  hand: readonly Tile[];
  fives: boolean;
  /** Tiles left in each opponent's hand. */
  rivals: { count: number; lacks: readonly number[] }[];
}

export function choose(t: BotTable, level: BotLevel, rng: Rng): { tile: Tile; end: End } | null {
  const moves = t.hand.flatMap((tile) => fits(t.line, tile).map((end) => ({ tile, end })));
  if (!moves.length) return null;
  if (level === 'easy' || (level === 'normal' && rng.next() < 0.12)) return rng.pick(moves);
  const score = ({ tile, end }: { tile: Tile; end: End }): number => {
    const line = lay(t.line, tile, end, '');
    const rest = t.hand.filter((x) => x !== tile);
    if (!rest.length) return 1000;
    // Shed heavy tiles, and doubles above all: they only fit one number.
    let n = pips(tile) * 0.8 + (isDouble(tile) ? 5 : 0);
    if (t.fives) n += fivesFor(line) * 2.2;
    if (level === 'normal') return n + rng.next();
    const [l, r] = endsOf(line)!;
    const mine = (v: number) => rest.filter((x) => has(x, v)).length;
    // Keep both ends on numbers we still hold, and on as many different ones as possible.
    n += 2.4 * (mine(l) + (l === r ? 0 : mine(r)));
    n += 0.9 * new Set(rest.flat()).size;
    if (!canPlay(line, rest)) n -= 5;
    for (const rival of t.rivals) {
      const stuck = rival.lacks.includes(l) && rival.lacks.includes(r);
      const press = rival.count <= 2 ? 2 : 1;
      if (stuck) n += 6 * press;
      else if (rival.lacks.includes(l) || rival.lacks.includes(r)) n += 1.6 * press;
    }
    // Numbers seen most often are the hardest for anyone else to match.
    const seen = (v: number) =>
      line.filter((x) => x.a === v || x.b === v).length + rest.filter((x) => has(x, v)).length;
    return n + 0.35 * (seen(l) + seen(r)) + rng.next() * 0.1;
  };
  return moves.map((m) => ({ m, n: score(m) })).reduce((a, b) => (b.n > a.n ? b : a)).m;
}
