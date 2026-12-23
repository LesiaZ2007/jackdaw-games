import { createRng, type ClientMessage, type LobbySnapshot } from '@jackdaw/engine';
import { createRoomRuntime, MemoryStorage } from '@jackdaw/server';
import { describe, expect, it } from 'vitest';
import { games } from './registry';

// Casino tables side by side, through the real server with the real games.

const T = {
  wren: 'token-wren-0123456789',
  rook: 'token-rook-0123456789',
  kite: 'token-kite-0123456789',
};
type Who = keyof typeof T;
const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

async function night() {
  let t = 1_000_000;
  const storage = new MemoryStorage(() => t);
  let seeds = 7;
  const runtime = createRoomRuntime({
    storage,
    games,
    now: () => t,
    readCacheMs: 0,
    seed: () => seeds++,
    rateLimit: { posts: 1e6, polls: 1e6, windowMs: 1000 },
    addressLimit: { misses: 1e6, creates: 1e6, posts: 1e6, polls: 1e6, joins: 1e6 },
    sleep: () => new Promise((r) => setTimeout(r, 1)),
  });
  const { code } = await runtime.create({ token: T.wren, name: 'Wren' });
  const post = (who: Who, m: ClientMessage) => runtime.post(code, T[who], m);
  const look = async (who: Who | null) =>
    (await runtime.poll(code, who ? { token: T[who] } : { displayId: 'tv' })) as LobbySnapshot;
  await post('rook', { type: 'join', name: 'Rook' });
  await post('kite', { type: 'join', name: 'Kite' });
  await post('wren', { type: 'setCasino', pool: 1000 });
  await post('wren', { type: 'setTables', on: true });
  const id = Object.fromEntries((await look('wren')).players.map((p) => [p.name, p.id]));
  /** Everyone named plays as a bot would, and time moves on, until `done`. */
  const play = async (people: Who[], done: (s: LobbySnapshot) => boolean, most = 4000) => {
    for (let i = 0; i < most; i++) {
      t += 2500;
      for (const who of people) {
        const s = await look(who);
        if (done(s)) return s;
        if (s.status !== 'in_game' || !s.session || s.view === undefined) continue;
        const action = games[s.session.gameId]!.bot!({
          playerId: s.me!,
          playerIds: s.players.map((p) => p.id),
          view: s.view,
          tableView: s.tableView,
          rng: createRng(i),
          now: t,
          level: 'normal',
        });
        if (action == null) continue;
        await post(who, {
          type: 'action',
          sessionId: s.session.id,
          seq: s.session.seq,
          action,
        }).catch(() => {});
      }
    }
    throw new Error('never got there');
  };
  return { post, look, play, id, storage, code, wait: (ms: number) => (t += ms) };
}

