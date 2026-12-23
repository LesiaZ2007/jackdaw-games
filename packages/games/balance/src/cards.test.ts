import { describe, expect, it } from 'vitest';
import { DESC_CARDS, THING_CARDS } from './cards';

const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\b(a|an|the)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();

describe('On Balance card decks', () => {
  it('contains 160 unique describing cards, each with two short synonyms', () => {
    expect(DESC_CARDS.length).toBe(160);
    const seen = new Set<string>();
    for (const c of DESC_CARDS) {
      expect(c.word.trim().length).toBeGreaterThan(0);
      expect(c.syn.length).toBe(2);
      expect(c.syn[0].trim().length).toBeGreaterThan(0);
      expect(c.syn[1].trim().length).toBeGreaterThan(0);
      expect(c.tags.length).toBeGreaterThanOrEqual(1);
      const key = normalize(c.word);
      expect(seen.has(key), `Duplicate desc: ${c.word}`).toBe(false);
      seen.add(key);
    }
  });

  it('contains 520 unique thing cards, all at most 38 characters', () => {
    expect(THING_CARDS.length).toBe(520);
    const seen = new Set<string>();
    for (const c of THING_CARDS) {
      expect(c.text.trim().length, `Empty thing ${c.id}`).toBeGreaterThan(0);
      expect(c.text.length, `Too long: "${c.text}" (${c.text.length})`).toBeLessThanOrEqual(38);
      expect(c.tags.length).toBeGreaterThanOrEqual(1);
      const key = normalize(c.text);
      expect(seen.has(key), `Duplicate/near-dup thing: "${c.text}"`).toBe(false);
      seen.add(key);
    }
  });
});
