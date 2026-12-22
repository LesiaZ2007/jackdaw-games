import { createRng, GameError, type BotLevel } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { block, step } from './bot';
import { cells, center, col, edge, neighbors, paths, row, scatter } from './garden';
import { moves, score, trapcat, type TrapAction, type TrapOptions, type TrapState } from './rules';

const IDS = ['a', 'b', 'c', 'd', 'e', 'f'];
const start = (n: number, options: Partial<TrapOptions> = {}, seed = 1) =>
  trapcat.setup({
    playerIds: IDS.slice(0, n),
    options: { mode: 'together', difficulty: 'normal', ...options },
    rng: createRng(seed),
    now: 1000,
  });

const act = (s: TrapState, id: string, a: TrapAction, now = 1000) =>
  trapcat.applyAction(s, id, a, createRng(5), now);

describe('garden geometry and pathfinding', () => {
  it('builds a symmetric 11x11 hex lattice with 6 neighbors inside', () => {
    expect(cells).toHaveLength(121);
    for (const i of cells) {
      if (!edge(i)) expect(neighbors[i]).toHaveLength(6);
      else expect(neighbors[i]!.length).toBeLessThan(6);
      for (const j of neighbors[i]!) {
        expect(neighbors[j]).toContain(i);
      }
    }
  });

  it('scatters 24 valid walls leaving at least two center neighbors at distance 4', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const walls = scatter(createRng(seed));
      expect(walls).toHaveLength(24);
      expect(new Set(walls).size).toBe(24);
      expect(walls).not.toContain(center);
      const map = paths(walls);
      expect(map.distance[center]).toBeLessThan(Infinity);
      expect(neighbors[center]!.filter((i) => map.distance[i] === 4).length).toBeGreaterThanOrEqual(
        2,
      );
    }
  });

  it('computes shortest distance and counts equal-length routes accurately', () => {
    const open = paths([]);
    expect(open.distance[center]).toBe(5);
    expect(open.ways[center]).toBeGreaterThan(1);
    const walled = paths(neighbors[center]!);
    expect(walled.distance[center]).toBe(Infinity);
    expect(walled.ways[center]).toBe(0);
  });

  it('hard cat picks a shortest-path neighbor with the most alternatives', () => {
    // Block one neighbor's onward lane so another shortest step has strictly more ways.
    const cat = center;
    const walls = neighbors[neighbors[cat]![0]!]!.filter((i) => i !== cat && !edge(i)).slice(0, 2);
    const map = paths(walls);
    const legal = neighbors[cat]!.filter((i) => !walls.includes(i));
    const shortest = legal.filter((i) => map.distance[i] === map.distance[cat]! - 1);
    const maxWays = Math.max(...shortest.map((i) => map.ways[i]!));
    for (let seed = 1; seed <= 15; seed++) {
      const move = step(cat, walls, 'hard', createRng(seed));
      expect(map.distance[move]).toBe(map.distance[cat]! - 1);
      expect(map.ways[move]).toBe(maxWays);
    }
  });

  it('easy cat sometimes steps off the shortest path', () => {
    const cat = 38; // row 3, col 5 (distance 3 north; south/sideways are longer)
    const walls: number[] = [];
    const map = paths(walls);
    let errors = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const move = step(cat, walls, 'easy', createRng(seed));
      if (map.distance[move] !== map.distance[cat]! - 1) errors++;
    }
    expect(errors).toBeGreaterThan(0);
  });
});

