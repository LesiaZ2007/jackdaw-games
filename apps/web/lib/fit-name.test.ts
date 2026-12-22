import { expect, it } from 'vitest';
import { longestWord } from './fit-name';

it('measures the longest word, not the whole name', () => {
  expect(longestWord('Concentration')).toBe(13);
  expect(longestWord('Rock Paper Scissors')).toBe(8);
  expect(longestWord('')).toBe(1);
});
