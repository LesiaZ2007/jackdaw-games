import type { GameRegistry } from './contract';
import { GameError } from './errors';
import {
  HOST_AWAY_MS,
  ONLINE_WINDOW_MS,
  addBot,
  endGameEarly,
  nextTimerAt,
  partialResultOf,
  snapshotFor,
  type Ctx,
  type Lobby,
  type Presence,
  type Session,
} from './lobby';
import type { ClientMessage, LobbySnapshot, LobbyStatus, TableInfo } from './protocol';
import type { Avatar, BotLevel } from './protocol';

/**
 * Separate casino tables (a lobby setting, `setTables`). Each table is a small lobby of its own
 * inside the lobby: its people, its game and options, a running game and a keeper who starts it.
 * `atTable` draws one as an ordinary `Lobby`, so choosing, starting, playing, timers, bots, results
 * and snapshots are the same code as everywhere else, and what comes out is put back.
 *
 * A person sits at one table at a time, so their chips are only ever in one game. Everything that
 * isn't about one table (chat, names, the pool of chips, history) stays the lobby's.
 */
export interface Table {
  id: string;
  /** Who chose the game and starts it. Passes on when they get up or have been away. */
  keeperId: string;
  /** Seat order; computer players too. */
  playerIds: string[];
  status: LobbyStatus;
  selectedGameId: string;
  gameOptions: Record<string, unknown>;
  botLevel?: BotLevel;
  session: Session | null;
  results: Lobby['results'];
}

const fail = (code: string, message: string): never => {
  throw new GameError(code, message);
};

const changed = (lobby: Lobby, now: number): Lobby => ({
  ...lobby,
  version: lobby.version + 1,
  lastActivityAt: now,
});

export const tableOf = (lobby: Lobby, playerId: string | null): Table | undefined =>
  playerId === null ? undefined : lobby.tables?.find((t) => t.playerIds.includes(playerId));

/** One table as a lobby of its own. */
export function atTable(lobby: Lobby, table: Table): Lobby {
  const { tables: _, ...rest } = lobby;
  const byId = new Map(lobby.players.map((p) => [p.id, p]));
  return {
    ...rest,
    hostId: table.keeperId,
    players: table.playerIds.flatMap((id) => byId.get(id) ?? []),
    status: table.status,
    selectedGameId: table.selectedGameId,
    gameOptions: table.gameOptions,
    botLevel: table.botLevel ?? lobby.botLevel,
    session: table.session,
    results: table.results,
  };
}

/**
 * Runs something on one table and puts the outcome back in the lobby. Returns the same lobby when
 * nothing changed. The table's people can change only through this file (`sit`, `standUp`).
 */
export function onTable(lobby: Lobby, tableId: string, change: (at: Lobby) => Lobby): Lobby {
  const table =
    lobby.tables?.find((t) => t.id === tableId) ?? fail('NOT_FOUND', 'That table has closed.');
  const before = atTable(lobby, table);
  const after = change(before);
  if (after === before) return lobby;
  const over = after.results && after.results !== before.results;
  const known = new Set(before.chat.map((m) => m.id));
  return {
    ...lobby,
    version: after.version,
    lastActivityAt: after.lastActivityAt,
    // Several tables share one chat, so "Game over" would sound like everyone's.
    chat: over
      ? after.chat.map((m) =>
          m.system && !known.has(m.id) && m.text.startsWith('Game over. ')
            ? { ...m, text: m.text.replace('Game over.', 'A table finished.') }
            : m,
        )
      : after.chat,
    history: after.history,
    scores: after.scores,
    ...(lobby.casino && after.casino
      ? {
          casino: {
            ...lobby.casino,
            chips: { ...lobby.casino.chips, ...after.casino.chips },
            given: { ...lobby.casino.given, ...after.casino.given },
          },
        }
      : {}),
    tables: lobby.tables!.map((t) =>
      t.id === tableId
        ? {
            ...t,
            keeperId: after.hostId,
            status: after.status,
            selectedGameId: after.selectedGameId ?? t.selectedGameId,
            gameOptions: after.gameOptions,
            ...(after.botLevel ? { botLevel: after.botLevel } : {}),
            session: after.session,
            results: after.results,
          }
        : t,
    ),
  };
}