describe('rules and validation', () => {
  it('requires at least 2 players for Someone is the cat', () => {
    expect(
      trapcat.validateOptions!({ mode: 'someone is the cat', difficulty: 'normal' }, 1),
    ).toBeTruthy();
    expect(
      trapcat.validateOptions!({ mode: 'someone is the cat', difficulty: 'normal' }, 2),
    ).toBeNull();
  });

  it('ends the round immediately as soon as the cat is trapped', () => {
    const ring = neighbors[center]!;
    const s: TrapState = {
      ...start(2, { mode: 'someone is the cat' }),
      walls: [
        ...ring.slice(0, 5),
        ...cells.filter((i) => row(i) === 0 && col(i) < 19).slice(0, 19),
      ],
      cat: center,
      keeper: 'a',
      turn: 'b',
      builder: 'b',
    };
    const last = ring[5]!;
    const next = act(s, 'b', { type: 'place', at: last, ply: s.ply }, 2000);
    expect(next.log).toHaveLength(1);
    expect(next.log[0]).toMatchObject({ escaped: false, keeper: 'a', by: 'b', winners: ['b'] });
    expect(next.until).toBe(2000 + 5200);
    expect(trapcat.waitingOn!(next)).toEqual([]);

    // Next round rotates the cat role to b.
    const r2 = trapcat.onTimer!(next, trapcat.nextTimer!(next)!.id, createRng(9), next.until!);
    expect(r2.keeper).toBe('b');
    expect(r2.turn).toBe('a');
    expect(r2.cat).toBe(center);
  });

  it('ends the round immediately when the cat reaches any edge', () => {
    const s: TrapState = {
      ...start(2, { mode: 'someone is the cat' }),
      cat: 12, // row 1, col 1 (adjacent to edge cell 11, 0, 1, 2)
      walls: cells
        .filter((i) => row(i) === 10)
        .slice(0, 11)
        .concat(cells.filter((i) => row(i) === 9).slice(0, 11), [22, 23]),
      keeper: 'a',
      turn: 'a',
      builder: 'b',
    };
    const next = act(s, 'a', { type: 'move', at: 11, ply: s.ply }, 3000);
    expect(next.log).toHaveLength(1);
    expect(next.log[0]).toMatchObject({ escaped: true, keeper: 'a', winners: ['a'] });
    expect(score(next, 'a')).toBe(1);
    expect(score(next, 'b')).toBe(0);
  });

  it('rejects illegal actions, occupied tiles, wrong turns, and moves beyond one step', () => {
    const s = start(2, { mode: 'someone is the cat' });
    expect(() => act(s, 'a', { type: 'move', at: neighbors[center]![0]!, ply: s.ply })).toThrow(
      GameError,
    );
    expect(() => act(s, 'b', { type: 'place', at: s.walls[0]!, ply: s.ply })).toThrow(GameError);
    expect(() => act(s, 'b', { type: 'place', at: center, ply: s.ply })).toThrow(GameError);
    expect(() => act(s, 'b', { type: 'move', at: 0, ply: s.ply })).toThrow(GameError);
    expect(() => act(s, 'b', { type: 'place', at: 0, ply: s.ply + 1 })).toThrow(GameError);

    const open = neighbors[center]!.find((i) => !s.walls.includes(i))!;
    const afterPlace = act(s, 'b', { type: 'place', at: open, ply: s.ply });
    expect(() => act(afterPlace, 'a', { type: 'move', at: 0, ply: afterPlace.ply })).toThrow(
      GameError,
    );
    expect(moves(afterPlace)).toBe(1);
  });

  it('uses singular stone wording in summary when trapped or escaped after 1 stone', () => {
    const s = start(1, { mode: 'together' });
    const partial = trapcat.partialResult!(s);
    expect(partial).toBeNull();
    const ring = neighbors[center]!;
    const oneLeft: TrapState = {
      ...s,
      walls: [
        ...ring.slice(0, 5),
        ...cells.filter((i) => row(i) === 0).slice(0, 11),
        22,
        23,
        24,
        25,
        26,
        27,
        28,
        29,
      ].slice(0, 24),
    };
    const done = act(oneLeft, 'a', { type: 'place', at: ring[5]!, ply: 0 });
    expect(done.done).toBe(true);
    expect(trapcat.getResult(done)?.summary).toBe('Trapped after 1 stone');
  });
});

function simulate(n: number, options: Partial<TrapOptions>, levels: BotLevel[], seed: number) {
  const rng = createRng(seed);
  let s = start(n, options, seed);
  let now = 1000;
  for (let i = 0; i < 600; i++) {
    const res = trapcat.getResult(s);
    if (res) return { s, res };
    if (s.until !== null) {
      now = s.until;
      s = trapcat.onTimer!(s, trapcat.nextTimer!(s)!.id, rng, now);
      continue;
    }
    const id = s.turn;
    const action = trapcat.bot!({
      playerId: id,
      playerIds: s.ids,
      view: trapcat.getPlayerView(s, id),
      tableView: trapcat.getTableView(s),
      level: levels[s.ids.indexOf(id) % levels.length]!,
      rng,
      now,
    });
    expect(action).not.toBeNull();
    now += 500;
    s = trapcat.applyAction(s, id, action!, rng, now);
  }
  throw new Error('simulation did not finish');
}

describe('bot simulation', () => {
  it.each([
    [1, { mode: 'together', difficulty: 'easy' }],
    [3, { mode: 'together', difficulty: 'normal' }],
    [6, { mode: 'together', difficulty: 'hard' }],
    [2, { mode: 'someone is the cat', difficulty: 'normal' }],
    [4, { mode: 'someone is the cat', difficulty: 'hard' }],
    [6, { mode: 'someone is the cat', difficulty: 'easy' }],
  ] as [number, Partial<TrapOptions>][])('%i players %o finish cleanly', (n, opts) => {
    const { s, res } = simulate(n, opts, ['easy', 'normal', 'hard'], 20 + n);
    expect(s.done).toBe(true);
    expect(res.standings).toHaveLength(n);
    expect(res.recap).toHaveLength(opts.mode === 'together' ? 1 : n);
    const fresh = start(1, { mode: 'together' }, 20 + n);
    expect(block(center, fresh.walls, 'normal', createRng(3))).toBeGreaterThanOrEqual(0);
  });
});
