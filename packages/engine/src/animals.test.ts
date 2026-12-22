import { describe, expect, it } from 'vitest';
import { ANIMALS, animalOf, heraldryOf } from './animals';
import { MAX_PLAYERS } from './protocol';

describe('animals', () => {
  it('has one for every seat', () => {
    expect(new Set(ANIMALS).size).toBe(MAX_PLAYERS);
  });
  it('gives each its own crest in Avalon', () => {
    expect(new Set(ANIMALS.map(heraldryOf)).size).toBe(ANIMALS.length);
  });
  it('turns an old crest into an animal, and leaves animals alone', () => {
    expect(animalOf('helm')).toBe('otter');
    expect(animalOf('owl')).toBe('tiger');
    for (const a of ANIMALS) expect(animalOf(a)).toBe(a);
    expect(animalOf('jackdaw')).toBeNull();
  });
});