const TABLE_MESSAGES: ReadonlySet<ClientMessage['type']> = new Set([
  'setGame',
  'setOptions',
  'start',
  'action',
  'playAgain',
  'backToLobby',
  'endGame',
  'transferHost',
  'setBotLevel',
] satisfies ClientMessage['type'][]);

/** Whether a message from someone sitting at a table is about that table, not the lobby. */
export const isTableMessage = (type: ClientMessage['type']): boolean => TABLE_MESSAGES.has(type);

const playing = (t: Table, id: string) =>
  t.status === 'in_game' && Boolean(t.session?.playerIds.includes(id));

/** Why the lobby can't be changed for this person right now: their chips are on a table. */
export function tableBusy(lobby: Lobby, playerId: string): string | null {
  const t = tableOf(lobby, playerId);
  return t && playing(t, playerId) ? 'They’re in a game. Wait until it ends.' : null;
}

function requireTables(lobby: Lobby): Table[] {
  return lobby.tables ?? fail('BAD_REQUEST', 'Everyone is playing at one table.');
}

function requireNoGames(lobby: Lobby) {
  if (lobby.tables?.some((t) => t.status === 'in_game'))
    fail('WRONG_STATUS', 'A table is still playing. Wait until every game has ended.');
}

/** The host lets everyone wander between tables, or brings them back to one. Between games only. */
export function setTables(lobby: Lobby, hostId: string, on: boolean, ctx: Ctx): Lobby {
  if (lobby.hostId !== hostId) fail('NOT_HOST', 'Only the host can do that.');
  if (!lobby.casino) fail('BAD_REQUEST', 'The casino isn’t open.');
  if (lobby.status !== 'waiting') fail('WRONG_STATUS', 'Finish this game first.');
  if (Boolean(lobby.tables) === on) return lobby;
  requireNoGames(lobby);
  const { tables: _, ...rest } = lobby;
  return changed(
    on ? { ...rest, selectedGameId: null, gameOptions: {}, tables: [] } : rest,
    ctx.now,
  );
}

function requireSeatless(lobby: Lobby, playerId: string) {
  if (!lobby.players.some((p) => p.id === playerId))
    fail('NOT_A_PLAYER', 'You are not in this lobby.');
  if (tableOf(lobby, playerId)) fail('BAD_REQUEST', 'Get up from your table first.');
}

/** Anyone on the floor opens a table for a game and keeps it. */
export function openTable(
  lobby: Lobby,
  playerId: string,
  input: { tableId: string; gameId: string },
  ctx: Ctx,
): Lobby {
  const tables = requireTables(lobby);
  requireSeatless(lobby, playerId);
  const game = ctx.games[input.gameId] ?? fail('UNKNOWN_GAME', 'That game is not available.');
  if (!game.casino) fail('BAD_REQUEST', `${game.meta.name} isn’t played in the casino.`);
  const table: Table = {
    id: input.tableId,
    keeperId: playerId,
    playerIds: [playerId],
    status: 'waiting',
    selectedGameId: input.gameId,
    gameOptions: game.defaultOptions(1),
    session: null,
    results: null,
  };
  return changed({ ...lobby, tables: [...tables, table] }, ctx.now);
}

/** Sit down at an open table. During a game they watch, and are dealt in at the next one. */
export function sit(lobby: Lobby, playerId: string, tableId: string, ctx: Ctx): Lobby {
  const tables = requireTables(lobby);
  if (tableOf(lobby, playerId)?.id === tableId) return lobby;
  requireSeatless(lobby, playerId);
  const table = tables.find((t) => t.id === tableId) ?? fail('NOT_FOUND', 'That table has closed.');
  requireRoom(table, ctx.games);
  return changed(
    {
      ...lobby,
      tables: tables.map((t) =>
        t.id === tableId ? { ...t, playerIds: [...t.playerIds, playerId] } : t,
      ),
    },
    ctx.now,
  );
}

function requireRoom(table: Table, games: GameRegistry) {
  const most = games[table.selectedGameId]?.meta.maxPlayers ?? 0;
  if (table.playerIds.length >= most) fail('LOBBY_FULL', 'That table is full.');
}

/**
 * Get up. Not while others are playing with you: the chips you staked are in their game. Alone (or
 * with only bots) the game stops there, and what was won or lost so far stands.
 */
