import {
  addBot,
  casinoNet,
  createLobby,
  endGameEarly,
  giveChips,
  join,
  nextTimerAt,
  playAgain,
  runTimers,
  setCasino,
  setCasinoRefill,
  setGame,
  setOptions,
  snapshotFor,
  start,
  startBlocker,
  backToLobby,
  type Ctx,
  type Lobby,
} from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { games } from './registry';

const palette = ['wren', 'rook', 'magpie', 'robin', 'finch'].map((crest, i) => ({
  crest,
  tint: `t${i}`,
}));
const ctx = (now = 1000): Ctx => ({ games, now });
const casinoGames = Object.values(games).filter((g) => g.casino);
const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

/** A host who never plays a card, and three bots who do; the host's turns are played as away. */
function table(gameId: string, pool = 1000): Lobby {
  let l = createLobby(
    { code: 'WREN', hostId: 'h', hostName: 'Wren', hostAvatar: palette[0]!, tokenKey: 'k' },
    ctx(),
  );
  for (const id of ['b1', 'b2', 'b3']) l = addBot(l, 'h', { newPlayerId: id, palette }, ctx());
  // Everyone at the table is a bot, so the games play themselves.
  l = { ...l, players: l.players.map((p) => ({ ...p, bot: true as const })) };
  l = setCasino(l, 'h', pool, ctx());
  return setGame(l, 'h', gameId, ctx());
}

const purse = (l: Lobby) => games[l.session!.gameId]!.casino!.purse(l.session!.state);

/** Play on until the game ends or `stop` says so. */
function run(from: Lobby, clock: { now: number }, stop?: (l: Lobby) => boolean): Lobby {
  let l = from;
  for (let i = 0; i < 20_000 && l.status === 'in_game'; i++) {
    if (stop?.(l)) return l;
    const at = nextTimerAt(l, ctx(clock.now));
    if (at === null) throw new Error(`${l.session!.gameId} stalled`);
    clock.now = Math.max(clock.now + 1, at);
    l = runTimers(l, ctx(clock.now));
  }
  return l;
}
const seed = (n: number) => ({ sessionId: `s${n}`, seed: n });

