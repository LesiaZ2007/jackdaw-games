import { it, expect } from 'vitest';
import { createRng } from '@jackdaw/engine';
import { deck, sort, shuffle, winning, follow, label } from '.';
it('uses a complete, reproducible deck', () => {
  expect(new Set(deck()).size).toBe(52);
  expect(deck(36)).toHaveLength(36);
  expect(sort(shuffle(createRng(43)))).toEqual(deck());
  expect(shuffle(createRng(1))).toEqual(shuffle(createRng(1)));
  expect(label('Qs')).toBe('Queen of spades');
});
it('keeps lead suit unless trumped', () => {
  const plays = [
    { by: 'Wren', card: '5h' },
    { by: 'Rook', card: 'As' },
  ] as const;
  expect(winning([...plays]).by).toBe('Wren');
  expect(winning([...plays], 's').by).toBe('Rook');
  expect(follow(['Ad', 'Th'], '3h')).toEqual(['Th']);
});