export function standUp(lobby: Lobby, playerId: string, ctx: Ctx): Lobby {
  const table = tableOf(lobby, playerId);
  if (!table) return lobby;
  let out = lobby;
  if (playing(table, playerId)) {
    const bots = new Set(lobby.players.filter((p) => p.bot).map((p) => p.id));
    if (table.session!.playerIds.some((id) => id !== playerId && !bots.has(id)))
      fail('WRONG_STATUS', 'You can get up when this game ends.');
    out = stopGame(out, table, ctx);
  }
  return unseat(out, table.id, playerId, ctx);
}

/** Stops a table's game, keeping what was won and lost, on the record if there's enough of it. */
function stopGame(lobby: Lobby, table: Table, ctx: Ctx): Lobby {
  if (table.status !== 'in_game') return lobby;
  return onTable(lobby, table.id, (at) =>
    endGameEarly(at, at.hostId, ctx, partialResultOf(at, ctx) !== null),
  );
}

function unseat(lobby: Lobby, tableId: string, playerId: string, ctx: Ctx): Lobby {
  return tidyTables(
    changed(
      {
        ...lobby,
        tables: lobby.tables!.map((t) =>
          t.id === tableId ? { ...t, playerIds: t.playerIds.filter((id) => id !== playerId) } : t,
        ),
      },
      ctx.now,
    ),
  );
}

/** The keeper sends someone at their table back to the floor (they stay in the lobby). */
export function sendAway(lobby: Lobby, keeperId: string, playerId: string, ctx: Ctx): Lobby {
  const table = tableOf(lobby, keeperId);
  if (!table || table.keeperId !== keeperId)
    return fail('NOT_HOST', 'Only the table’s keeper can do that.');
  if (!table.playerIds.includes(playerId)) return lobby;
  if (playerId === keeperId) fail('BAD_REQUEST', 'Get up instead.');
  if (playing(table, playerId)) fail('WRONG_STATUS', 'They’re in this game. Wait until it ends.');
  return unseat(lobby, table.id, playerId, ctx);
}

/** The keeper or the host closes a table: its game stops and everyone is back on the floor. */
export function closeTable(lobby: Lobby, playerId: string, tableId: string, ctx: Ctx): Lobby {
  const table = requireTables(lobby).find((t) => t.id === tableId);
  if (!table) return lobby;
  if (playerId !== lobby.hostId && playerId !== table.keeperId)
    fail('NOT_HOST', 'Only the host or the table’s keeper can close it.');
  const stopped = stopGame(lobby, table, ctx);
  return changed({ ...stopped, tables: stopped.tables!.filter((t) => t.id !== tableId) }, ctx.now);
}

/** The keeper seats a computer player: one with nowhere to be, or else a new one. */
export function addTableBot(
  lobby: Lobby,
  keeperId: string,
  input: { newPlayerId: string; palette: Avatar[]; pick?: number },
  ctx: Ctx,
): Lobby {
  const table = tableOf(lobby, keeperId);
  if (!table || table.keeperId !== keeperId)
    return fail('NOT_HOST', 'Only the table’s keeper can do that.');
  if (table.status !== 'waiting') fail('WRONG_STATUS', 'Wait until this game ends.');
  requireRoom(table, ctx.games);
  const idle = lobby.players.find((p) => p.bot && !tableOf(lobby, p.id));
  if (idle) return sit(lobby, idle.id, table.id, ctx);
  // Seated through the lobby itself, so names and animals stay unique across every table.
  const more = addBot(
    { ...lobby, hostId: keeperId, selectedGameId: table.selectedGameId },
    keeperId,
    input,
    ctx,
  );
  return sit(
    { ...more, hostId: lobby.hostId, selectedGameId: lobby.selectedGameId },
    input.newPlayerId,
    table.id,
    ctx,
  );
}

/**
 * After anything else changed the lobby: people who left are gone from their tables, a table whose
 * keeper is gone gets another, and one with no people left closes.
 */
export function tidyTables(lobby: Lobby): Lobby {
  if (!lobby.tables) return lobby;
  if (!lobby.casino) {
    const { tables: _, ...rest } = lobby;
    return rest;
  }
  const people = new Map(lobby.players.map((p) => [p.id, p]));
  let same = true;
  const tables = lobby.tables.flatMap((t) => {
    const playerIds = t.playerIds.filter((id) => people.has(id));
    const next = playerIds.find((id) => !people.get(id)!.bot);
    if (!next) {
      same = false;
      return [];
    }
    if (playerIds.length === t.playerIds.length && playerIds.includes(t.keeperId)) return [t];
    same = false;
    return [{ ...t, playerIds, keeperId: playerIds.includes(t.keeperId) ? t.keeperId : next }];
  });
  return same ? lobby : { ...lobby, tables };
}

