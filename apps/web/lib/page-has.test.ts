import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

/** Every stylesheet the app ships. */
function sheets(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.name === 'node_modules' || e.name.startsWith('.')) return [];
    const at = join(dir, e.name);
    return e.isDirectory() ? sheets(at) : e.name.endsWith('.css') ? [at] : [];
  });
}

test('no stylesheet hangs a :has() on the page around a game', () => {
  // `body:has(.x)` makes the browser check the whole page again whenever anything is added to it,
  // in every game. Use `useRootClass`, or a class on the page. (`:has(> .x)` looks no deeper.)
  const root = join(import.meta.dirname, '../../..');
  const found = [join(root, 'apps/web/app'), join(root, 'packages')].flatMap(sheets).flatMap((f) =>
    (
      readFileSync(f, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .match(
          /(?:\bhtml|\bbody|:root|\.lobby-(?:page|layout|main)|\.game-shell|\.tv-(?:viewport|stage))[^\s,{>+~]*:has\((?!\s*>)[^{]*/g,
        ) ?? []
    ).map((rule) => `${f}: ${rule}`),
  );
  expect(found).toEqual([]);
});
