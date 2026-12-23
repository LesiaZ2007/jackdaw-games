import { describe, expect, it } from 'vitest';
import {
  BOT_DELAY_MS,
  AWAY_NEXT_MS,
  AWAY_TURN_MS,
  addBot,
  applyGameAction,
  backToLobby,
  chat,
  createLobby,
  createRejoinCode,
  endGameEarly,
  endGame,
  join,
  kick,
  leave,
  nextTimerAt,
  playAgain,
  react,
  reassignHostIfAway,
  redeemRejoinCode,
  rename,
  runTimers,
  setAvatar,
  setGame,
  setBotLevel,
  setOptions,
  setPlayForAway,
  snapshotFor,
  start,
  startBlocker,
  transferHost,
  type Ctx,
  type Lobby,
} from './lobby';
import { z } from 'zod';
import { createRng, mixSeed } from './rng';
import { counterGame } from './testing/counter-game';
import { CHAT_LIMIT, systemText, type Avatar } from './protocol';

const games = { counter: counterGame };
const ctx = (now = 1_000): Ctx => ({ now, games });
const palette: Avatar[] = ['a', 'b', 'c', 'd', 'e', 'f'].map((x, i) => ({
  crest: `crest-${x}`,
  tint: `tint-${i}`,
}));

function lobbyWith(n: number, gameId?: string): Lobby {
  let lobby = createLobby(
    {
      code: 'ABCD',
      hostId: 'p1',
      hostName: 'Jay',
      hostAvatar: palette[0]!,
      tokenKey: 't1',
      gameId,
    },
    ctx(),
  );
  for (let i = 2; i <= n; i++) {
    lobby = join(
      lobby,
      { tokenKey: `t${i}`, newPlayerId: `p${i}`, name: `P${i}`, palette },
      ctx(),
    ).lobby;
  }
  return lobby;
}

/** Plays the counter game to the end: players add in turn until the target is hit. */
function playOut(lobby: Lobby): Lobby {
  while (lobby.status === 'in_game') {
    const s = lobby.session!;
    const turn = (s.state as { players: string[]; turn: number }).players[
      (s.state as { turn: number }).turn
    ]!;
    lobby = applyGameAction(
      lobby,
      turn,
      { sessionId: s.id, seq: s.seq, action: { type: 'add' } },
      ctx(),
    );
  }
  return lobby;
}

describe('creating and joining', () => {
  it('home-page lobbies start with no game; catalog lobbies preselect one with defaults', () => {
    expect(lobbyWith(1).selectedGameId).toBeNull();
    const fromCatalog = lobbyWith(1, 'counter');
    expect(fromCatalog.selectedGameId).toBe('counter');
    expect(fromCatalog.gameOptions).toEqual({ target: 3 });
  });

  it('a returning token reclaims its seat instead of taking a new one', () => {
    const lobby = lobbyWith(3);
    const again = join(
      lobby,
      { tokenKey: 't2', newPlayerId: 'zzz', name: 'Other', palette },
      ctx(),
    );
    expect(again.playerId).toBe('p2');
    expect(again.lobby.players).toHaveLength(3);
  });

  it('caps the lobby at 15 players', () => {
    const full = lobbyWith(15);
    expect(() =>
      join(full, { tokenKey: 'tx', newPlayerId: 'px', name: 'X', palette }, ctx()),
    ).toThrow(/full/);
  });

  it('gives every player a unique avatar', () => {
    const lobby = lobbyWith(4);
    const crests = new Set(lobby.players.map((p) => p.avatar.crest));
    const tints = new Set(lobby.players.map((p) => p.avatar.tint));
    expect(crests.size).toBe(4);
    expect(tints.size).toBe(4);
    expect(() => setAvatar(lobby, 'p2', lobby.players[0]!.avatar, ctx())).toThrow(/already has/);
  });
});