describe('casino mode', () => {
  it('has games to play', () => expect(casinoGames.length).toBeGreaterThanOrEqual(3));

  describe.each(casinoGames.map((g) => [g.meta.id]))('%s', (id) => {
    it('keeps chips from game to game, and never lends any', () => {
      const clock = { now: 1000 };
      let l = start(table(id), 'h', seed(1), ctx());
      expect(Object.values(purse(l))).toEqual([1000, 1000, 1000, 1000]);
      for (let n = 2; n < 5; n++) {
        const last = { chips: {} as Record<string, number> };
        l = run(l, clock, (x) => {
          last.chips = purse(x);
          for (const c of Object.values(last.chips)) expect(c).toBeGreaterThanOrEqual(0);
          return false;
        });
        expect(l.status).toBe('results');
        const chips = l.casino!.chips;
        const ids = l.players.map((p) => p.id);
        const best = Math.max(...ids.map((p) => casinoNet(l.casino!, p)));
        // The first table's winner is whoever is up the most, or nobody.
        if (n === 2)
          expect(l.results!.winners).toEqual(
            best > 0 ? ids.filter((p) => casinoNet(l.casino!, p) === best) : [],
          );
        if (id === 'poker') expect(sum(chips)).toBe(4000);
        expect(l.casino!.given).toEqual({ h: 1000, b1: 1000, b2: 1000, b3: 1000 });
        l = playAgain(l, 'h', seed(n), ctx(clock.now));
        if (l.status !== 'in_game') break;
        // What the last table handed back is what this one starts with.
        expect(purse(l)).toEqual(chips);
      }
    });

    it('takes chips from the host in mid-game, and counts them as given', () => {
      const clock = { now: 1000 };
      let l = start(table(id), 'h', seed(7), ctx());
      let steps = 0;
      l = run(l, clock, () => ++steps > 6);
      const before = purse(l);
      const seq = l.session!.seq;
      l = giveChips(l, 'h', 500, ctx(clock.now));
      expect(l.session!.seq).toBe(seq + 1);
      for (const [p, n] of Object.entries(purse(l))) expect(n).toBe(before[p]! + 500);
      l = run(l, clock);
      expect(l.casino!.given.b1).toBe(1500);
      if (id === 'poker') expect(sum(l.casino!.chips)).toBe(6000);
    });

    it('hands back a bet still on the table when the host stops the game', () => {
      const clock = { now: 1000 };
      let l = start(table(id), 'h', seed(3), ctx());
      let steps = 0;
      l = run(l, clock, () => ++steps > 9);
      const now = purse(l);
      l = endGameEarly(l, 'h', ctx(clock.now));
      expect(l.casino!.chips).toEqual(now);
      expect(l.history).toHaveLength(0);
    });

    it('plays on around someone with no chips, until the host hands out more', () => {
      const clock = { now: 1000 };
      let l = table(id);
      l = { ...l, casino: { ...l.casino!, chips: { b2: 0 } } };
      expect(startBlocker(l, ctx())).toBeNull();
      l = start(l, 'h', seed(5), ctx());
      let steps = 0;
      l = run(l, clock, () => ++steps > 5);
      expect(purse(l).b2).toBe(0);
      l = run(giveChips(l, 'h', 1000, ctx(clock.now)), clock);
      expect(l.status).toBe('results');
      expect(l.casino!.given.b2).toBe(2000);
    });

    it('stakes the broke again when the host asks for that', () => {
      let l = setCasinoRefill(table(id), 'h', true, ctx());
      l = { ...l, casino: { ...l.casino!, chips: { h: 0, b1: 0, b2: 0, b3: 0 } } };
      l = start(l, 'h', seed(5), ctx());
      expect(purse(l)).toEqual({ h: 500, b1: 500, b2: 500, b3: 500 });
      expect(l.casino!.given.h).toBe(1500);
    });
  });

  it('starts nothing the table has too few chips for', () => {
    const l = table('poker');
    const broke = { ...l, casino: { ...l.casino!, chips: { h: 900, b1: 3, b2: 0, b3: 0 } } };
    expect(startBlocker(broke, ctx())).toMatch(/2 players with 20 chips/);
  });

  it('plays only casino games, and puts any other back on the shelf', () => {
    let l = setCasino(table('poker'), 'h', null, ctx());
    expect(l.casino).toBeUndefined();
    l = setGame(l, 'h', 'hearts', ctx());
    l = setCasino(l, 'h', 2500, ctx());
    expect(l.selectedGameId).toBeNull();
    expect(() => setGame(l, 'h', 'hearts', ctx())).toThrow(/casino/);
  });

  it('is the host’s to run, and gives latecomers the pool', () => {
    let l = table('roulette', 500);
    ({ lobby: l } = join(
      l,
      { name: 'Finch', avatar: palette[4]!, tokenKey: 'k2', newPlayerId: 'f', palette },
      ctx(),
    ));
    expect(() => giveChips(l, 'f', 100, ctx())).toThrow(/host/);
    expect(() => setCasino(l, 'f', null, ctx())).toThrow(/host/);
    expect(snapshotFor(l, 'f', {}, ctx()).casino!.chips.f).toBe(500);
    l = giveChips(l, 'h', 100, ctx());
    expect(l.casino!.chips.f).toBe(600);
    expect(casinoNet(l.casino!, 'f')).toBe(0);
  });

  it('keeps the usual game as it was once the casino is closed', () => {
    let l = setOptions(table('blackjack'), 'h', { rounds: '5' }, ctx());
    l = setCasino(l, 'h', null, ctx());
    const clock = { now: 1000 };
    l = run(start(l, 'h', seed(1), ctx()), clock);
    expect(l.casino).toBeUndefined();
    expect(l.results!.summary).toMatch(/counters/);
    expect(backToLobby(l, 'h', ctx()).status).toBe('waiting');
  });
});
