import { describe, expect, it } from 'vitest';
import { catalog } from './catalog';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { boxes, CAPTIONS, SHELVES } from './games-lite';

describe('the home page’s light list of games', () => {
  it('lists the same games as the full catalog, in the same order', () => {
    expect(boxes.map((b) => b.meta.id)).toEqual(catalog.map((e) => e.meta.id));
  });

  it('prints each box exactly as the full catalog does', () => {
    for (const entry of catalog) {
      const box = boxes.find((b) => b.meta.id === entry.meta.id);
      expect(box?.art, entry.meta.id).toEqual(entry.art);
      expect(box?.meta, entry.meta.id).toEqual(entry.meta);
    }
  });

  it('has a printed cover, in both sizes, and a caption for every game', () => {
    for (const { meta, art } of boxes) {
      expect(CAPTIONS[meta.id], meta.id).toBeDefined();
      for (const size of ['', '-small'])
        expect(
          existsSync(path.join(import.meta.dirname, '../public', `${art.cover}${size}.webp`)),
          meta.id + size,
        ).toBe(true);
    }
  });

  it('puts every game on a shelf, and fills each shelf’s first row', () => {
    const known = boxes.map((b) => b.meta.id);
    const shelved = SHELVES.flatMap((s) => s.games);
    expect(known.filter((id) => !shelved.includes(id))).toEqual([]);
    expect(shelved.filter((id) => !known.includes(id))).toEqual([]);
    for (const s of SHELVES) {
      expect(new Set(s.games).size, s.title).toBe(s.games.length);
      expect(s.games.length, s.title).toBeGreaterThanOrEqual(6);
    }
  });
});