/** A keeper away for a minute hands the table to someone there who isn't. */
export function reassignKeepers(lobby: Lobby, presence: Presence, ctx: Ctx): Lobby {
  if (!lobby.tables?.length) return lobby;
  const seen = (id: string) => presence[id] ?? 0;
  const bots = new Set(lobby.players.filter((p) => p.bot).map((p) => p.id));
  let same = true;
  const tables = lobby.tables.map((t) => {
    if (ctx.now - seen(t.keeperId) <= HOST_AWAY_MS) return t;
    const next = t.playerIds.find(
      (id) => id !== t.keeperId && !bots.has(id) && ctx.now - seen(id) <= ONLINE_WINDOW_MS,
    );
    if (!next) return t;
    same = false;
    return { ...t, keeperId: next };
  });
  return same ? lobby : changed({ ...lobby, tables }, ctx.now);
}

/** When any table next needs a nudge (see `nextTimerAt`). */
export function nextTableTimerAt(
  lobby: Lobby,
  ctx: Pick<Ctx, 'games' | 'presence'> & { now?: number },
): number | null {
  const due = (lobby.tables ?? [])
    .map((t) => nextTimerAt(atTable(lobby, t), ctx))
    .filter((at): at is number => at !== null);
  return due.length ? Math.min(...due) : null;
}

/** Refuses the lobby changes that would pull chips out from under a running table. */
export function guardTables(lobby: Lobby, playerId: string, msg: ClientMessage): void {
  if (!lobby.tables) return;
  if (msg.type === 'setCasino') requireNoGames(lobby);
  if (msg.type === 'setGame' || msg.type === 'setOptions' || msg.type === 'start')
    fail('BAD_REQUEST', 'Open a table or sit down at one first.');
  if (msg.type === 'leave' && tableBusy(lobby, playerId))
    fail('WRONG_STATUS', 'You can leave once this game ends. Closing the tab keeps your seat.');
  if (msg.type === 'kick' && tableBusy(lobby, msg.playerId))
    fail('WRONG_STATUS', tableBusy(lobby, msg.playerId)!);
}

/**
 * What one caller sees: someone at a table gets that table as if it were the whole lobby (its
 * people, its game, its keeper as host), and everyone gets the public list of tables. A table's
 * session never leaves here except through the game's own views, as in `snapshotFor`.
 */
export function callerSnapshot(
  lobby: Lobby,
  viewerId: string | null,
  presence: Presence,
  ctx: Ctx,
): LobbySnapshot {
  const table = tableOf(lobby, viewerId);
  const snapshot = snapshotFor(table ? atTable(lobby, table) : lobby, viewerId, presence, ctx);
  if (!lobby.tables) return snapshot;
  snapshot.tables = lobby.tables.map((t): TableInfo => ({
    id: t.id,
    gameId: t.session?.gameId ?? t.results?.gameId ?? t.selectedGameId,
    status: t.status,
    keeperId: t.keeperId,
    playerIds: t.playerIds,
  }));
  if (table) {
    snapshot.tableId = table.id;
    snapshot.houseId = lobby.hostId;
    // The keeper isn't the lobby's host: only the host hears who is asking to come back in.
    delete snapshot.knocks;
    if (viewerId === lobby.hostId) {
      const knocks = snapshotFor({ ...lobby, session: null }, viewerId, presence, ctx).knocks;
      if (knocks) snapshot.knocks = knocks;
    }
  } else if (snapshot.casino) {
    // On the floor, the books follow the chips people have at their tables right now.
    const chips = { ...snapshot.casino.chips };
    for (const t of lobby.tables) {
      const rules = t.session ? ctx.games[t.session.gameId]?.casino : undefined;
      if (!t.session || !rules) continue;
      const purse = rules.purse(t.session.state);
      for (const id of t.session.playerIds) if (id in chips) chips[id] = purse[id] ?? chips[id]!;
    }
    snapshot.casino = { ...snapshot.casino, chips };
  }
  return snapshot;
}