describe('casino tables', () => {
  it('two games run at once, each with its own people, and one pool of chips', async () => {
    const n = await night();
    let a = await n.post('wren', { type: 'openTable', gameId: 'slots' });
    expect(a.tables).toHaveLength(1);
    expect(a.players.map((p) => p.name)).toEqual(['Wren']);
    await n.post('rook', { type: 'openTable', gameId: 'poker' });
    await n.post('rook', { type: 'addBot' });
    await n.post('rook', { type: 'addBot' });
    a = await n.post('wren', { type: 'start' });
    const b = await n.post('rook', { type: 'start' });
    expect([a.status, a.session?.gameId]).toEqual(['in_game', 'slots']);
    expect([b.status, b.session?.gameId]).toEqual(['in_game', 'poker']);
    expect(b.players).toHaveLength(3);

    // Kite and the TV are on the floor: they see the tables, and nobody's cards.
    for (const s of [await n.look('kite'), await n.look(null)]) {
      expect(s.status).toBe('waiting');
      expect(s.tables!.map((t) => [t.gameId, t.status])).toEqual([
        ['slots', 'in_game'],
        ['poker', 'in_game'],
      ]);
      expect(s.view).toBeUndefined();
      expect(s.tableView).toBeUndefined();
      expect(JSON.stringify(s.tables)).not.toMatch(/state|rng|session/);
    }

    // Poker only moves chips between its players, so its table always holds what it started with.
    await n.play(['rook'], (s) => s.session?.gameId === 'poker' && s.session.seq > 40);
    const floor = await n.look('kite');
    const at = floor.tables!.find((t) => t.gameId === 'poker')!.playerIds;
    expect(at.reduce((all, p) => all + floor.casino!.chips[p]!, 0)).toBe(3000);
    expect(floor.casino!.chips[n.id.Kite!]).toBe(1000);

    const over = await n.post('rook', { type: 'endGame', save: true });
    expect(over.status).toBe('results');
    expect(sum(over.casino!.chips)).toBe(3000);
    // The other table played on, and only its people are at it.
    const still = await n.look('wren');
    expect([still.status, still.session?.gameId]).toEqual(['in_game', 'slots']);
    expect(still.historyCount).toBe(1);
  });

  it('chips follow their owner to the next table', async () => {
    const n = await night();
    await n.post('wren', { type: 'openTable', gameId: 'slots' });
    await n.post('wren', { type: 'start' });
    await n.play(['wren'], (s) => (s.session?.seq ?? 0) > 6);
    // Alone at a table, getting up stops the game and keeps what was won and lost.
    const mine = (await n.look('kite')).casino!.chips[n.id.Wren!]!;
    const up = await n.post('wren', { type: 'standUp' });
    expect(up.tableId).toBeUndefined();
    expect(up.tables).toEqual([]);
    expect(up.casino!.chips[n.id.Wren!]).toBe(mine);
    await n.post('rook', { type: 'openTable', gameId: 'poker' });
    const tableId = (await n.look('rook')).tableId!;
    await n.post('wren', { type: 'sit', tableId });
    const s = await n.post('rook', { type: 'start' });
    expect(s.players.map((p) => p.name)).toEqual(['Rook', 'Wren']);
    const all = (await n.look('kite')).casino!;
    expect(all.chips[n.id.Wren!]).toBe(mine);
    expect(sum(all.chips)).toBe(2000 + mine);
  });

  it('nobody can stake the same chips twice or leave others mid-game', async () => {
    const n = await night();
    await n.post('rook', { type: 'openTable', gameId: 'poker' });
    const tableId = (await n.look('rook')).tableId!;
    await n.post('kite', { type: 'sit', tableId });
    await n.post('rook', { type: 'start' });
    await expect(n.post('kite', { type: 'openTable', gameId: 'slots' })).rejects.toThrow(/Get up/);
    await expect(n.post('kite', { type: 'standUp' })).rejects.toThrow(/when this game ends/);
    await expect(n.post('kite', { type: 'leave' })).rejects.toThrow(/once this game ends/);
    await expect(n.post('wren', { type: 'kick', playerId: n.id.Kite! })).rejects.toThrow(
      /in a game/,
    );
    await expect(n.post('wren', { type: 'setTables', on: false })).rejects.toThrow(/still playing/);
    await expect(n.post('wren', { type: 'setCasino', pool: null })).rejects.toThrow(
      /still playing/,
    );
    await expect(n.post('kite', { type: 'closeTable', tableId })).rejects.toThrow(/Only the host/);
    // Only that table's keeper runs it.
    await expect(n.post('kite', { type: 'endGame' })).rejects.toThrow(/host/);

    // Someone who sits down late watches, and can get up again.
    await n.post('wren', { type: 'sit', tableId });
    const late = await n.look('wren');
    expect(late.players.find((p) => p.name === 'Wren')!.seated).toBe(false);
    expect(late.view).toBeUndefined();
    await n.post('wren', { type: 'standUp' });

    // The lobby's host can close any table, and its chips go home.
    const closed = await n.post('wren', { type: 'closeTable', tableId });
    expect(closed.tables).toEqual([]);
    expect(sum(closed.casino!.chips)).toBe(3000);
    expect((await n.look('kite')).status).toBe('waiting');
  });

  it('gifts reach every table, and a keeper who goes away is replaced', async () => {
    const n = await night();
    await n.post('rook', { type: 'openTable', gameId: 'roulette' });
    const tableId = (await n.look('rook')).tableId!;
    await n.post('kite', { type: 'sit', tableId });
    await n.post('rook', { type: 'start' });
    await n.post('wren', { type: 'giveChips', amount: 500 });
    const floor = await n.look('wren');
    expect(Object.values(floor.casino!.chips)).toEqual([1500, 1500, 1500]);
    expect(Object.values(floor.casino!.given)).toEqual([1500, 1500, 1500]);
    // Rook's phone is gone for over a minute.
    n.wait(70_000);
    expect((await n.look('wren')).hostId).toBe(n.id.Wren);
    await n.look('kite');
    expect((await n.look('kite')).hostId).toBe(n.id.Kite);
    expect((await n.look('kite')).houseId).toBe(n.id.Wren);
  });

  it('bots stay unique, are reused, and a table with no people closes', async () => {
    const n = await night();
    await n.post('rook', { type: 'openTable', gameId: 'blackjack' });
    await n.post('rook', { type: 'addBot' });
    await n.post('kite', { type: 'openTable', gameId: 'craps' });
    const k = await n.post('kite', { type: 'addBot' });
    expect(k.players).toHaveLength(2);
    await n.post('rook', { type: 'standUp' });
    let floor = await n.look('wren');
    expect(floor.tables!.map((t) => t.gameId)).toEqual(['craps']);
    expect(new Set(floor.players.map((p) => p.name)).size).toBe(5);
    await n.post('rook', { type: 'openTable', gameId: 'baccarat' });
    await n.post('rook', { type: 'addBot' });
    floor = await n.look('wren');
    expect(floor.players).toHaveLength(5);
    // The keeper sends a bot back to the floor; closing the casino clears the tables.
    const bot = (await n.look('rook')).players.find((p) => p.bot)!;
    await n.post('rook', { type: 'kick', playerId: bot.id });
    expect((await n.look('rook')).players).toHaveLength(1);
    expect((await n.look('wren')).players).toHaveLength(5);
    const shut = await n.post('wren', { type: 'setCasino', pool: null });
    expect(shut.tables).toBeUndefined();
    expect((await n.look('rook')).tableId).toBeUndefined();
  });
});
