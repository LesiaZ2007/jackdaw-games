import { describe, expect, it } from 'vitest';
import type { Roads } from '../../build';
import { layout } from '../../geometry';
import { movesBetween, routeFrom, type OnBoard } from './moves';

const L = layout('classic');
const empty: OnBoard = {
  buildings: {},
  roads: {},
  ships: {},
  knights: {},
  robber: 9,
  pirate: null,
};

describe('what was just put on the board', () => {
  it('is nothing when nothing changed, or when a piece is taken away', () => {
    expect(movesBetween(empty, { ...empty })).toBeNull();
    expect(movesBetween({ ...empty, ships: { e1: 'wren' } }, empty)).toBeNull();
  });

  it('tells a new house from one that became a city', () => {
    const house = { ...empty, buildings: { c1: { owner: 'wren', city: false } } };
    const city = { ...empty, buildings: { c1: { owner: 'wren', city: true } } };
    expect(movesBetween(empty, house)).toMatchObject({ houses: ['c1'], cities: [] });
    expect(movesBetween(house, city)).toMatchObject({ houses: [], cities: ['c1'] });
  });

  it('finds roads and ships, and where the robber and pirate went', () => {
    const next = { ...empty, roads: { e1: 'rook' }, ships: { e2: 'rook' }, robber: 3, pirate: 4 };
    expect(movesBetween({ ...empty, pirate: 2 }, next)).toMatchObject({
      roads: ['e1'],
      ships: ['e2'],
      robber: { from: 9, to: 3 },
      pirate: { from: 2, to: 4 },
    });
    // The pirate's first landing comes from nowhere, so it only appears.
    expect(movesBetween(empty, next)!.pirate).toBeNull();
  });

  it('plays nothing on a screen catching up on many moves', () => {
    const roads = (n: number): Roads =>
      Object.fromEntries(Array.from({ length: n }, (_, i) => [`e${i}`, 'wren']));
    expect(movesBetween(empty, { ...empty, roads: roads(4) })!.roads).toHaveLength(4);
    expect(movesBetween(empty, { ...empty, roads: roads(5) })).toBeNull();
  });
});

describe('the route a shine runs along', () => {
  // Five roads in a row, from a corner of the coast.
  const line: string[] = [];
  const corners = [L.cornerIds[0]!];
  while (line.length < 5) {
    const at = corners.at(-1)!;
    const next = L.corners[at]!.edges.find((e) => {
      const to = L.edges[e]!.a === at ? L.edges[e]!.b : L.edges[e]!.a;
      return !corners.includes(to);
    })!;
    line.push(next);
    corners.push(L.edges[next]!.a === at ? L.edges[next]!.b : L.edges[next]!.a);
  }
  const roads: Roads = Object.fromEntries(line.map((e) => [e, 'wren']));
  const run = (start: string, r: Roads, b = {}) =>
    routeFrom(start, r, L.edges, (c) => L.corners[c]!.edges, b);

  it('counts outwards from the road just laid, both ways', () => {
    expect(line.map((e) => run(line[2]!, roads)[e])).toEqual([2, 1, 0, 1, 2]);
  });

  it('stops at a rival’s building, but not at your own', () => {
    const at = corners[2]!;
    const rival = run(line[4]!, roads, { [at]: { owner: 'rook', city: false } });
    expect(Object.keys(rival).sort()).toEqual([line[2]!, line[3]!, line[4]!].sort());
    const own = run(line[4]!, roads, { [at]: { owner: 'wren', city: true } });
    expect(Object.keys(own)).toHaveLength(5);
  });

  it('leaves out everyone else’s roads', () => {
    expect(Object.keys(run(line[0]!, { ...roads, [line[1]!]: 'rook' }))).toEqual([line[0]]);
  });
});
