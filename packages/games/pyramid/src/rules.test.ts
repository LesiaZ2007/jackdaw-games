import { deck } from '@jackdaw/cards';
import {
  addBot,
  createLobby,
  createRng,
  runTimers,
  setGame,
  start,
  type Rng,
} from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import {
  cleared,
  DRAW,
  FRONT,
  isFree,
  kingMove,
  leftCount,
  makeDeal,
  pairMove,
  PYRAMID_CARDS,
  replay,
  solve,
  SPOTS,
  startBoard,
  step,
  STOCK_CARDS,
  WASTE_SLOT,
  type Deal,
} from './board';
import { AHEAD, pyramid, type PyramidState } from './rules';

const seeded = (word: string): Rng =>
  createRng(
    [...word.padEnd(16, '.')].map((c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join(''),
  );

const make = (players = ['a', 'b'], passes: '1' | '2' | '3' = '3', boards = 2): PyramidState =>
  pyramid.setup({
    playerIds: players,
    options: { boards, passes },
    rng: seeded('pyramid'),
    now: 0,
  } as Parameters<typeof pyramid.setup>[0]);

const send = (
  s: PyramidState,
  id: string,
  moves: number[],
  from = s.moves[id]!.at(-1)!.length,
  now = 1000,
) =>
  pyramid.applyAction(
    s,
    id,
    { type: 'moves', board: s.run.done[id]!.length, from, moves },
    seeded('x'),
    now,
  );

describe('Pyramid board logic', () => {
  it('lays out 28 pyramid spots with 24 stock cards', () => {
    expect(SPOTS).toHaveLength(PYRAMID_CARDS);
    expect(STOCK_CARDS).toBe(24);
    FRONT.forEach((mask, i) => {
      const blockers = Array.from({ length: PYRAMID_CARDS }, (_, j) => j).filter(
        (j) => (mask & (1 << j)) !== 0,
      );
      expect(blockers.length).toBe(i < 21 ? 2 : 0);
    });
    const free = Array.from({ length: PYRAMID_CARDS }, (_, i) => i).filter((i) => isFree(0, i));
    expect(free).toEqual([21, 22, 23, 24, 25, 26, 27]);
  });

  it('removes uncovered pairs adding to 13 and single Kings', () => {
    const cards = Array(PYRAMID_CARDS).fill('2c') as Deal['cards'];
    cards[21] = '8h';
    cards[22] = '5s';
    cards[23] = 'Kd';
    const deal: Deal = {
      cards,
      stock: Array(STOCK_CARDS).fill('4c') as Deal['stock'],
      solvable: false,
    };
    let b = startBoard();
    expect(step(deal, b, pairMove(21, 23), 3)).toBeNull();
    b = step(deal, b, pairMove(21, 22), 3)!;
    expect(leftCount(b.gone)).toBe(26);
    expect(b.points).toBe(10);
    b = step(deal, b, kingMove(23), 3)!;
    expect(leftCount(b.gone)).toBe(25);
    expect(b.points).toBe(15);
  });

  it('supports pairing with the top of waste and recycling up to maxPasses', () => {
    const cards = Array(PYRAMID_CARDS).fill('9c') as Deal['cards'];
    const stock = Array(STOCK_CARDS).fill('2d') as Deal['stock'];
    stock[0] = '4s';
    const deal: Deal = { cards, stock, solvable: false };
    let b = startBoard();
    b = step(deal, b, DRAW, 2)!;
    expect(b.waste).toEqual([0]);
    b = step(deal, b, pairMove(21, WASTE_SLOT), 2)!;
    expect(b.waste).toEqual([]);
    expect(b.points).toBe(7);

    // Exhaust pass 1 queue.
    for (let i = 0; i < STOCK_CARDS - 1; i++) b = step(deal, b, DRAW, 2)!;
    expect(b.queue).toHaveLength(0);
    expect(b.pass).toBe(1);
    // Recycle into pass 2.
    b = step(deal, b, DRAW, 2)!;
    expect(b.pass).toBe(2);
    expect(b.queue).toHaveLength(STOCK_CARDS - 1);
    // Exhaust pass 2 queue; no third pass allowed.
    for (let i = 0; i < STOCK_CARDS - 1; i++) b = step(deal, b, DRAW, 2)!;
    expect(step(deal, b, DRAW, 2)).toBeNull();
  });

  it('finds winnable deals within the search budget', () => {
    const rng = seeded('winnable-check');
    const pack = deck(52);
    let solvable = 0;
    for (let i = 0; i < 6; i++) {
      const deal = makeDeal(3, (p) => rng.shuffle(p), pack, 30);
      if (deal.solvable) {
        solvable++;
        const sol = solve(deal, 3, 10000);
        if (sol) expect(cleared(replay(deal, sol, 3))).toBe(true);
      }
    }
    expect(solvable).toBeGreaterThanOrEqual(1);
  });
});

describe('Pyramid game module', () => {
  it('hides unseen stock cards from player views and all card codes from table view', () => {
    const s = make();
    const table = pyramid.getTableView(s);
    const tableJson = JSON.stringify(table);
    expect(tableJson).not.toContain('stock');
    expect(tableJson).not.toContain('cards');
    expect(tableJson).not.toMatch(/"[2-9TJQKA][cdsh]"/);

    const pv = pyramid.getPlayerView(s, 'a');
    expect(pv.current!.stock.slice(0, AHEAD).every((c) => c !== null)).toBe(true);
    expect(pv.current!.stock.slice(AHEAD).every((c) => c === null)).toBe(true);
  });

  it('allows undo in solo mode and blocks it in multiplayer', () => {
    let solo = make(['solo'], '3', 1);
    solo = send(solo, 'solo', [DRAW]);
    expect(solo.moves.solo![0]).toEqual([DRAW]);
    solo = pyramid.applyAction(
      solo,
      'solo',
      { type: 'undo', board: 0, from: 1 },
      seeded('x'),
      2000,
    );
    expect(solo.moves.solo![0]).toEqual([]);

    let multi = make(['a', 'b'], '3', 1);
    multi = send(multi, 'a', [DRAW]);
    expect(() =>
      pyramid.applyAction(multi, 'a', { type: 'undo', board: 0, from: 1 }, seeded('x'), 2000),
    ).toThrow('solo');
  });

  it('a late copy of an undo never takes back a newer move', () => {
    const undo = { type: 'undo', board: 0, from: 1, key: 'u1' } as const;
    let s = send(make(['solo'], '3', 1), 'solo', [DRAW]);
    s = pyramid.applyAction(s, 'solo', undo, seeded('x'), 2000);
    s = send(s, 'solo', [DRAW]);
    expect(pyramid.applyAction(s, 'solo', undo, seeded('x'), 2100)).toBe(s);
    expect(s.moves.solo![0]).toEqual([DRAW]);
  });

  it('deduplicates resent move batches and rejects invalid gaps', () => {
    const s = send(make(), 'a', [DRAW]);
    expect(send(s, 'a', [DRAW], 0)).toBe(s);
    expect(() => send(s, 'a', [DRAW], 5)).toThrow('missing');
  });

  it.each(['easy', 'normal', 'hard'] as const)('simulates %s bots to completion', (level) => {
    let s = make(['a', 'b'], '2', 2);
    let now = 0;
    const rng = seeded(`pyrmd-${level}`);
    for (let i = 0; i < 6000 && !s.run.over; i++) {
      now += 1500;
      const timer = pyramid.nextTimer!(s);
      if (timer && now >= timer.at) {
        s = pyramid.onTimer!(s, timer.id, rng, now);
        continue;
      }
      for (const playerId of ['a', 'b']) {
        const view = pyramid.getPlayerView(s, playerId);
        const act = pyramid.bot!({ view, playerId, now, level, rng } as Parameters<
          NonNullable<typeof pyramid.bot>
        >[0]);
        if (act) s = pyramid.applyAction(s, playerId, act, rng, now);
      }
    }
    expect(s.run.over).toBe(true);
    const res = pyramid.getResult(s)!;
    expect(res.standings).toHaveLength(2);
    expect(res.story).toBeDefined();
  });
});

describe('computer players', () => {
  it('all keep playing, however busy the person is', () => {
    const moved: Record<string, number> = { b1: 0, b2: 0, b3: 0 };
    const counting = {
      ...pyramid,
      applyAction: (...args: Parameters<typeof pyramid.applyAction>) => {
        moved[args[1]] = (moved[args[1]] ?? 0) + 1;
        return pyramid.applyAction(...args);
      },
    };
    const at = (now: number) => ({ now, games: { pyramid: counting } });
    const palette = ['a', 'b', 'c', 'd'].map((x) => ({ crest: `crest-${x}`, tint: `tint-${x}` }));
    let lobby = createLobby(
      { code: 'ABCD', hostId: 'p1', hostName: 'Wren', hostAvatar: palette[0]!, tokenKey: 't1' },
      at(0),
    );
    lobby = setGame(lobby, 'p1', 'pyramid', at(0));
    for (const id of Object.keys(moved))
      lobby = addBot(lobby, 'p1', { newPlayerId: id, palette }, at(0));
    lobby = start(lobby, 'p1', { sessionId: 's1', seed: 5 }, at(0));
    for (let now = 0; now < 30_000; now += 500) {
      lobby = runTimers(lobby, at(now));
      // The person has just moved.
      const session = lobby.session!;
      lobby = { ...lobby, session: { ...session, seq: session.seq + 1, movedAt: now } };
    }
    for (const n of Object.values(moved)) expect(n).toBeGreaterThan(5);
  });
});
