import { describe, expect, it } from 'vitest';
import { ANIMALS, animalOf, heraldryOf } from './animals';
import { MAX_PLAYERS } from './protocol';

describe('animals', () => {
  it('has one for every seat', () => {
    expect(new Set(ANIMALS).size).toBe(ANIMALS.length);
    expect(ANIMALS.length).toBeGreaterThanOrEqual(MAX_PLAYERS);
  });
  it('gives everyone at a default table their own crest in Avalon', () => {
    const table = ANIMALS.slice(0, MAX_PLAYERS);
    expect(new Set(table.map(heraldryOf)).size).toBe(MAX_PLAYERS);
  });
  it('turns an old crest into an animal, and leaves animals alone', () => {
    expect(animalOf('helm')).toBe('otter');
    expect(animalOf('raven')).toBe('tiger');
    expect(animalOf('owl')).toBe('owl');
    for (const a of ANIMALS) expect(animalOf(a)).toBe(a);
    expect(animalOf('dodo')).toBeNull();
  });
});
