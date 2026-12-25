import { describe, expect, it } from 'vitest';
import { getMap } from '../maps';
import { menFor, moved, wayBetween } from './battle';

describe('acting out the table', () => {
  const owner = { a: 'wren', b: 'wren', c: 'rook' };

  it('reads one move of armies from the counts', () => {
    const was = { owner, armies: { a: 5, b: 1, c: 2 } };
    expect(moved(was, { owner, armies: { a: 2, b: 4, c: 2 } })).toEqual({
      from: 'a',
      to: 'b',
      n: 3,
    });
    expect(moved(was, { owner, armies: { a: 5, b: 4, c: 2 } })).toBeNull();
    expect(moved(was, { owner, armies: { a: 2, b: 1, c: 5 } })).toBeNull();
    expect(moved(was, { owner, armies: { a: 2, b: 3, c: 2 } })).toBeNull();
    expect(moved(was, was)).toBeNull();
  });

  it('never shows a land that came out of the fog as a move', () => {
    const was = { owner: { a: 'wren' }, armies: { a: 5 } };
    expect(moved(was, { owner, armies: { a: 2, b: 3 } })).toBeNull();
  });

  it('walks through the owner’s own lands', () => {
    const map = getMap('world');
    const [first] = map.territories;
    const next = map.territories.find((t) => t.id === first!.adj[0])!;
    const last = next.adj.find((n) => n !== first!.id && !first!.adj.includes(n))!;
    const mine = { [first!.id]: 'wren', [next.id]: 'wren', [last]: 'wren' };
    expect(wayBetween(map, mine, first!.id, last)).toEqual([first!.id, next.id, last]);
  });

  it('stands one, two or three soldiers', () => {
    expect([0, 1, 3, 4, 7, 8, 40].map(menFor)).toEqual([0, 1, 1, 2, 2, 3, 3]);
  });
});
