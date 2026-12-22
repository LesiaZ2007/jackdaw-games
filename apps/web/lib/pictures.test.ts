import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '../../..');
const games = join(root, 'packages/games');

/** A game page shows broken images if a game ships before its pictures do. */
describe('game page pictures', () => {
  for (const id of readdirSync(games)) {
    const file = join(games, id, 'src/ui/index.tsx');
    if (!existsSync(file)) continue;
    it(`${id} has every picture it names`, () => {
      const named = [...readFileSync(file, 'utf8').matchAll(/src: '(\/[^']+)'/g)].map((m) => m[1]!);
      const missing = named.filter((src) => !existsSync(join(root, 'apps/web/public', src)));
      expect(missing).toEqual([]);
    });
    it(`${id} shows the pictures it has`, () => {
      const ui = readFileSync(file, 'utf8');
      const unused = ['phone', 'desktop']
        .map((k) => `/games/${id}/${k}.webp`)
        .filter((src) => existsSync(join(root, 'apps/web/public', src)) && !ui.includes(src));
      expect(unused).toEqual([]);
    });
  }
});
