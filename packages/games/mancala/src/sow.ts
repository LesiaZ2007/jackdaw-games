/**
 * The tray: pits 0–5 and store 6 are side +1's, pits 7–12 and store 13 are side −1's. Seeds go
 * round in that order, skipping the other side's store.
 */
export const PITS = 6;
export const storeOf = (side: number) => (side === 1 ? 6 : 13);
export const pitsOf = (side: number) => (side === 1 ? [0, 1, 2, 3, 4, 5] : [7, 8, 9, 10, 11, 12]);
const across = (pit: number) => 12 - pit;

export function options(cells: number[], side: number) {
  return pitsOf(side).filter((i) => cells[i]);
}

export interface Sown {
  cells: number[];
  /** Where each seed fell, in order. */
  path: number[];
  /** Seeds captured, the last one sown included. */
  took: number;
  /** The last seed landed in this side's store, so it moves again. */
  again: boolean;
  over: boolean;
}

export function sow(before: number[], side: number, from: number): Sown {
  const cells = before.slice(),
    path: number[] = [];
  let hand = cells[from]!,
    at = from;
  cells[from] = 0;
  while (hand) {
    at = (at + 1) % 14;
    if (at === storeOf(-side)) continue;
    cells[at]!++;
    path.push(at);
    hand--;
  }
  let took = 0;
  const mine = pitsOf(side).includes(at);
  if (mine && cells[at] === 1 && cells[across(at)]) {
    took = cells[across(at)]! + 1;
    cells[at] = cells[across(at)] = 0;
    cells[storeOf(side)]! += took;
  }
  // A side that runs out ends the game, and the other keeps what is left in its pits.
  const over = [1, -1].some((s) => !options(cells, s).length);
  if (over)
    for (const s of [1, -1])
      for (const i of pitsOf(s)) {
        cells[storeOf(s)]! += cells[i]!;
        cells[i] = 0;
      }
  return { cells, path, took, again: at === storeOf(side) && !over, over };
}