describe('an emptied lobby and avatars', () => {
  it('makes the next joiner host once everyone has left', () => {
    const empty = leave(lobbyWith(1), 'p1', ctx());
    const { lobby } = join(
      empty,
      { tokenKey: 't9', newPlayerId: 'p9', name: 'Wren', palette },
      ctx(),
    );
    expect(lobby.hostId).toBe('p9');
  });

  it('hands out an unused avatar after custom picks use up the palette', () => {
    let lobby = lobbyWith(1);
    // Each custom pick blocks two palette entries: one by crest, one by tint.
    const picks: Avatar[] = [
      { crest: 'crest-b', tint: 'tint-2' },
      { crest: 'crest-d', tint: 'tint-4' },
    ];
    picks.forEach((avatar, i) => {
      lobby = join(
        lobby,
        { tokenKey: `c${i}`, newPlayerId: `c${i}`, name: `C${i}`, avatar, palette },
        ctx(),
      ).lobby;
    });
    for (let i = 0; i < 5; i++) {
      lobby = join(
        lobby,
        { tokenKey: `n${i}`, newPlayerId: `n${i}`, name: `N${i}`, palette },
        ctx(),
      ).lobby;
    }
    const keys = lobby.players.map((p) => `${p.avatar.crest}/${p.avatar.tint}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('host powers', () => {
  it('only the host can pick the game', () => {
    const lobby = lobbyWith(3);
    expect(() => setGame(lobby, 'p2', 'counter', ctx())).toThrow(/host/);
    expect(setGame(lobby, 'p1', 'counter', ctx()).selectedGameId).toBe('counter');
  });

  it('validates options with the game schema', () => {
    const lobby = lobbyWith(3, 'counter');
    expect(() => setOptions(lobby, 'p1', { target: 99 }, ctx())).toThrow();
    expect(setOptions(lobby, 'p1', { target: 5 }, ctx()).gameOptions).toEqual({ target: 5 });
  });

  it('explains why a game cannot start', () => {
    expect(startBlocker(lobbyWith(1, 'counter'), ctx())).toBe('Needs 2 to 4 players.');
    expect(startBlocker(lobbyWith(5, 'counter'), ctx())).toBe('Needs 2 to 4 players.');
    const lowTarget = setOptions(lobbyWith(3, 'counter'), 'p1', { target: 2 }, ctx());
    expect(startBlocker(lowTarget, ctx())).toMatch(/Target/);
    expect(startBlocker(lobbyWith(3, 'counter'), ctx())).toBeNull();
  });

  it('kicks and transfers host', () => {
    const lobby = lobbyWith(3);
    const kicked = kick(lobby, 'p1', 'p3', ctx());
    expect(kicked.players.map((p) => p.id)).toEqual(['p1', 'p2']);
    expect(Object.values(kicked.seats)).not.toContain('p3');
    expect(transferHost(lobby, 'p1', 'p2', ctx()).hostId).toBe('p2');
  });

  it('hands host to the longest-connected online player after 60s away', () => {
    const lobby = lobbyWith(3);
    const now = 200_000;
    const presence = { p1: now - 61_000, p2: now - 5_000, p3: now - 1_000 };
    expect(reassignHostIfAway(lobby, presence, ctx(now)).hostId).toBe('p2');
    expect(reassignHostIfAway(lobby, { ...presence, p1: now - 30_000 }, ctx(now))).toBe(lobby);
  });

  it('a leaving host passes host on', () => {
    expect(leave(lobbyWith(3), 'p1', ctx()).hostId).toBe('p2');
  });
});

describe('running a game', () => {
  it('end then back to lobby keeps the selected game and options', () => {
    let lobby = setOptions(lobbyWith(3, 'counter'), 'p1', { target: 4 }, ctx());
    lobby = start(lobby, 'p1', { sessionId: 's1', seed: 7 }, ctx());
    lobby = playOut(lobby);
    expect(lobby.status).toBe('results');
    expect(lobby.history[0]?.gameId).toBe('counter');
    lobby = backToLobby(lobby, 'p1', ctx());
    expect(lobby.status).toBe('waiting');
    expect(lobby.selectedGameId).toBe('counter');
    expect(lobby.gameOptions).toEqual({ target: 4 });
  });

  it('play again starts a fresh session of the same game with the same options', () => {
    let lobby = setOptions(lobbyWith(3, 'counter'), 'p1', { target: 5 }, ctx());
    lobby = playOut(start(lobby, 'p1', { sessionId: 's1', seed: 7 }, ctx()));
    lobby = playAgain(lobby, 'p1', { sessionId: 's2', seed: 8 }, ctx());
    expect(lobby.status).toBe('in_game');
    expect(lobby.session?.id).toBe('s2');
    expect((lobby.session?.state as { target: number }).target).toBe(5);
  });

  it('play again waits in the lobby if the game no longer fits', () => {
    let lobby = playOut(start(lobbyWith(3, 'counter'), 'p1', { sessionId: 's1', seed: 1 }, ctx()));
    lobby = join(lobby, { tokenKey: 't4', newPlayerId: 'p4', name: 'D', palette }, ctx()).lobby;
    lobby = join(lobby, { tokenKey: 't5', newPlayerId: 'p5', name: 'E', palette }, ctx()).lobby;
    lobby = playAgain(lobby, 'p1', { sessionId: 's2', seed: 2 }, ctx());
    expect(lobby.status).toBe('waiting');
    expect(lobby.selectedGameId).toBe('counter');
  });

  it('records scores across games', () => {
    let lobby = playOut(start(lobbyWith(2, 'counter'), 'p1', { sessionId: 's1', seed: 1 }, ctx()));
    lobby = playOut(playAgain(lobby, 'p1', { sessionId: 's2', seed: 2 }, ctx()));
    const total = Object.values(lobby.scores).reduce((n, s) => n + s.wins, 0);
    expect(total).toBe(2);
    expect(lobby.scores.p1?.played).toBe(2);
  });

  it('rejects actions from an earlier game, from the future, and out of turn', () => {
    let lobby = start(lobbyWith(3, 'counter'), 'p1', { sessionId: 's1', seed: 1 }, ctx());
    const add = { type: 'add' };
    expect(() =>
      applyGameAction(lobby, 'p1', { sessionId: 'old', seq: 0, action: add }, ctx()),
    ).toThrow(/moved on/);
    expect(() =>
      applyGameAction(lobby, 'p1', { sessionId: 's1', seq: 5, action: add }, ctx()),
    ).toThrow(/moved on/);
    expect(() =>
      applyGameAction(lobby, 'p2', { sessionId: 's1', seq: 0, action: add }, ctx()),
    ).toThrow(/not your turn/);
    expect(() =>
      applyGameAction(lobby, 'p1', { sessionId: 's1', seq: 0, action: { type: 'x' } }, ctx()),
    ).toThrow(/understood/);
    lobby = applyGameAction(lobby, 'p1', { sessionId: 's1', seq: 0, action: add }, ctx());
    // A slightly behind seq in the same session is fine: the game's rules judge it.
    expect(
      applyGameAction(lobby, 'p2', { sessionId: 's1', seq: 0, action: add }, ctx()).session?.seq,
    ).toBe(2);
  });

  it('is deterministic for the same seed', () => {
    const a = start(lobbyWith(3, 'counter'), 'p1', { sessionId: 's', seed: 42 }, ctx());
    const b = start(lobbyWith(3, 'counter'), 'p1', { sessionId: 's', seed: 42 }, ctx());
    expect(a.session?.state).toEqual(b.session?.state);
  });

  it('players who join mid-game watch, then get seated next game', () => {
    let lobby = start(lobbyWith(2, 'counter'), 'p1', { sessionId: 's1', seed: 1 }, ctx());
    lobby = join(lobby, { tokenKey: 't3', newPlayerId: 'p3', name: 'Late', palette }, ctx()).lobby;
    const snap = snapshotFor(lobby, 'p3', {}, ctx());
    expect(snap.players.find((p) => p.id === 'p3')?.seated).toBe(false);
    expect(snap.view).toBeUndefined();
    expect(snap.tableView).toBeDefined();
    expect(() => leave(lobby, 'p1', ctx())).toThrow(/once this game ends/);
    lobby = playAgain(playOut(lobby), 'p1', { sessionId: 's2', seed: 2 }, ctx());
    expect(lobby.session?.playerIds).toContain('p3');
  });
});

describe('hidden information in snapshots', () => {
  it('never includes tokens, rejoin codes of others, or another player’s secret', () => {
    let lobby = start(lobbyWith(3, 'counter'), 'p1', { sessionId: 's1', seed: 9 }, ctx());
    lobby = createRejoinCode(lobby, 'p2', 'QWERTY', ctx());
    const secrets = (lobby.session!.state as { secrets: Record<string, number> }).secrets;

    const forP1 = snapshotFor(lobby, 'p1', {}, ctx());
    const json = JSON.stringify(forP1);
    expect(json).not.toMatch(/"t[123]"/);
    expect(json).not.toContain('QWERTY');
    expect(json).not.toContain('"secrets"');
    expect((forP1.view as { secret: number }).secret).toBe(secrets.p1);

    const tv = snapshotFor(lobby, null, {}, ctx());
    expect(tv.view).toBeUndefined();
    for (const value of Object.values(secrets))
      expect(JSON.stringify(tv.tableView)).not.toContain(String(value));

    expect(snapshotFor(lobby, 'p2', {}, ctx()).rejoinCode?.code).toBe('QWERTY');
  });

  it('counts recently seen TV displays, not players', () => {
    const lobby = lobbyWith(2);
    const snap = snapshotFor(lobby, null, { 'tv:a': 40_000, 'tv:b': 0, p1: 49_000 }, ctx(50_000));
    expect(snap.displays).toBe(1);
    expect(snap.players.find((p) => p.id === 'p1')?.online).toBe(true);
  });
});

describe('rejoin codes and chat', () => {
  it('moves a seat to a new device once', () => {
    let lobby = createRejoinCode(lobbyWith(2), 'p2', 'ZXCVBN', ctx());
    const moved = redeemRejoinCode(lobby, 'ZXCVBN', 'new-device', ctx());
    expect(moved.playerId).toBe('p2');
    expect(moved.lobby.seats['new-device']).toBe('p2');
    expect(moved.lobby.seats.t2).toBeUndefined();
    expect(() => redeemRejoinCode(moved.lobby, 'ZXCVBN', 'again', ctx())).toThrow(/expired/);
    lobby = createRejoinCode(lobbyWith(2), 'p2', 'ZXCVBN', ctx(0));
    expect(() => redeemRejoinCode(lobby, 'ZXCVBN', 'late', ctx(11 * 60_000))).toThrow(/expired/);
  });

  it("won't move a seat onto a device that already has another one", () => {
    const lobby = createRejoinCode(lobbyWith(3), 'p2', 'ZXCVBN', ctx());
    expect(() => redeemRejoinCode(lobby, 'ZXCVBN', 't3', ctx())).toThrow(/already P3/);
    const own = createRejoinCode(lobbyWith(3), 'p2', 'ZXCVBN', ctx());
    expect(redeemRejoinCode(own, 'ZXCVBN', 't2', ctx()).lobby).toBe(own);
  });

  it('keeps the last 120 chat messages', () => {
    let lobby = lobbyWith(2);
    for (let i = 0; i < 130; i++) lobby = chat(lobby, 'p1', `m${i}`, `id${i}`, ctx());
    expect(lobby.chat).toHaveLength(120);
    expect(lobby.chat[0]?.text).toBe('m10');
  });
});

describe('history and standings', () => {
  it('records participants, names at the time, and derived win/loss standings', () => {
    const lobby = playOut(
      start(lobbyWith(3, 'counter'), 'p1', { sessionId: 's1', seed: 3 }, ctx(500)),
    );
    const entry = lobby.history[0]!;
    expect(entry.players).toEqual(['p1', 'p2', 'p3']);
    expect(entry.names).toEqual({ p1: 'Jay', p2: 'P2', p3: 'P3' });
    expect(entry.startedAt).toBe(500);
    expect(entry.standings.map((s) => s.outcome).sort()).toEqual(['loss', 'loss', 'win']);
    const winner = entry.winners[0]!;
    expect(lobby.scores[winner]).toEqual({ wins: 1, losses: 0, played: 1 });
    const loser = entry.players.find((id) => id !== winner)!;
    expect(lobby.scores[loser]).toEqual({ wins: 0, losses: 1, played: 1 });
  });

  it("uses the game's own standings, filling in anyone it left out", () => {
    const teamGame: typeof counterGame = {
      ...counterGame,
      getResult(s) {
        const r = counterGame.getResult(s);
        return (
          r && {
            ...r,
            standings: [
              { playerId: 'p1', outcome: 'draw', team: 'Red', role: 'Captain' },
              { playerId: 'ghost', outcome: 'win' },
            ],
          }
        );
      },
    };
    const c: Ctx = { now: 1_000, games: { counter: teamGame } };
    let lobby = start(lobbyWith(2, 'counter'), 'p1', { sessionId: 's1', seed: 3 }, c);
    while (lobby.status === 'in_game') {
      const s = lobby.session!;
      const st = s.state as { players: string[]; turn: number };
      const action = { sessionId: s.id, seq: s.seq, action: { type: 'add' } };
      lobby = applyGameAction(lobby, st.players[st.turn]!, action, c);
    }
    const standings = lobby.history[0]!.standings;
    expect(standings.map((s) => s.playerId)).toEqual(['p1', 'p2']);
    expect(standings[0]).toEqual({ playerId: 'p1', outcome: 'draw', team: 'Red', role: 'Captain' });
    expect(lobby.scores.p1).toEqual({ wins: 0, losses: 0, played: 1 });
  });

  it('sends only the latest 10 games in each snapshot', () => {
    let lobby = lobbyWith(2, 'counter');
    for (let i = 0; i < 12; i++) {
      lobby = playOut(start(lobby, 'p1', { sessionId: `s${i}`, seed: i }, ctx()));
      lobby = backToLobby(lobby, 'p1', ctx());
    }
    expect(lobby.history).toHaveLength(12);
    const snap = snapshotFor(lobby, 'p1', {}, ctx());
    expect(snap.history).toHaveLength(10);
    expect(snap.historyCount).toBe(12);
  });
});

describe('platform additions', () => {
  it('refuses a name someone at the table already has, in any case', () => {
    const lobby = lobbyWith(2);
    expect(() =>
      join(lobby, { tokenKey: 'tx', newPlayerId: 'px', name: ' jay ', palette }, ctx()),
    ).toThrow('Someone at the table is already called Jay.');
    expect(() => rename(lobby, 'p2', 'JAY', ctx())).toThrow(/already called Jay/);
    // Changing only the case of your own name is fine.
    expect(rename(lobby, 'p1', 'JAY', ctx()).players[0]!.name).toBe('JAY');
  });

  it('lets the host end a game early without recording it', () => {
    const running = start(lobbyWith(3, 'counter'), 'p1', { sessionId: 's1', seed: 2 }, ctx());
    expect(() => endGameEarly(running, 'p2', ctx())).toThrow(/Only the host/);
    const ended = endGameEarly(running, 'p1', ctx());
    expect(ended.status).toBe('waiting');
    expect(ended.session).toBeNull();
    expect(ended.results).toBeNull();
    expect(ended.history).toEqual([]);
    expect(ended.scores).toEqual({});
    expect(ended.selectedGameId).toBe('counter');
    expect(ended.chat.at(-1)?.text).toBe('The host ended the game early.');
    expect(() => endGameEarly(ended, 'p1', ctx())).toThrow(/waiting/);
  });

  it('keeps one reaction per player for six seconds, ignoring repeats within 800ms', () => {
    let lobby = lobbyWith(2);
    lobby = react(lobby, 'p1', 'up', 'r1', ctx(1_000));
    expect(react(lobby, 'p1', 'haha', 'r2', ctx(1_500))).toBe(lobby);
    lobby = react(lobby, 'p1', 'haha', 'r3', ctx(1_900));
    lobby = react(lobby, 'p2', 'sus', 'r4', ctx(2_000));
    expect(snapshotFor(lobby, null, {}, ctx(2_000)).reactions).toEqual([
      { id: 'r3', playerId: 'p1', kind: 'haha', at: 1_900 },
      { id: 'r4', playerId: 'p2', kind: 'sus', at: 2_000 },
    ]);
    expect(snapshotFor(lobby, null, {}, ctx(7_950)).reactions.map((r) => r.id)).toEqual(['r4']);
    expect(() => react(lobby, 'nobody', 'up', 'r5', ctx())).toThrow(/not in this lobby/);
  });

  it('posts system lines for joins, leaves, removals, host changes and games', () => {
    let lobby = lobbyWith(4, 'counter');
    lobby = kick(lobby, 'p1', 'p4', ctx());
    lobby = leave(lobby, 'p1', ctx());
    lobby = playOut(start(lobby, 'p2', { sessionId: 's1', seed: 4 }, ctx()));
    const names = Object.fromEntries(lobby.players.map((p) => [p.id, p.name]));
    const lines = lobby.chat.filter((m) => m.system).map((m) => systemText(m, names));
    expect(lines.slice(0, 7)).toEqual([
      'P2 joined.',
      'P3 joined.',
      'P4 joined.',
      'P4 was removed by the host.',
      'Jay left.',
      'P2 is now the host.',
      'Counter started.',
    ]);
    // The game's own announcements follow, then the result.
    expect(lines[7]).toMatch(/^P[23] goes first\.$/);
    expect(lines.at(-1)).toBe('Game over. Reached 3');
    expect(lobby.chat.every((m) => m.system || m.playerId)).toBe(true);
    expect(new Set(lobby.chat.map((m) => m.id)).size).toBe(lobby.chat.length);
  });

  it('keeps system line ids unique once the chat is full', () => {
    let lobby = lobbyWith(3);
    for (let i = 0; i < 80; i++) {
      lobby = leave(lobby, 'p3', ctx());
      lobby = join(
        lobby,
        { tokenKey: `x${i}`, newPlayerId: 'p3', name: 'P3', palette },
        ctx(),
      ).lobby;
    }
    expect(lobby.chat).toHaveLength(CHAT_LIMIT);
    lobby = leave(lobby, 'p1', ctx()); // a leave plus a host change, in one step
    const ids = lobby.chat.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('system lines keep the names of players who have left', () => {
    const lobby = leave(lobbyWith(3), 'p3', ctx());
    const line = lobby.chat.find((m) => m.text === '{p3} left.')!;
    expect(systemText(line, {})).toBe('P3 left.');
  });

  it('system lines and reactions carry nothing private', () => {
    let lobby = start(lobbyWith(3, 'counter'), 'p1', { sessionId: 's1', seed: 9 }, ctx());
    lobby = react(lobby, 'p2', 'wow', 'r1', ctx());
    lobby = createRejoinCode(lobby, 'p2', 'QWERTY', ctx());
    const tv = snapshotFor(lobby, null, {}, ctx());
    const shared = JSON.stringify({ chat: tv.chat, reactions: tv.reactions });
    expect(shared).not.toContain('QWERTY');
    expect(shared).not.toMatch(/"t[123]"/);
    expect(shared).not.toContain('secret');
    // Only the public fields, nothing copied from the game's state.
    for (const m of tv.chat)
      expect(Object.keys(m).sort()).toEqual(
        m.system
          ? expect.arrayContaining(['at', 'id', 'system', 'text'])
          : ['at', 'id', 'playerId', 'text'],
      );
    for (const r of tv.reactions)
      expect(Object.keys(r).sort()).toEqual(['at', 'id', 'kind', 'playerId']);
  });
});

describe('game timers', () => {
  // The counter game with a clock: whoever's turn it is adds 1 by themselves every second from 5s.
  const timed = {
    ...counterGame,
    meta: { ...counterGame.meta, id: 'timed' },
    nextTimer: (s: { count: number }) => ({ id: 'tick', at: 5_000 + s.count * 1_000 }),
    onTimer: (s: Parameters<typeof counterGame.applyAction>[0]) =>
      counterGame.applyAction(s, s.players[s.turn]!, { type: 'add' }, null as never, 0),
  };
  const tctx = (now: number): Ctx => ({ now, games: { timed } });
  const started = () => {
    let lobby = lobbyWith(2);
    lobby = setGame(lobby, 'p1', 'timed', tctx(1_000));
    lobby = setOptions(lobby, 'p1', { target: 10 }, tctx(1_000));
    return start(lobby, 'p1', { sessionId: 's1', seed: 7 }, tctx(1_000));
  };

  it('fire once due, each as a move, and the snapshot says when the next one is', () => {
    const lobby = started();
    expect(runTimers(lobby, tctx(4_999))).toBe(lobby);
    const snap = snapshotFor(lobby, 'p1', {}, tctx(4_000));
    expect(snap.timerAt).toBe(5_000);
    expect(snap.serverNow).toBe(4_000);
    const later = runTimers(lobby, tctx(6_500));
    expect((later.session!.state as { count: number }).count).toBe(2);
    expect(later.session!.seq).toBe(lobby.session!.seq + 2);
    expect(later.version).toBe(lobby.version + 2);
    expect(snapshotFor(later, null, {}, tctx(6_500)).timerAt).toBe(7_000);
  });

  it('can end the game', () => {
    const over = runTimers(started(), tctx(60_000));
    expect(over.status).toBe('results');
    expect(over.results?.summary).toBe('Reached 10');
  });
});

describe('computer players', () => {
  // The counter game with a bot that adds on its turn, and a partial result (the last to add leads).
  type S = Parameters<typeof counterGame.applyAction>[0];
  const botty = {
    ...counterGame,
    meta: { ...counterGame.meta, id: 'botty' },
    bot: ({ view }: { view: { myTurn: boolean } }) =>
      view.myTurn ? { type: 'add' as const } : null,
    partialResult: (s: S) =>
      s.log.length
        ? { winners: [s.log.at(-1)!], summary: `${s.count} counted`, reveal: null, recap: [] }
        : null,
  };
  const games = { counter: counterGame, botty };
  const bctx = (now = 1_000): Ctx => ({ now, games });
  const add = (lobby: Lobby, now = 1_000) =>
    applyGameAction(
      lobby,
      'p1',
      { sessionId: 's1', seq: lobby.session!.seq, action: { type: 'add' } },
      bctx(now),
    );
  const seated = (gameId = 'botty') => {
    let lobby = setGame(lobbyWith(1), 'p1', gameId, bctx());
    lobby = addBot(lobby, 'p1', { newPlayerId: 'b1', palette }, bctx());
    return setOptions(lobby, 'p1', { target: 4 }, bctx());
  };

  it('the host seats bots with bird names; they show as online bots', () => {
    let lobby = seated();
    expect(() => addBot(lobby, 'b1', { newPlayerId: 'x', palette }, bctx())).toThrow(/host/);
    lobby = addBot(lobby, 'p1', { newPlayerId: 'b2', palette }, bctx());
    expect(lobby.players.map((p) => p.name)).toEqual(['Jay', 'Bot Wren', 'Bot Rook']);
    expect(lobby.chat.at(-1)?.text).toBe('{b2} sat down to play.');
    const snap = snapshotFor(lobby, 'p1', {}, bctx());
    expect(snap.players[1]).toMatchObject({ bot: true, online: true });
    expect(snap.players[0]!.bot).toBeUndefined();
    expect(() => transferHost(lobby, 'p1', 'b1', bctx())).toThrow(/can’t be the host/);
    // Removed like anyone else.
    expect(kick(lobby, 'p1', 'b2', bctx()).players).toHaveLength(2);
  });

  it('only games with a bot start with bots seated', () => {
    const lobby = seated();
    expect(startBlocker(lobby, bctx())).toBeNull();
    const plain = setGame(lobby, 'p1', 'counter', bctx());
    expect(startBlocker(plain, bctx())).toMatch(/can’t be played with computer players/);
    expect(() => addBot(plain, 'p1', { newPlayerId: 'b9', palette }, bctx())).toThrow(
      /can’t be played with computer players/,
    );
  });

  it('a bot moves a moment after the last move, from its own view', () => {
    let lobby = start(seated(), 'p1', { sessionId: 's1', seed: 3 }, bctx(1_000));
    // Jay goes first. Screens still get a time to look, so having one never says a bot has a move;
    // once it passes with nothing to do, there's none.
    const look = snapshotFor(lobby, 'p1', {}, bctx(1_000)).timerAt!;
    expect(look).toBeGreaterThan(1_000);
    expect(snapshotFor(lobby, 'p1', {}, bctx(look)).timerAt).toBeUndefined();
    expect(runTimers(lobby, bctx(look))).toBe(lobby);
    lobby = add(lobby, 2_000);
    // A person's uneven pace: 0.8 to 1.8 times the delay, the same on every read.
    const at = snapshotFor(lobby, 'p1', {}, bctx(2_000)).timerAt!;
    expect(at).toBeGreaterThanOrEqual(2_000 + BOT_DELAY_MS * 0.8);
    expect(at).toBeLessThanOrEqual(2_000 + BOT_DELAY_MS * 1.8);
    expect(snapshotFor(lobby, 'p1', {}, bctx(2_100)).timerAt).toBe(at);
    expect(runTimers(lobby, bctx(at - 1))).toBe(lobby);
    const after = runTimers(lobby, bctx(at));
    expect((after.session!.state as S).log).toEqual(['p1', 'b1']);
    expect(after.session!.movedAt).toBe(at);
  });

  it('a bot due before a timer still gets its move when nobody looked in between', () => {
    // Everyone may answer until a deadline; the bot answers, then the timer closes the window.
    type W = { answers: string[]; until: number | null; closed: boolean };
    const gate = {
      ...counterGame,
      meta: { ...counterGame.meta, id: 'gate' },
      validateOptions: () => null,
      setup: ({ now }: { now: number }): W => ({ answers: [], until: now + 10_000, closed: false }),
      getPlayerView: (s: W, id: string) => ({ asked: !s.closed && !s.answers.includes(id) }),
      getTableView: (s: W) => ({ closed: s.closed }),
      applyAction: (s: W, id: string, _a: unknown, _r: unknown, now: number) => {
        if (s.until === null || now >= s.until) throw new Error('late');
        return { ...s, answers: [...s.answers, id] };
      },
      nextTimer: (s: W) => (s.until === null ? null : { id: 'close', at: s.until }),
      onTimer: (s: W) => ({ ...s, until: null, closed: true }),
      announce: () => [],
      getResult: () => null,
      partialResult: undefined,
      bot: ({ view }: { view: { asked: boolean } }) =>
        view.asked ? { type: 'add' as const } : null,
    };
    const c = (now: number): Ctx => ({ now, games: { gate } as unknown as Ctx['games'] });
    const open = () => {
      let lobby = setGame(lobbyWith(1), 'p1', 'gate', c(0));
      for (const id of ['b1', 'b2'])
        lobby = addBot(lobby, 'p1', { newPlayerId: id, palette }, c(0));
      return start(lobby, 'p1', { sessionId: 's1', seed: 3 }, c(0));
    };
    const late = runTimers(open(), c(12_000)).session!.state as W;
    expect(late).toEqual({ answers: ['b1', 'b2'], until: null, closed: true });
    // After a long gap the window has simply closed.
    expect((runTimers(open(), c(60_000)).session!.state as W).answers).toEqual([]);
  });

  describe('playing for someone who is away', () => {
    const wait = { ...botty, waitingOn: (s: S) => [s.players[s.turn]!] };
    const c = (now: number, seen: Record<string, number>): Ctx => ({
      now,
      games: { counter: counterGame, botty: wait },
      presence: seen,
    });
    const two = (on = true) => {
      let lobby = setGame(lobbyWith(2), 'p1', 'botty', c(0, {}));
      lobby = setOptions(lobby, 'p1', { target: 9 }, c(0, {}));
      if (on) lobby = setPlayForAway(lobby, 'p1', true, c(0, {}));
      return start(lobby, 'p1', { sessionId: 's1', seed: 3 }, c(0, {}));
    };
    const log = (l: Lobby) => (l.session!.state as S).log;
    const [first, other] = ['p1', 'p2'];

    it('is the host’s to set, off until then, and shown in the snapshot', () => {
      const lobby = two(false);
      expect(snapshotFor(lobby, 'p2', {}, c(0, {})).playForAway).toBeUndefined();
      expect(() => setPlayForAway(lobby, 'p2', true, c(0, {}))).toThrow(/host/);
      const on = setPlayForAway(lobby, 'p1', true, c(0, {}));
      expect(snapshotFor(on, 'p2', {}, c(0, {})).playForAway).toBe(true);
      const seen = { p1: 0, p2: 900_000 };
      expect(runTimers(lobby, c(900_000, seen))).toBe(lobby);
    });

    it('waits three minutes from when they were last here, then plays and says so', () => {
      const lobby = two();
      const seen = (now: number) => ({ [first!]: 20_000, [other!]: now });
      const due = 20_000 + AWAY_TURN_MS;
      expect(nextTimerAt(lobby, c(due - 1, seen(due - 1)))).toBe(due);
      expect(runTimers(lobby, c(due - 1, seen(due - 1)))).toBe(lobby);
      const played = runTimers(lobby, c(due, seen(due)));
      expect(log(played)).toEqual([first]);
      expect(played.chat.some((m) => m.text.includes(`{${first}} is away`))).toBe(true);

      // Their next turn is quick, and isn't announced again.
      const back = applyGameAction(
        played,
        other!,
        { sessionId: 's1', seq: played.session!.seq, action: { type: 'add' } },
        c(due + 1_000, seen(due + 1_000)),
      );
      const soon = due + 1_000 + AWAY_NEXT_MS;
      expect(runTimers(back, c(soon - 1, seen(soon - 1)))).toBe(back);
      const again = runTimers(back, c(soon, seen(soon)));
      expect(log(again)).toEqual([first, other, first]);
      expect(again.chat.filter((m) => m.text.includes('is away'))).toHaveLength(1);
      // Once they're back, it's theirs again.
      expect(runTimers(back, c(soon, { [first!]: soon, [other!]: soon }))).toBe(back);
    });

    it('never plays for someone who is here, or when nobody is', () => {
      const lobby = two();
      expect(runTimers(lobby, c(900_000, { p1: 880_000, p2: 900_000 }))).toBe(lobby);
      expect(runTimers(lobby, c(900_000, { p1: 0, p2: 0 }))).toBe(lobby);
      expect(nextTimerAt(lobby, c(900_000, { p1: 0, p2: 0 }))).toBeNull();
    });

    it('leaves races alone', () => {
      const lobby = two();
      const race = { ...c(900_000, { p1: 0, p2: 900_000 }) };
      race.games = { botty: { ...wait, realTime: true } } as unknown as Ctx['games'];
      expect(runTimers(lobby, race)).toBe(lobby);
    });
  });

  it('everyone finishing level is a draw with no winners', () => {
    const level = endGame(
      two2(),
      {
        winners: ['p1', 'p2'],
        summary: 'Level',
        reveal: null,
        recap: [],
        standings: ['p1', 'p2'].map((playerId) => ({ playerId, outcome: 'draw' as const })),
      },
      bctx(),
    );
    expect(level.results!.winners).toEqual([]);
    expect(level.history[0]!.winners).toEqual([]);
    // A game everyone won together stays won.
    const won = endGame(
      two2(),
      { winners: ['p1', 'p2'], summary: 'Solved', reveal: null, recap: [] },
      bctx(),
    );
    expect(won.results!.winners).toEqual(['p1', 'p2']);
  });
  const two2 = () =>
    start(
      setGame(lobbyWith(2), 'p1', 'counter', bctx()),
      'p1',
      { sessionId: 's1', seed: 3 },
      bctx(),
    );

  it('draws bot names at random from the free birds', () => {
    const named = (pick: number) =>
      addBot(seated(), 'p1', { newPlayerId: 'b2', palette, pick }, bctx()).players[2]!.name;
    expect(named(0)).toBe('Bot Rook');
    expect(named(0.999)).toBe('Bot Dunnock');
    expect(new Set([0.1, 0.3, 0.5, 0.7, 0.9].map(named)).size).toBe(5);
  });

  it('the host sets one level for every bot, any time, and the bots play at it', () => {
    let lobby = seated();
    expect(snapshotFor(lobby, 'p1', {}, bctx()).botLevel).toBe('normal');
    expect(() => setBotLevel(lobby, 'b1', 'hard', bctx())).toThrow(/host/);
    lobby = setBotLevel(lobby, 'p1', 'hard', bctx());
    expect(snapshotFor(lobby, 'p1', {}, bctx()).botLevel).toBe('hard');
    expect(setBotLevel(lobby, 'p1', 'hard', bctx())).toBe(lobby);

    const levels: string[] = [];
    const g = {
      botty: {
        ...botty,
        bot: (c: { view: { myTurn: boolean }; level: string }) => {
          levels.push(c.level);
          return c.view.myTurn ? { type: 'add' as const } : null;
        },
      },
    };
    let game = start(seated(), 'p1', { sessionId: 's1', seed: 3 }, { now: 0, games: g });
    game = setBotLevel(game, 'p1', 'easy', { now: 0, games: g });
    game = applyGameAction(
      game,
      'p1',
      { sessionId: 's1', seq: 0, action: { type: 'add' } },
      { now: 0, games: g },
    );
    runTimers(game, { now: 60_000, games: g });
    expect(levels.at(-1)).toBe('easy');
  });

  it('a game can set its bots’ pace from the state', () => {
    const g = { botty: { ...botty, botDelayMs: (s: S) => (s.count > 0 ? 10_000 : 100) } };
    let lobby = start(seated(), 'p1', { sessionId: 's1', seed: 3 }, { now: 0, games: g });
    lobby = applyGameAction(
      lobby,
      'p1',
      { sessionId: 's1', seq: 0, action: { type: 'add' } },
      { now: 0, games: g },
    );
    const at = nextTimerAt(lobby, { games: g, now: 0 })!;
    expect(at).toBeGreaterThanOrEqual(8_000);
    expect(at).toBeLessThanOrEqual(18_000);
  });

  it('a bot whose move is refused sits out until the game moves on', () => {
    const g = { botty: { ...botty, bot: () => ({ type: 'add' as const }) } };
    let lobby = start(seated(), 'p1', { sessionId: 's1', seed: 3 }, { now: 1_000, games: g });
    lobby = runTimers(lobby, { now: 5_000, games: g });
    expect(lobby.session!.botFailed).toEqual({ seq: 0, ids: ['b1'] });
    expect(nextTimerAt(lobby, { games: g, now: 5_000 })).toBeNull();
    expect(runTimers(lobby, { now: 9_000, games: g })).toBe(lobby);
  });

  it('bots leave with the last person', () => {
    const lobby = addBot(seated(), 'p1', { newPlayerId: 'b2', palette }, bctx());
    expect(leave(lobby, 'p1', bctx()).players).toEqual([]);
  });

  it('ending early can save the rounds played so far', () => {
    let lobby = start(seated(), 'p1', { sessionId: 's1', seed: 3 }, bctx());
    expect(snapshotFor(lobby, 'p1', {}, bctx()).canSave).toBeUndefined();
    expect(endGameEarly(lobby, 'p1', bctx(), true).status).toBe('waiting');
    lobby = add(lobby);
    expect(snapshotFor(lobby, 'p1', {}, bctx()).canSave).toBe(true);
    expect(endGameEarly(lobby, 'p1', bctx()).history).toEqual([]);
    const saved = endGameEarly(lobby, 'p1', bctx(), true);
    expect(saved.status).toBe('results');
    expect(saved.history[0]!.summary).toBe('Ended early. 1 counted');
    expect(saved.scores.p1).toEqual({ wins: 1, losses: 0, played: 1 });
  });

  it('turn-based bots keep their pace: one at a time, a moment after anyone’s last move', () => {
    // Jay and two bots take turns; reads come every 100 ms.
    let lobby = addBot(seated(), 'p1', { newPlayerId: 'b2', palette }, bctx());
    lobby = setOptions(lobby, 'p1', { target: 12 }, bctx());
    lobby = start(lobby, 'p1', { sessionId: 's1', seed: 7 }, bctx(0));
    const moves: [string, number][] = [];
    for (let now = 0; now <= 30_000 && lobby.status === 'in_game'; now += 100) {
      const session = lobby.session!;
      const s = session.state as S;
      if (s.players[s.turn] === 'p1' && now - session.movedAt! >= 500) {
        lobby = add(lobby, now);
        continue;
      }
      // The delay the platform has always used: the last move, plus 0.8 to 1.8 × 2000 drawn
      // from the session's rng at the next seq.
      const u = createRng(mixSeed(session.rngState, session.seq + 1)).next();
      const due = session.movedAt! + Math.round(BOT_DELAY_MS * (0.8 + u));
      const human = s.players[s.turn] === 'p1';
      expect(snapshotFor(lobby, 'p1', {}, bctx(now)).timerAt).toBe(
        human && now >= due ? undefined : due,
      );
      const next = runTimers(lobby, bctx(now));
      if (next === lobby) {
        expect(human || now < due).toBe(true);
        continue;
      }
      expect(now).toBe(Math.ceil(due / 100) * 100);
      const log = (next.session?.state as S | undefined)?.log ?? [];
      // Exactly one bot moved.
      if (next.status === 'in_game') expect(next.session!.seq).toBe(session.seq + 1);
      moves.push([log.at(-1) ?? 'end', now]);
      lobby = next;
    }
    expect(moves.filter(([id]) => id === 'b1').length).toBeGreaterThanOrEqual(3);
    expect(moves.filter(([id]) => id === 'b2').length).toBeGreaterThanOrEqual(3);
    expect(lobby.session?.botAt).toBeUndefined();
  });

  describe('in a real-time game', () => {
    // Everyone steps whenever they like (like Maze's ticks); bots always have a step to make.
    type R = { steps: Record<string, number> };
    const racer = (realTime: boolean) => ({
      ...counterGame,
      meta: { ...counterGame.meta, id: 'racer', maxPlayers: 4 },
      actionSchema: z.object({ type: z.literal('step') }),
      validateOptions: () => null,
      setup: ({ playerIds }: { playerIds: string[] }): R => ({
        steps: Object.fromEntries(playerIds.map((id) => [id, 0])),
      }),
      getPlayerView: (s: R, id: string) => ({ mine: s.steps[id] ?? 0 }),
      getTableView: (s: R) => s,
      applyAction: (s: R, id: string) => ({
        steps: { ...s.steps, [id]: (s.steps[id] ?? 0) + 1 },
      }),
      announce: () => [],
      getResult: () => null,
      bot: () => ({ type: 'step' as const }),
      botDelayMs: 900,
      realTime,
    });
    const play = (realTime: boolean) => {
      const g = { racer: racer(realTime) } as unknown as Ctx['games'];
      const c = (now: number): Ctx => ({ now, games: g });
      let lobby = setGame(lobbyWith(1), 'p1', 'racer', c(0));
      for (const id of ['b1', 'b2', 'b3'])
        lobby = addBot(lobby, 'p1', { newPlayerId: id, palette }, c(0));
      lobby = start(lobby, 'p1', { sessionId: 's1', seed: 3 }, c(0));
      const at: Record<string, number[]> = { b1: [], b2: [], b3: [] };
      // Jay reports every 450 ms for 20 s; each report is also a read that runs the timers.
      for (let now = 450; now <= 20_000; now += 450) {
        lobby = applyGameAction(
          lobby,
          'p1',
          { sessionId: 's1', seq: lobby.session!.seq, action: { type: 'step' } },
          c(now),
        );
        const before = (lobby.session!.state as R).steps;
        lobby = runTimers(lobby, c(now));
        const after = (lobby.session!.state as R).steps;
        for (const id of ['b1', 'b2', 'b3']) if (after[id]! > before[id]!) at[id]!.push(now);
        // Real-time bots don't set the screens' next poll.
        if (realTime) expect(nextTimerAt(lobby, { games: g, now })).not.toBeNull();
      }
      return { at, lobby };
    };

    it('every bot keeps its own pace while a person reports every 450 ms', () => {
      const { at, lobby } = play(true);
      for (const id of ['b1', 'b2', 'b3']) {
        const times = at[id]!;
        // 0.8 to 1.8 × 900 ms after its own last move, rounded up to the next read: 13 or more
        // in 20 s, and never two closer than 720 ms.
        expect(times.length).toBeGreaterThanOrEqual(13);
        for (let i = 1; i < times.length; i++)
          expect(times[i]! - times[i - 1]!).toBeGreaterThanOrEqual(720);
        expect(lobby.session!.botAt![id]).toBe(times.at(-1));
      }
    });

    it('nudges all real-time bots from reads with no human writes or game timer', () => {
      const games = { racer: racer(true) } as unknown as Ctx['games'];
      const c = (now: number): Ctx => ({ now, games });
      let lobby = setGame(lobbyWith(1), 'p1', 'racer', c(0));
      for (const id of ['b1', 'b2', 'b3'])
        lobby = addBot(lobby, 'p1', { newPlayerId: id, palette }, c(0));
      lobby = start(lobby, 'p1', { sessionId: 's1', seed: 3 }, c(0));
      for (let now = 450; now < 20000; now += 450) {
        const at = nextTimerAt(lobby, { games, now });
        if (at !== null && at <= now) lobby = runTimers(lobby, c(now));
      }
      const steps = (lobby.session!.state as R).steps;
      expect(steps.p1).toBe(0);
      for (const id of ['b1', 'b2', 'b3']) expect(steps[id]).toBeGreaterThan(10);
    });
    it('(without realTime, the bots starve: the person keeps resetting the shared clock)', () => {
      const { at } = play(false);
      expect(at.b2!.length + at.b3!.length).toBe(0);
    });
  });
});
