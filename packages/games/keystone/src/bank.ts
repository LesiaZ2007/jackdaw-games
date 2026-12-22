import { DATA } from '#bank';

export interface Puzzle {
  /** Seven different letters, the keystone first. */
  letters: string;
  /** The words most people know, which the goal is counted from. */
  common: string[];
  /** Everything else that counts. */
  rare: string[];
}

let all: Puzzle[] | null = null;

/** Server only: a browser gets an empty list. */
export function puzzles(): Puzzle[] {
  all ??= DATA.split('\n')
    .filter(Boolean)
    .map((line) => {
      const [letters, common, rare] = line.split('|') as [string, string, string];
      return { letters, common: common.split(' '), rare: rare.split(' ').filter(Boolean) };
    });
  return all;
}
