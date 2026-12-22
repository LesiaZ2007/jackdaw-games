import type { BotLevel, Rng } from '@jackdaw/engine';
import { openBoxes, UPPER, worth, type Box, type Card } from './score';

/** What a box usually brings in: filling one with less than this is a loss, with more a gain. */
const PAR: Record<Box, number> = {
  ones: 2.1,
  twos: 5.3,
  threes: 8.6,
  fours: 12.2,
  fives: 15.7,
  sixes: 19.2,
  three: 21.7,
  four: 13.1,
  house: 22.6,
  small: 29.5,
  large: 32.7,
  yacht: 16.9,
  chance: 22,
};

/** How good it is to put these dice in this box now. */
function gain(box: Box, dice: number[]): number {
  const points = worth(box, dice);
  const face = UPPER.indexOf(box) + 1;
  // The top half pulls toward its bonus: three of each gets there.
  return points - PAR[box] + (face ? (points - 3 * face) * 0.45 : 0);
}

export function bestBox(card: Card, dice: number[]): { box: Box; gain: number } {
  return openBoxes(card)
    .map((box) => ({ box, gain: gain(box, dice) }))
    .reduce((a, b) => (b.gain > a.gain ? b : a));
}

/** Every set of `n` dice in order, with how many ways it can fall. */
const sets: { dice: number[]; ways: number }[][] = [];
function rolls(n: number) {
  if (sets[n]) return sets[n];
  const out = new Map<string, { dice: number[]; ways: number }>();
  const go = (dice: number[]) => {
    if (dice.length === n) {
      const sorted = [...dice].sort();
      const key = sorted.join('');
      const had = out.get(key);
      if (had) had.ways++;
      else out.set(key, { dice: sorted, ways: 1 });
      return;
    }
    for (let f = 1; f <= 6; f++) go([...dice, f]);
  };
  go([]);
  return (sets[n] = [...out.values()]);
}

/** Every different handful to keep from these dice. */
function keeps(dice: number[]): number[][] {
  const out = new Map<string, number[]>();
  for (let m = 0; m < 32; m++) {
    const kept = dice.filter((_, i) => m & (1 << i)).sort();
    out.set(kept.join(''), kept);
  }
  return [...out.values()];
}

/**
 * The best dice to keep with this many rolls left, by working out every way they can fall.
 * Null when the dice are better scored as they are.
 */
export function bestKeep(card: Card, dice: number[], left: number): number[] | null {
  const seen = new Map<string, number>();
  const value = (d: number[], rollsLeft: number): number => {
    const key = `${rollsLeft}${[...d].sort().join('')}`;
    const known = seen.get(key);
    if (known !== undefined) return known;
    let best = bestBox(card, d).gain;
    if (rollsLeft) for (const k of keeps(d)) best = Math.max(best, after(k, rollsLeft - 1));
    seen.set(key, best);
    return best;
  };
  const hopes = new Map<string, number>();
  const after = (kept: number[], rollsLeft: number): number => {
    const key = `${rollsLeft}${kept.join('')}`;
    const known = hopes.get(key);
    if (known !== undefined) return known;
    let sum = 0;
    let ways = 0;
    for (const r of rolls(5 - kept.length)) {
      sum += r.ways * value([...kept, ...r.dice], rollsLeft);
      ways += r.ways;
    }
    hopes.set(key, sum / ways);
    return sum / ways;
  };
  let best: number[] | null = null;
  let most = bestBox(card, dice).gain;
  for (const k of keeps(dice)) {
    if (k.length === 5) continue;
    const v = after(k, left - 1);
    if (v > most + 1e-9) {
      most = v;
      best = k;
    }
  }
  return best;
}

/** What a beginner keeps: the most of a kind, or a run that's nearly there. */
function plainKeep(card: Card, dice: number[], rng: Rng): number[] | null {
  if (bestBox(card, dice).gain > 2 || new Set(dice).size === 1) return null;
  const faces = [...new Set(dice)].sort();
  const straight = card.small === undefined || card.large === undefined;
  if (straight && faces.length === 4 && rng.next() < 0.5) return faces;
  const most = faces.reduce((a, b) =>
    dice.filter((d) => d === b).length >= dice.filter((d) => d === a).length ? b : a,
  );
  return dice.filter((d) => d === most);
}

/** The places to keep for the next roll, or a box to fill. */
export function decide(
  card: Card,
  dice: number[],
  left: number,
  level: BotLevel,
  rng: Rng,
): { keep: number[] } | { box: Box } {
  const kept =
    left === 0
      ? null
      : level === 'easy'
        ? plainKeep(card, dice, rng)
        : // Looking one roll ahead is what a good player does by eye; the best look two.
          bestKeep(card, dice, level === 'hard' ? left : 1);
  if (!kept) return { box: bestBox(card, dice).box };
  const pool = [...kept];
  const keep: number[] = [];
  dice.forEach((d, i) => {
    const at = pool.indexOf(d);
    if (at < 0) return;
    pool.splice(at, 1);
    keep.push(i);
  });
  return { keep };
}
