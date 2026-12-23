import type {
  AnyGameModule,
  GameRegistry,
  GameResult,
  LinkStatus,
  Reaction,
  Standing,
} from './contract';
import { DEFAULT_BOT_LEVEL } from './bots';
import { CASINO_MAX, casinoChips, casinoGiven, type Casino } from './casino';
import type { Table } from './tables';
import { GameError } from './errors';
import {
  CHAT_LIMIT,
  MAX_PLAYERS,
  REACTION_GAP_MS,
  REACTION_MS,
  type Avatar,
  type BotLevel,
  type ChatMessage,
  type HistoryEntry,
  type LobbySnapshot,
  type LobbyStatus,
  type ReactionKind,
  type ScoreLine,
} from './protocol';
import { createRng, mixSeed, type Rng, type RngState } from './rng';

/**
 * The lobby state machine: pure functions from (lobby, input) to a new lobby. No I/O, no clocks,
 * no randomness of its own. The caller passes `now`, fresh ids and seeds. Every function returns
 * a new object and never mutates its input. Changing transitions affects every game: ask the repo
 * first.
 */

export interface Player {
  id: string;
  name: string;
  avatar: Avatar;
  joinedAt: number;
  /** A computer player the host added (see GameModule.bot). It has no device and no seat key. */
  bot?: true;
}

export interface Session {
  id: string;
  gameId: string;
  /** Seated players for this game, in seat order. */
  playerIds: string[];
  /** The game's private full state. Never sent to clients. */
  state: unknown;
  /** Increments on every accepted action. */
  seq: number;
  startedAt: number;
  /** A 32-bit number in lobbies saved before 128-bit seeds; a 32-hex-character string now. */
  rngState: RngState;
  /** When the game last moved (an action, a timer or a bot), so bots wait a moment after it. */
  movedAt?: number;
  /** Real-time games (GameModule.realTime): when each bot last moved, by id. */
  botAt?: Record<string, number>;
  /** When the table last played for someone who's away, by id (see Lobby.playForAway). */
  awayAt?: Record<string, number>;
  /** Bots whose move the game refused at this seq: they sit it out until the game moves on. */
  botFailed?: { seq: number; ids: string[] };
  /** The game's timer threw at this seq: it isn't tried again until the game moves on. */
  timerFailed?: { seq: number };
}

/** A player the host removed: their device (hashed token) and who they were. */
export interface Removed {
  key: string;
  name: string;
  at: number;
}

/** A removed player asking to come back. `id` is random and safe to show the host. */
export interface Knock {
  id: string;
  key: string;
  name: string;
  avatar: Avatar;
  at: number;
}

/** A device the host turned away, kept out until `until`. */
export interface Blocked {
  key: string;
  until: number;
}

export interface Lobby {
  code: string;
  /** Increments on every change; clients poll with it. */
  version: number;
  createdAt: number;
  lastActivityAt: number;
  hostId: string;
  /** Seat order. */
  players: Player[];
  /** Secret: hashed device token → player id. Never sent to clients. */
  seats: Record<string, string>;
  status: LobbyStatus;
  selectedGameId: string | null;
  gameOptions: Record<string, unknown>;
  /** How well every bot at the table plays; absent means Normal (lobbies saved before levels). */
  botLevel?: BotLevel;
  /** The host's setting: play a move for someone whose phone has been away on their turn. */
  playForAway?: boolean;
  /** Casino mode: chips that stay with their owners from game to game (see casino.ts). */
  casino?: Casino;
  /** Casino mode with separate tables: one small lobby each (see tables.ts). */
  tables?: Table[];
  session: Session | null;
  results: (GameResult & { gameId: string }) | null;
  history: HistoryEntry[];
  scores: Record<string, ScoreLine>;
  chat: ChatMessage[];
  /** Recent reactions, at most one per player. Older lobby documents may not have it. */
  reactions?: Reaction[];
  /** Secret: rejoin code → whose seat it moves, and when it expires. */
  rejoinCodes: Record<string, { playerId: string; expiresAt: number }>;
  /** The host closed the lobby to new players. Seated players, rejoin codes and bots still work. */
  locked?: boolean;
  /** Secret (never in a snapshot): devices of players the host removed, newest last (30). */
  removed?: Removed[];
  /** Removed players asking back in, newest last (5). Only the host's snapshot shows them. */
  knocks?: Knock[];
  /** Secret: devices the host turned away for `BLOCK_MS` (30). */
  blocked?: Blocked[];
  /** Secret: devices the host said yes to; their next join gets in, even when locked (5). */
  allowed?: string[];
}

export const HOST_AWAY_MS = 60_000;
/** How long a turned-away player is blocked, how long a knock waits, and the lists' caps. */
export const BLOCK_MS = 10 * 60_000;
export const KNOCK_TTL_MS = 10 * 60_000;
export const REMOVED_LIMIT = 30;
export const BLOCKED_LIMIT = 30;
export const KNOCK_LIMIT = 5;
export const ALLOWED_LIMIT = 5;
/** A repeated knock only rewrites the lobby when its time is this old (clients retry often). */
const KNOCK_REFRESH_MS = 60_000;
export const ONLINE_WINDOW_MS = 45_000;
/** With `playForAway`: how long a turn waits for someone who's away, and each one after that. */
export const AWAY_TURN_MS = 3 * 60_000;
export const AWAY_NEXT_MS = 8_000;
export const REJOIN_CODE_TTL_MS = 10 * 60_000;
export const HISTORY_LIMIT = 200;
/** How many recent games each poll carries. */
export const SNAPSHOT_HISTORY = 10;

/** Last-seen times by player id (and `tv:<id>` for displays), kept outside the lobby document. */
export type Presence = Record<string, number>;

export interface Ctx {
  now: number;
  games: GameRegistry;
  /** Who was last seen when, for `playForAway`. Without it nobody counts as away. */
  presence?: Presence;
}

/** What asking for the next deadline needs. */
type TimerCtx = Pick<Ctx, 'games' | 'presence'> & { now?: number };

const fail = (code: string, message: string): never => {
  throw new GameError(code, message);
};

function touch(lobby: Lobby, now: number): Lobby {
  return { ...lobby, version: lobby.version + 1, lastActivityAt: now };
}

/**
 * Posts system lines in chat. Write players as `{playerId}`; their names now are kept with the
 * line so it still reads right after they leave. Ids are unique even once the chat is full and
 * old lines drop off the front.
 */
function say(lobby: Lobby, lines: string[], now: number): Lobby {
  if (lines.length === 0) return lobby;
  const known = new Map(lobby.players.map((p) => [p.id, p.name]));
  const used = new Set(lobby.chat.map((m) => m.id));
  const messages = lines.map((text, i): ChatMessage => {
    const names: Record<string, string> = {};
    for (const [, id] of text.matchAll(/\{([A-Za-z0-9_-]+)\}/g)) {
      const name = known.get(id!);
      if (name) names[id!] = name;
    }
    let n = lobby.chat.length + i;
    while (used.has(`sys-${lobby.version}-${n}`)) n++;
    const id = `sys-${lobby.version}-${n}`;
    used.add(id);
    return {
      id,
      system: true,
      text,
      at: now,
      ...(Object.keys(names).length > 0 ? { names } : {}),
    };
  });
  return { ...lobby, chat: [...lobby.chat, ...messages].slice(-CHAT_LIMIT) };
}

/**
 * A name reduced to what a person would see: compatibility-normalized (full-width letters become
 * plain ones), case-folded, with all spacing and invisible characters removed.
 */
function nameSkeleton(name: string): string {
  return name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\p{C}]+/gu, '');
}

/** Names starting "Bot " are for computer players. */
function looksLikeBot(name: string): boolean {
  return /^bot\s/u.test(
    name
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[\p{C}]+/gu, '')
      .trimStart(),
  );
}

function takenBy(players: { id: string; name: string }[], name: string, playerId?: string | null) {
  const wanted = nameSkeleton(name);
  return players.find((p) => p.id !== playerId && nameSkeleton(p.name) === wanted);
}

/**
 * Why this name can't be used, or null if it can: someone other than `playerId` already has it
 * (ignoring case, spacing and look-alike forms of letters), or it starts with "Bot ", which is
 * for computer players. Screens use it to explain before sending.
 */
export function nameClash(
  players: { id: string; name: string }[],
  name: string,
  playerId?: string | null,
): string | null {
  if (looksLikeBot(name)) return 'Names starting with “Bot” are for computer players.';
  const clash = takenBy(players, name, playerId);
  return clash ? `Someone at the table is already called ${clash.name}.` : null;
}

function requireFreeName(lobby: Lobby, name: string, playerId?: string) {
  const why = nameClash(lobby.players, name, playerId);
  if (why) fail('NAME_TAKEN', why);
}

function requireHost(lobby: Lobby, playerId: string) {
  if (lobby.hostId !== playerId) fail('NOT_HOST', 'Only the host can do that.');
}

function requireStatus(lobby: Lobby, ...allowed: LobbyStatus[]) {
  if (!allowed.includes(lobby.status)) {
    const why: Record<LobbyStatus, string> = {
      waiting: 'the lobby is waiting',
      in_game: 'a game is running',
      results: 'the results are showing',
    };
    fail('WRONG_STATUS', `You can't do that while ${why[lobby.status]}.`);
  }
}

function requirePlayer(lobby: Lobby, playerId: string): Player {
  return (
    lobby.players.find((p) => p.id === playerId) ??
    fail('NOT_A_PLAYER', 'You are not in this lobby.')
  );
}

function gameFor(ctx: Ctx, gameId: string | null): AnyGameModule {
  if (!gameId) return fail('NO_GAME', 'Pick a game first.');
  return ctx.games[gameId] ?? fail('UNKNOWN_GAME', 'That game is not available.');
}

/**
 * Pick an avatar no one else has, preferring the requested one: first one whose crest and tint
 * are both free, then a free crest with a free tint from the palette (players who chose their own
 * can use up palette pairs), then any crest and tint pair no one has.
 */
function freeAvatar(lobby: Lobby, wanted: Avatar | undefined, palette: Avatar[]): Avatar {
  const crests = new Set(lobby.players.map((p) => p.avatar.crest));
  const tints = new Set(lobby.players.map((p) => p.avatar.tint));
  const taken = (a: Avatar) => crests.has(a.crest) || tints.has(a.tint);
  if (wanted && !taken(wanted)) return wanted;
  const fromPalette = palette.find((a) => !taken(a));
  if (fromPalette) return fromPalette;
  const freeCrest = palette.find((a) => !crests.has(a.crest))?.crest;
  const freeTint = palette.find((a) => !tints.has(a.tint))?.tint;
  if (freeCrest && freeTint) return { crest: freeCrest, tint: freeTint };
  const same = (a: Avatar, b: Avatar) => a.crest === b.crest && a.tint === b.tint;
  for (const { crest } of palette) {
    for (const { tint } of palette) {
      const pair = { crest, tint };
      if (!lobby.players.some((p) => same(p.avatar, pair))) return pair;
    }
  }
  return wanted ?? palette[0] ?? { crest: 'jackdaw', tint: 'ink' };
}

// ── Creating and joining ────────────────────────────────────────────────────────────────────

export interface NewLobbyInput {
  code: string;
  hostId: string;
  hostName: string;
  hostAvatar: Avatar;
  tokenKey: string;
  gameId?: string;
}

/** A new lobby with its creator as host. Coming from the catalog preselects `gameId`. */
export function createLobby(input: NewLobbyInput, ctx: Ctx): Lobby {
  let lobby: Lobby = {
    code: input.code,
    version: 1,
    createdAt: ctx.now,
    lastActivityAt: ctx.now,
    hostId: input.hostId,
    players: [
      { id: input.hostId, name: input.hostName, avatar: input.hostAvatar, joinedAt: ctx.now },
    ],
    seats: { [input.tokenKey]: input.hostId },
    status: 'waiting',
    selectedGameId: null,
    gameOptions: {},
    session: null,
    results: null,
    history: [],
    scores: {},
    chat: [],
    rejoinCodes: {},
  };
  if (input.gameId) lobby = setGame(lobby, input.hostId, input.gameId, ctx);
  return lobby;
}

export function playerIdForToken(lobby: Lobby, tokenKey: string): string | null {
  return lobby.seats[tokenKey] ?? null;
}

const BLOCKED_MESSAGE = 'The host has blocked you from this lobby for a few minutes.';
const ASK_HOST_MESSAGE =
  "The host removed you from this lobby. They've been asked whether to let you back in.";

/**
 * Why a device without a seat is turned away because the host removed it, or null if it isn't
 * (never removed, or the host said yes to it). A block that has run out reads as "ask the host".
 */
function removedRefusal(lobby: Lobby, key: string, now: number) {
  if ((lobby.allowed ?? []).includes(key)) return null;
  if ((lobby.blocked ?? []).some((b) => b.key === key && b.until > now))
    return { code: 'BLOCKED', message: BLOCKED_MESSAGE };
  if ((lobby.removed ?? []).some((r) => r.key === key))
    return { code: 'ASK_HOST', message: ASK_HOST_MESSAGE };
  return null;
}

/** The host's answer to a removed player asking back in (see `joinOrKnock`). */
export function answerKnock(
  lobby: Lobby,
  hostId: string,
  knockId: string,
  allow: boolean,
  ctx: Ctx,
): Lobby {
  requireHost(lobby, hostId);
  const knock = (lobby.knocks ?? []).find((k) => k.id === knockId);
  if (!knock) return fail('KNOCK_GONE', 'That request is no longer there.');
  const knocks = (lobby.knocks ?? []).filter((k) => k.id !== knockId);
  if (allow) {
    return touch(
      {
        ...lobby,
        knocks,
        removed: (lobby.removed ?? []).filter((r) => r.key !== knock.key),
        blocked: (lobby.blocked ?? []).filter((b) => b.key !== knock.key),
        allowed: [...(lobby.allowed ?? []).filter((k) => k !== knock.key), knock.key].slice(
          -ALLOWED_LIMIT,
        ),
      },
      ctx.now,
    );
  }
  const blocked = [
    ...(lobby.blocked ?? []).filter((b) => b.until > ctx.now && b.key !== knock.key),
    { key: knock.key, until: ctx.now + BLOCK_MS },
  ].slice(-BLOCKED_LIMIT);
  return touch({ ...lobby, knocks, blocked }, ctx.now);
}

/**
 * Like `join`, but a removed player's attempt is kept: the lobby comes back with their knock
 * recorded (for the host to answer) and a `refusal` for the caller to throw once it has saved
 * that lobby. Clients retry every few seconds, so a repeat changes nothing (no version bump, no
 * chat line) until the knock is a minute old. Anything else `join` refuses still throws.
 */
export function joinOrKnock(
  lobby: Lobby,
  input: JoinInput & { knockId: string },
  ctx: Ctx,
): { lobby: Lobby; playerId: string | null; refusal?: { code: string; message: string } } {
  if (playerIdForToken(lobby, input.tokenKey)) return join(lobby, input, ctx);
  const refusal = removedRefusal(lobby, input.tokenKey, ctx.now);
  if (!refusal) return join(lobby, input, ctx);
  if (refusal.code === 'BLOCKED') return { lobby, playerId: null, refusal };
  requireFreeName(lobby, input.name);
  const live = (lobby.knocks ?? []).filter((k) => ctx.now - k.at < KNOCK_TTL_MS);
  const mine = live.find((k) => k.key === input.tokenKey);
  const avatar = input.avatar ?? input.palette[0] ?? { crest: 'jackdaw', tint: 'ink' };
  if (
    mine &&
    mine.name === input.name &&
    mine.avatar.crest === avatar.crest &&
    mine.avatar.tint === avatar.tint &&
    ctx.now - mine.at < KNOCK_REFRESH_MS &&
    live.length === (lobby.knocks ?? []).length
  )
    return { lobby, playerId: null, refusal };
  const knock: Knock = {
    id: mine?.id ?? input.knockId,
    key: input.tokenKey,
    name: input.name,
    avatar,
    at: ctx.now,
  };
  const knocks = [...live.filter((k) => k.key !== input.tokenKey), knock].slice(-KNOCK_LIMIT);
  return { lobby: touch({ ...lobby, knocks }, ctx.now), playerId: null, refusal };
}

/** The host opens or closes the lobby to new players. Anyone already seated is unaffected. */
export function setLocked(lobby: Lobby, hostId: string, locked: boolean, ctx: Ctx): Lobby {
  requireHost(lobby, hostId);
  if (Boolean(lobby.locked) === locked) return lobby;
  return say(
    touch({ ...lobby, locked }, ctx.now),
    [locked ? 'The host locked the lobby.' : 'The host unlocked the lobby.'],
    ctx.now,
  );
}

export interface JoinInput {
  tokenKey: string;
  /** Used only when this token has no seat yet. */
  newPlayerId: string;
  name: string;
  avatar?: Avatar;
  /** Avatars to fall back on when the requested one is taken. */
  palette: Avatar[];
}

/**
 * A device joins. A token that already has a seat reclaims it, even mid-game. A new token takes
 * the next seat. During a game, newcomers watch the table and are seated at the next game.
 */
export function join(lobby: Lobby, input: JoinInput, ctx: Ctx): { lobby: Lobby; playerId: string } {
  const existing = playerIdForToken(lobby, input.tokenKey);
  if (existing) return { lobby, playerId: existing };
  const removed = removedRefusal(lobby, input.tokenKey, ctx.now);
  if (removed) fail(removed.code, removed.message);
  // The host's explicit yes lets one device in even while the lobby is locked.
  const allowed = (lobby.allowed ?? []).includes(input.tokenKey);
  if (lobby.locked && !allowed) fail('LOCKED', 'This lobby is locked. Ask the host to unlock it.');
  if (lobby.players.length >= MAX_PLAYERS)
    fail('LOBBY_FULL', `This lobby is full (${MAX_PLAYERS} players).`);
  requireFreeName(lobby, input.name);
  // Everyone left (so the host is gone too): whoever comes in next runs the lobby.
  const hostless = !lobby.players.some((p) => p.id === lobby.hostId);
  const player: Player = {
    id: input.newPlayerId,
    name: input.name,
    avatar: freeAvatar(lobby, input.avatar, input.palette),
    joinedAt: ctx.now,
  };
  const next = touch(
    {
      ...lobby,
      players: [...lobby.players, player],
      seats: { ...lobby.seats, [input.tokenKey]: player.id },
      hostId: hostless ? player.id : lobby.hostId,
      ...(allowed ? { allowed: (lobby.allowed ?? []).filter((k) => k !== input.tokenKey) } : {}),
    },
    ctx.now,
  );
  return { lobby: say(next, [`{${player.id}} joined.`], ctx.now), playerId: player.id };
}

/** Names for computer players, drawn at random from those free: "Bot Wren", "Bot Rook"… */
export const BOT_NAMES = [
  'Wren',
  'Rook',
  'Magpie',
  'Robin',
  'Finch',
  'Heron',
  'Starling',
  'Linnet',
  'Plover',
  'Kestrel',
  'Lark',
  'Thrush',
  'Siskin',
  'Curlew',
  'Dunnock',
].map((bird) => `Bot ${bird}`);

/**
 * The host seats a computer player in the next free seat (2026-10-24). It plays through
 * the chosen game's `bot`; the host removes it like anyone else. Its bird is drawn from the free
 * names by `pick` (in [0, 1), from the caller).
 */
export function addBot(
  lobby: Lobby,
  hostId: string,
  input: { newPlayerId: string; palette: Avatar[]; pick?: number },
  ctx: Ctx,
): Lobby {
  requireHost(lobby, hostId);
  requireStatus(lobby, 'waiting');
  if (lobby.players.length >= MAX_PLAYERS)
    fail('LOBBY_FULL', `This lobby is full (${MAX_PLAYERS} players).`);
  const game = lobby.selectedGameId ? ctx.games[lobby.selectedGameId] : undefined;
  if (game && !game.bot)
    fail('NO_BOTS', `${game.meta.name} can’t be played with computer players yet.`);
  const free = BOT_NAMES.filter((n) => !takenBy(lobby.players, n));
  const name = free.length
    ? free[Math.min(free.length - 1, Math.floor((input.pick ?? 0) * free.length))]!
    : `Bot ${lobby.players.length + 1}`;
  const player: Player = {
    id: input.newPlayerId,
    name,
    avatar: freeAvatar(lobby, undefined, input.palette),
    joinedAt: ctx.now,
    bot: true,
  };
  const next = touch({ ...lobby, players: [...lobby.players, player] }, ctx.now);
  return say(next, [`{${player.id}} sat down to play.`], ctx.now);
}

/**
 * The host sets how well the bots play, all of them at once (2026-10-24: "set difficulty
 * level with bots", then "game wide, not bot specific"). Any time, mid-game too: they play their
 * next moves at the new level.
 */
export function setBotLevel(lobby: Lobby, hostId: string, level: BotLevel, ctx: Ctx): Lobby {
  requireHost(lobby, hostId);
  if ((lobby.botLevel ?? DEFAULT_BOT_LEVEL) === level) return lobby;
  return touch({ ...lobby, botLevel: level }, ctx.now);
}

/**
 * The host decides what happens on the turn of someone whose phone has gone dark: wait for them
 * (the default), or have the table play for them (see `nextAway`). Any time, mid-game too.
 */
export function setPlayForAway(lobby: Lobby, hostId: string, on: boolean, ctx: Ctx): Lobby {
  requireHost(lobby, hostId);
  if (Boolean(lobby.playForAway) === on) return lobby;
  return touch({ ...lobby, playForAway: on }, ctx.now);
}

/** A casino with everyone at the table now written down, chips and all they were given. */
function casinoBooks(lobby: Lobby, casino: Casino): Casino {
  const ids = lobby.players.map((p) => p.id);
  return {
    ...casino,
    chips: Object.fromEntries(ids.map((id) => [id, casinoChips(casino, id)])),
    given: Object.fromEntries(ids.map((id) => [id, casinoGiven(casino, id)])),
  };
}

/**
 * The host opens the casino, deals everyone a fresh pool, or closes it (null). Between games only.
 * A chosen game that can't be played for the lobby's chips is put back on the shelf.
 */
export function setCasino(lobby: Lobby, hostId: string, pool: number | null, ctx: Ctx): Lobby {
  requireHost(lobby, hostId);
  requireStatus(lobby, 'waiting');
  if (pool === null) {
    if (!lobby.casino) return lobby;
    const { casino: _, ...rest } = lobby;
    return say(touch(rest, ctx.now), ['The casino is closed.'], ctx.now);
  }
  const fits = lobby.selectedGameId === null || ctx.games[lobby.selectedGameId]?.casino;
  const next = touch(
    {
      ...lobby,
      ...(fits ? {} : { selectedGameId: null, gameOptions: {} }),
      casino: { pool, refill: lobby.casino?.refill ?? false, chips: {}, given: {} },
    },
    ctx.now,
  );
  return say(next, [`Casino mode: everyone has ${pool} play chips.`], ctx.now);
}

/** Whether a player too short for the next game is staked again, or sits out until the host gives. */
export function setCasinoRefill(lobby: Lobby, hostId: string, on: boolean, ctx: Ctx): Lobby {
  requireHost(lobby, hostId);
  const casino = lobby.casino ?? fail('BAD_REQUEST', 'The casino isn’t open.');
  if (casino.refill === on) return lobby;
  return touch({ ...lobby, casino: { ...casino, refill: on } }, ctx.now);
}

/** The host hands everyone more chips. Players in a running game get them at the table. */
export function giveChips(lobby: Lobby, hostId: string, amount: number, ctx: Ctx): Lobby {
  requireHost(lobby, hostId);
  if (!lobby.casino) return fail('BAD_REQUEST', 'The casino isn’t open.');
  const books = casinoBooks(lobby, lobby.casino);
  const add = (from: Record<string, number>) =>
    Object.fromEntries(
      Object.entries(from).map(([id, n]) => [id, Math.min(CASINO_MAX, n + amount)]),
    );
  const casino: Casino = { ...books, chips: add(books.chips), given: add(books.given) };
  // The seq moves on so every screen draws the new chips.
  const richer = (session: Session | null) => {
    const rules = session ? gameFor(ctx, session.gameId).casino : undefined;
    return session && rules
      ? { ...session, state: rules.give(session.state, amount), seq: session.seq + 1 }
      : session;
  };
  const next = touch(
    {
      ...lobby,
      casino,
      session: richer(lobby.session),
      ...(lobby.tables
        ? { tables: lobby.tables.map((t) => ({ ...t, session: richer(t.session) })) }
        : {}),
    },
    ctx.now,
  );
  return say(next, [`The house gave everyone ${amount} play chips.`], ctx.now);
}

/** The lobby's books with a table's chips handed back, as the game leaves it. */
function cashOut(lobby: Lobby, ctx: Pick<Ctx, 'games'>): Casino | undefined {
  const session = lobby.session;
  const rules = session ? ctx.games[session.gameId]?.casino : undefined;
  if (!lobby.casino || !session || !rules) return lobby.casino;
  const books = casinoBooks(lobby, lobby.casino);
  const purse = rules.purse(session.state);
  const chips = { ...books.chips };
  for (const id of session.playerIds) if (id in chips) chips[id] = purse[id] ?? chips[id]!;
  return { ...books, chips };
}

/** Remove a player outright (leave or kick). Only outside games, so no game loses a seat. */
function removePlayer(lobby: Lobby, playerId: string, ctx: Ctx): Lobby {
  let players = lobby.players.filter((p) => p.id !== playerId);
  // Bots don't keep a lobby going on their own.
  if (!players.some((p) => !p.bot)) players = [];
  const seats = Object.fromEntries(Object.entries(lobby.seats).filter(([, id]) => id !== playerId));
  const rejoinCodes = Object.fromEntries(
    Object.entries(lobby.rejoinCodes).filter(([, r]) => r.playerId !== playerId),
  );
  let hostId = lobby.hostId;
  const people = players.filter((p) => !p.bot);
  if (hostId === playerId && people.length > 0) {
    hostId = people.reduce((a, b) => (b.joinedAt < a.joinedAt ? b : a)).id;
  }
  return touch({ ...lobby, players, seats, rejoinCodes, hostId }, ctx.now);
}

export function leave(lobby: Lobby, playerId: string, ctx: Ctx): Lobby {
  requirePlayer(lobby, playerId);
  if (lobby.status === 'in_game' && lobby.session?.playerIds.includes(playerId)) {
    fail('WRONG_STATUS', 'You can leave once this game ends. Closing the tab keeps your seat.');
  }
  const after = removePlayer(say(lobby, [`{${playerId}} left.`], ctx.now), playerId, ctx);
  return after.hostId !== lobby.hostId && after.players.length > 0
    ? say(after, [`{${after.hostId}} is now the host.`], ctx.now)
    : after;
}

export function kick(lobby: Lobby, hostId: string, playerId: string, ctx: Ctx): Lobby {
  requireHost(lobby, hostId);
  requirePlayer(lobby, playerId);
  if (playerId === hostId) fail('BAD_REQUEST', "You can't remove yourself. Use Leave instead.");
  if (lobby.status === 'in_game' && lobby.session?.playerIds.includes(playerId)) {
    fail('WRONG_STATUS', 'Players in the current game can be removed once it ends.');
  }
  // Remember their devices: coming back means asking the host (a bot has no device).
  const name = lobby.players.find((p) => p.id === playerId)?.name ?? '';
  const gone = Object.entries(lobby.seats)
    .filter(([, id]) => id === playerId)
    .map(([key]): Removed => ({ key, name, at: ctx.now }));
  const goneKeys = new Set(gone.map((r) => r.key));
  const removed = [...(lobby.removed ?? []).filter((r) => !goneKeys.has(r.key)), ...gone].slice(
    -REMOVED_LIMIT,
  );
  return removePlayer(
    say({ ...lobby, removed }, [`{${playerId}} was removed by the host.`], ctx.now),
    playerId,
    ctx,
  );
}

export function transferHost(lobby: Lobby, hostId: string, playerId: string, ctx: Ctx): Lobby {
  requireHost(lobby, hostId);
  requirePlayer(lobby, playerId);
  if (playerId === hostId) return lobby;
  if (lobby.players.find((p) => p.id === playerId)?.bot)
    fail('BAD_REQUEST', 'A computer player can’t be the host.');
  return say(
    touch({ ...lobby, hostId: playerId }, ctx.now),
    [`{${playerId}} is now the host.`],
    ctx.now,
  );
}

/**
 * If the host has been away for more than 60 seconds, hand host to the longest-connected
 * player who is online now. Returns the same object when nothing changes.
 */
export function reassignHostIfAway(lobby: Lobby, presence: Presence, ctx: Ctx): Lobby {
  const seen = (id: string) => presence[id] ?? 0;
  if (ctx.now - seen(lobby.hostId) <= HOST_AWAY_MS) return lobby;
  const online = lobby.players.filter(
    (p) => p.id !== lobby.hostId && ctx.now - seen(p.id) <= ONLINE_WINDOW_MS,
  );
  if (online.length === 0) return lobby;
  const next = online.reduce((a, b) => (b.joinedAt < a.joinedAt ? b : a));
  return say(
    touch({ ...lobby, hostId: next.id }, ctx.now),
    [`{${next.id}} is now the host.`],
    ctx.now,
  );
}

export function rename(lobby: Lobby, playerId: string, name: string, ctx: Ctx): Lobby {
  requirePlayer(lobby, playerId);
  requireFreeName(lobby, name, playerId);
  return touch(
    { ...lobby, players: lobby.players.map((p) => (p.id === playerId ? { ...p, name } : p)) },
    ctx.now,
  );
}

export function setAvatar(lobby: Lobby, playerId: string, avatar: Avatar, ctx: Ctx): Lobby {
  requirePlayer(lobby, playerId);
  const clash = lobby.players.find(
    (p) => p.id !== playerId && (p.avatar.crest === avatar.crest || p.avatar.tint === avatar.tint),
  );
  if (clash)
    fail(
      'AVATAR_TAKEN',
      `${clash.name} already has that ${clash.avatar.crest === avatar.crest ? 'crest' : 'colour'}.`,
    );
  return touch(
    { ...lobby, players: lobby.players.map((p) => (p.id === playerId ? { ...p, avatar } : p)) },
    ctx.now,
  );
}

// ── Chat and rejoin codes ───────────────────────────────────────────────────────────────────

export function chat(
  lobby: Lobby,
  playerId: string,
  text: string,
  messageId: string,
  ctx: Ctx,
): Lobby {
  requirePlayer(lobby, playerId);
  const message: ChatMessage = { id: messageId, playerId, text, at: ctx.now };
  return touch({ ...lobby, chat: [...lobby.chat, message].slice(-CHAT_LIMIT) }, ctx.now);
}

/** A one-time code that moves this player's seat to another device. Replaces any older code. */
export function createRejoinCode(lobby: Lobby, playerId: string, code: string, ctx: Ctx): Lobby {
  requirePlayer(lobby, playerId);
  const rejoinCodes = Object.fromEntries(
    Object.entries(lobby.rejoinCodes).filter(
      ([, r]) => r.playerId !== playerId && r.expiresAt > ctx.now,
    ),
  );
  rejoinCodes[code] = { playerId, expiresAt: ctx.now + REJOIN_CODE_TTL_MS };
  return touch({ ...lobby, rejoinCodes }, ctx.now);
}

/** Reactions still on the table at `now`. */
export function liveReactions(lobby: Lobby, now: number): Reaction[] {
  return (lobby.reactions ?? []).filter((r) => now - r.at < REACTION_MS);
}

/**
 * A quick reaction that pops over this player's seat for everyone. Each player has at most one
 * on the table; sending again within 800ms is quietly ignored, as in Avalon.
 */
export function react(
  lobby: Lobby,
  playerId: string,
  kind: ReactionKind,
  reactionId: string,
  ctx: Ctx,
): Lobby {
  requirePlayer(lobby, playerId);
  const live = liveReactions(lobby, ctx.now);
  const last = live.find((r) => r.playerId === playerId);
  if (last && ctx.now - last.at < REACTION_GAP_MS) return lobby;
  const reaction: Reaction = { id: reactionId, playerId, kind, at: ctx.now };
  return touch(
    { ...lobby, reactions: [...live.filter((r) => r.playerId !== playerId), reaction] },
    ctx.now,
  );
}

/** Moves the seat to `tokenKey`. The old device loses it. */
export function redeemRejoinCode(
  lobby: Lobby,
  code: string,
  tokenKey: string,
  ctx: Ctx,
): { lobby: Lobby; playerId: string } {
  const entry = lobby.rejoinCodes[code];
  if (!entry || entry.expiresAt <= ctx.now || !lobby.players.some((p) => p.id === entry.playerId)) {
    fail('REJOIN_INVALID', 'That rejoin code is wrong or has expired.');
  }
  const { playerId } = entry!;
  const refusal = removedRefusal(lobby, tokenKey, ctx.now);
  if (refusal) fail(refusal.code, refusal.message);
  // A device holds one seat. Taking another would strand its old one with no device behind it.
  const current = playerIdForToken(lobby, tokenKey);
  if (current === playerId) return { lobby, playerId };
  if (current) {
    const name = lobby.players.find((p) => p.id === current)?.name ?? 'someone';
    fail('REJOIN_INVALID', `This device is already ${name} here. Leave first, then use the code.`);
  }
  const seats = Object.fromEntries(Object.entries(lobby.seats).filter(([, id]) => id !== playerId));
  seats[tokenKey] = playerId;
  const rejoinCodes = { ...lobby.rejoinCodes };
  delete rejoinCodes[code];
  const next = touch({ ...lobby, seats, rejoinCodes }, ctx.now);
  return { lobby: say(next, [`{${playerId}} is back, on a new device.`], ctx.now), playerId };
}

// ── Choosing and running a game ─────────────────────────────────────────────────────────────

/** Host picks a game (or clears it). Options reset to that game's defaults for this many players. */
export function setGame(lobby: Lobby, hostId: string, gameId: string | null, ctx: Ctx): Lobby {
  requireHost(lobby, hostId);
  requireStatus(lobby, 'waiting');
  if (gameId === null) return touch({ ...lobby, selectedGameId: null, gameOptions: {} }, ctx.now);
  const game = gameFor(ctx, gameId);
  if (gameId === lobby.selectedGameId) return lobby;
  if (lobby.casino && !game.casino)
    fail('BAD_REQUEST', `${game.meta.name} isn’t played in the casino. Close the casino first.`);
  return touch(
    { ...lobby, selectedGameId: gameId, gameOptions: game.defaultOptions(lobby.players.length) },
    ctx.now,
  );
}

/**
 * The lobby's options for a game, with the game's defaults filling any it doesn't have, so a
 * lobby saved before a game gained an option still starts (and shows the new option's default).
 */
function optionsWithDefaults(lobby: Lobby, game: AnyGameModule): Record<string, unknown> {
  return { ...game.defaultOptions(lobby.players.length), ...lobby.gameOptions };
}

export function setOptions(
  lobby: Lobby,
  hostId: string,
  options: Record<string, unknown>,
  ctx: Ctx,
): Lobby {
  requireHost(lobby, hostId);
  requireStatus(lobby, 'waiting');
  const game = gameFor(ctx, lobby.selectedGameId);
  const parsed = game.optionsSchema.safeParse({ ...optionsWithDefaults(lobby, game), ...options });
  if (!parsed.success)
    fail('BAD_OPTIONS', parsed.error.issues[0]?.message ?? 'Those options are not valid.');
  return touch({ ...lobby, gameOptions: parsed.data as Record<string, unknown> }, ctx.now);
}

/** Why the selected game can't start with the current players and options, or null if it can. */
export function startBlocker(lobby: Lobby, ctx: Pick<Ctx, 'games'>): string | null {
  if (!lobby.selectedGameId) return 'Pick a game first.';
  const game = ctx.games[lobby.selectedGameId];
  if (!game) return 'That game is not available.';
  const n = lobby.players.length;
  const { minPlayers, maxPlayers } = game.meta;
  if (n < minPlayers || n > maxPlayers) {
    return minPlayers === maxPlayers
      ? `Needs exactly ${minPlayers} players.`
      : `Needs ${minPlayers} to ${maxPlayers} players.`;
  }
  if (!game.bot && lobby.players.some((p) => p.bot))
    return `${game.meta.name} can’t be played with computer players yet. Remove them first.`;
  const parsed = game.optionsSchema.safeParse(optionsWithDefaults(lobby, game));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Those options are not valid.';
  const wrong = game.validateOptions?.(parsed.data, n);
  if (wrong) return wrong;
  if (!lobby.casino) return null;
  if (!game.casino) return `${game.meta.name} isn’t played in the casino.`;
  const least = game.casino.least(parsed.data);
  const casino = lobby.casino;
  const able = lobby.players.filter((p) => casinoChips(casino, p.id) >= least).length;
  if (casino.refill || able >= minPlayers) return null;
  return minPlayers === 1
    ? `Nobody has the ${least} chips it takes. The host can hand out more.`
    : `Needs ${minPlayers} players with ${least} chips or more. The host can hand out more.`;
}

export interface StartInput {
  sessionId: string;
  /** A number (older callers, tests) or 32 hex characters (what the runtime uses). */
  seed: RngState;
  /** For a linked game: what the runtime's `GameLink.start` returned. */
  linked?: unknown;
}

export function start(lobby: Lobby, hostId: string, input: StartInput, ctx: Ctx): Lobby {
  requireHost(lobby, hostId);
  requireStatus(lobby, 'waiting');
  return beginSession(lobby, input, ctx);
}

function beginSession(lobby: Lobby, input: StartInput, ctx: Ctx): Lobby {
  const blocker = startBlocker(lobby, ctx);
  if (blocker) fail('PLAYER_COUNT', blocker);
  const game = gameFor(ctx, lobby.selectedGameId);
  const options = game.optionsSchema.parse(optionsWithDefaults(lobby, game));
  if (game.linked && input.linked === undefined)
    fail('NOT_SET_UP', `${game.meta.name} isn't set up on this server yet.`);
  const rng = createRng(input.seed);
  const playerIds = lobby.players.map((p) => p.id);
  let casino = lobby.casino && casinoBooks(lobby, lobby.casino);
  if (casino?.refill && game.casino) {
    const least = game.casino.least(options);
    const stake = Math.max(least, Math.floor(casino.pool / 2));
    const short = playerIds.filter((id) => casino!.chips[id]! < least);
    const staked = (from: Record<string, number>) => ({
      ...from,
      ...Object.fromEntries(short.map((id) => [id, from[id]! + stake])),
    });
    casino = { ...casino, chips: staked(casino.chips), given: staked(casino.given) };
  }
  const state = game.setup({
    playerIds,
    options,
    rng,
    now: ctx.now,
    linked: input.linked,
    ...(casino ? { purse: { ...casino.chips } } : {}),
  });
  const session: Session = {
    id: input.sessionId,
    gameId: game.meta.id,
    playerIds,
    state,
    seq: 0,
    startedAt: ctx.now,
    rngState: rng.state,
    movedAt: ctx.now,
  };
  const started = say(
    touch(
      { ...lobby, ...(casino ? { casino } : {}), status: 'in_game', session, results: null },
      ctx.now,
    ),
    [`${game.meta.name} started.`, ...(game.announce?.(null, state) ?? [])],
    ctx.now,
  );
  // A game can be over immediately in principle; handle it the same way as after an action.
  return finishIfOver(started, ctx);
}

export interface ActionInput {
  sessionId: string;
  seq: number;
  action: unknown;
}

/**
 * A seated player acts in the running game. The action is validated with the game's schema,
 * then the game's own rules decide whether it's legal right now.
 *
 * Staleness: actions from an earlier session (a late tap after Play again) or claiming a seq the
 * server hasn't reached are rejected. Within one session, ordering is left to the game's rules,
 * because rejecting every seq behind the latest would reject simultaneous votes.
 */
export function applyGameAction(
  lobby: Lobby,
  playerId: string,
  input: ActionInput,
  ctx: Ctx,
): Lobby {
  requireStatus(lobby, 'in_game');
  const session = lobby.session!;
  if (input.sessionId !== session.id || input.seq > session.seq) {
    fail('STALE', 'That game has moved on. Try again.');
  }
  if (!session.playerIds.includes(playerId))
    fail('NOT_A_PLAYER', "You're watching this game. You'll be seated in the next one.");
  const game = gameFor(ctx, session.gameId);
  const parsed = game.actionSchema.safeParse(input.action);
  if (!parsed.success) fail('BAD_REQUEST', "That move isn't understood.");
  const rng = createRng(session.rngState);
  const state = game.applyAction(session.state, playerId, parsed.data, rng, ctx.now);
  return finishIfOver(moved(lobby, game, state, rng.state, ctx), ctx);
}

/**
 * A server-only action (GameModule.serverActionSchema): a move the server itself makes for the
 * current session, e.g. a live room's scores. Phones can't send these; see the runtime's
 * `serverAction`. Rejected for another session, a bad shape, or a game without them.
 */
export function applyServerAction(
  lobby: Lobby,
  input: { sessionId: string; action: unknown },
  ctx: Ctx,
): Lobby {
  requireStatus(lobby, 'in_game');
  const session = lobby.session!;
  if (input.sessionId !== session.id) fail('STALE', 'That game has moved on. Try again.');
  const game = gameFor(ctx, session.gameId);
  const schema = game.serverActionSchema;
  const apply = game.applyServerAction?.bind(game);
  if (!schema || !apply) return fail('BAD_REQUEST', "This game doesn't take server moves.");
  const parsed = schema.safeParse(input.action);
  if (!parsed.success) fail('BAD_REQUEST', "That server move isn't understood.");
  const rng = createRng(session.rngState);
  const state = apply(session.state, parsed.data, ctx.now);
  return finishIfOver(moved(lobby, game, state, rng.state, ctx), ctx);
}

/** The session after a move: the new state, seq and rng, and the game's chat lines for it. */
function moved(
  lobby: Lobby,
  game: AnyGameModule,
  state: unknown,
  rngState: RngState,
  ctx: Ctx,
): Lobby {
  const session = lobby.session!;
  const { botFailed: _, timerFailed: __, ...rest } = session;
  return say(
    touch(
      {
        ...lobby,
        session: { ...rest, state, seq: session.seq + 1, rngState, movedAt: ctx.now },
      },
      ctx.now,
    ),
    game.announce?.(session.state, state) ?? [],
    ctx.now,
  );
}

/** Who the running game is waiting on (see GameModule.waitingOn); empty between games. */
export function waitingFor(lobby: Lobby, ctx: Pick<Ctx, 'games'>): string[] {
  const session = lobby.session;
  if (lobby.status !== 'in_game' || !session) return [];
  return ctx.games[session.gameId]?.waitingOn?.(session.state) ?? [];
}

/** At most this many timers fire in one go, in case a game keeps scheduling ones already due. */
const TIMER_BURST = 20;

/**
 * How long a bot waits after the last move before making its own, unless the game says (
 * 2026-10-24: "bots go too fast"). Each move takes 0.8 to 1.8 times it (see `botDelay`).
 */
export const BOT_DELAY_MS = 2_000;

/**
 * This move's wait: the game's pace times a factor from 0.8 to 1.8, drawn from the session's rng
 * state without moving it, so every read agrees on when the bot moves.
 */
function botDelay(game: AnyGameModule, session: Session): number {
  const pace = game.botDelayMs;
  const base = typeof pace === 'function' ? pace(session.state) : (pace ?? BOT_DELAY_MS);
  const u = createRng(mixSeed(session.rngState, session.seq + 1)).next();
  return Math.round(base * (0.8 + u));
}

/**
 * The first bot (in seat order) with a move to make in the running game, and the move, decided
 * from that bot's own view at `now`. `rng` is where the decision left the session's rng, so the
 * move is applied with the same draws. Null when no bot has anything to do.
 */
function botMove(
  lobby: Lobby,
  ctx: Ctx,
  /** Only ask this bot (a real-time game's bot whose moment has come). */
  only?: string,
  /** Decide for these people instead of the bots (they're away; see `nextAway`). */
  away?: string[],
): { id: string; action: unknown; rng: Rng } | null {
  const session = lobby.session;
  if (lobby.status !== 'in_game' || !session) return null;
  const game = ctx.games[session.gameId];
  if (!game?.bot) return null;
  const bots = new Set(away ?? lobby.players.filter((p) => p.bot).map((p) => p.id));
  // Nobody wants to come back to a careless move, so it plays its best for a person.
  const level = away ? 'hard' : (lobby.botLevel ?? DEFAULT_BOT_LEVEL);
  const failed = session.botFailed?.seq === session.seq ? session.botFailed.ids : [];
  const tableView = game.getTableView(session.state);
  for (const id of only !== undefined ? [only] : session.playerIds) {
    if (!bots.has(id) || failed.includes(id)) continue;
    const rng = createRng(session.rngState);
    const action = game.bot({
      playerId: id,
      playerIds: session.playerIds,
      view: game.getPlayerView(session.state, id),
      tableView,
      rng,
      now: ctx.now,
      level,
    });
    if (action != null) return { id, action, rng };
  }
  return null;
}

/**
 * Whether some bot has a move at `time`, remembered per session object. Reads (polls, snapshots)
 * ask this many times while a bot is only waiting out its delay, and the answer for that moment
 * can't change until the session does, so the bot's full move computation runs once, not per read.
 */
const botHasMove = new WeakMap<Session, Map<string, boolean>>();
const botHasMoveByVersion = new Map<string, boolean>();

function botHasMoveAt(lobby: Lobby, ctx: Pick<Ctx, 'games'>, time: number): boolean {
  const session = lobby.session!;
  const key = [
    time,
    lobby.botLevel ?? DEFAULT_BOT_LEVEL,
    lobby.players.filter((p) => p.bot).map((p) => p.id),
    session.botFailed?.seq === session.seq ? session.botFailed.ids : [],
  ].join('|');
  let byKey = botHasMove.get(session);
  if (!byKey) botHasMove.set(session, (byKey = new Map()));
  const known = byKey.get(key);
  if (known !== undefined) return known;
  // A later poll reads the lobby afresh (a new object), but the same saved version has the same
  // answer, so it's remembered by version too.
  const shared = `${lobby.code}|${lobby.version}|${session.id}|${session.seq}|${session.startedAt}|${JSON.stringify(session.rngState)}|${key}`;
  const again = botHasMoveByVersion.get(shared);
  if (again !== undefined) {
    byKey.set(key, again);
    return again;
  }
  const has = botMove(lobby, { games: ctx.games, now: time }) !== null;
  if (byKey.size > 8) byKey.clear();
  byKey.set(key, has);
  if (botHasMoveByVersion.size >= 200)
    botHasMoveByVersion.delete(botHasMoveByVersion.keys().next().value!);
  botHasMoveByVersion.set(shared, has);
  return has;
}

/**
 * When a bot will next move (server time), or null if none has anything to do. Before that moment
 * (in a game that isn't real-time) it's given whether or not some bot has a move: this time is
 * sent to every screen, and "a bot is about to claim that tile" would give away its hand.
 */
function nextBotAt(lobby: Lobby, ctx: TimerCtx): number | null {
  const session = lobby.session;
  if (lobby.status !== 'in_game' || !session) return null;
  const game = ctx.games[session.gameId];
  if (!game?.bot || !lobby.players.some((p) => p.bot)) return null;
  // Polling only enters runTimers when a deadline is due. Real-time bots need
  // their own deadline even in a game with no clock or recent human action.
  if (game.realTime) {
    const bots = new Set(lobby.players.filter((p) => p.bot).map((p) => p.id));
    const failed = session.botFailed?.seq === session.seq ? session.botFailed.ids : [];
    const due = session.playerIds
      .filter((id) => bots.has(id) && !failed.includes(id))
      .map((id) => {
        const since = session.botAt?.[id] ?? session.startedAt;
        return since + ownBotDelay(game, session, id, since);
      });
    if (!due.length) return null;
    const at = Math.min(...due);
    return botHasMoveAt(lobby, ctx, Math.max(at, ctx.now ?? 0)) ? at : null;
  }
  const at = (session.movedAt ?? session.startedAt) + botDelay(game, session);
  if (ctx.now !== undefined && at > ctx.now) return at;
  return botHasMoveAt(lobby, ctx, Math.max(at, ctx.now ?? 0)) ? at : null;
}

/** Whether a game can be played for someone who's away: it has bots, turns, and isn't a race. */
export const canPlayForAway = (game: AnyGameModule): boolean =>
  Boolean(game.bot && game.waitingOn && !game.realTime && game.playForAway !== false);

/**
 * Whose turn the table will play for them, and when (see Lobby.playForAway): people the game is
 * waiting on whose phones have been gone for `AWAY_TURN_MS`, on a turn that has waited as long.
 * Once it has played for someone, their next turns wait only `AWAY_NEXT_MS` until they're back.
 * Only while someone else is here, so a table everyone left is still there when they return, and
 * never in a race, where it would solve their puzzle for them.
 */
function nextAway(lobby: Lobby, ctx: TimerCtx): { at: number; ids: string[] } | null {
  const session = lobby.session;
  const seen = ctx.presence;
  if (!lobby.playForAway || lobby.status !== 'in_game' || !session || !seen) return null;
  const game = ctx.games[session.gameId];
  if (!game || !canPlayForAway(game)) return null;
  const now = ctx.now ?? 0;
  const people = lobby.players.filter((p) => !p.bot && session.playerIds.includes(p.id));
  if (!people.some((p) => now - (seen[p.id] ?? 0) <= ONLINE_WINDOW_MS)) return null;
  const failed = session.botFailed?.seq === session.seq ? session.botFailed.ids : [];
  // A game that won't say whom it waits on (who could claim a tile is a secret) may wait on anyone.
  const named = waitingFor(lobby, ctx);
  const moved = session.movedAt ?? session.startedAt;
  const due = people
    .filter((p) => !failed.includes(p.id) && (!named.length || named.includes(p.id)))
    .map((p) => {
      const last = seen[p.id] ?? 0;
      const again = (session.awayAt?.[p.id] ?? -1) > last;
      return {
        id: p.id,
        at: again ? moved + AWAY_NEXT_MS : Math.max(last, moved) + AWAY_TURN_MS,
      };
    });
  if (!due.length) return null;
  const at = Math.min(...due.map((d) => d.at));
  if (at > now) return { at, ids: [] };
  const ids = due.filter((d) => d.at <= now).map((d) => d.id);
  if (botMove(lobby, { games: ctx.games, now }, undefined, ids)) return { at, ids };
  // They have nothing to do; someone else's time may still be coming.
  const later = due.filter((d) => d.at > now).map((d) => d.at);
  return later.length ? { at: Math.min(...later), ids: [] } : null;
}

/** Plays one move for someone who's away, if it's time to, and says so the first time. */
function runAway(lobby: Lobby, ctx: Ctx): Lobby {
  const away = nextAway(lobby, ctx);
  const move = away?.ids.length ? botMove(lobby, ctx, undefined, away.ids) : null;
  if (!move) return lobby;
  const session = lobby.session!;
  const named = waitingFor(lobby, ctx).includes(move.id);
  const first = (session.awayAt?.[move.id] ?? -1) <= (ctx.presence?.[move.id] ?? 0);
  const noted = {
    ...lobby,
    session: { ...session, awayAt: { ...session.awayAt, [move.id]: ctx.now } },
  };
  return playBot(
    named && first
      ? say(noted, [`{${move.id}} is away, so the table is playing for them.`], ctx.now)
      : noted,
    move,
    ctx,
  );
}

/**
 * When the running game next needs a nudge (server time): its next timer, a bot's move, or a move
 * for someone who's away, whichever comes first. Null if it has none.
 */
export function nextTimerAt(lobby: Lobby, ctx: TimerCtx): number | null {
  const session = lobby.session;
  if (lobby.status !== 'in_game' || !session) return null;
  const timer =
    session.timerFailed?.seq === session.seq
      ? null
      : (ctx.games[session.gameId]?.nextTimer?.(session.state)?.at ?? null);
  const times = [timer, nextBotAt(lobby, ctx), nextAway(lobby, ctx)?.at ?? null];
  const known = times.filter((t): t is number => t !== null);
  return known.length ? Math.min(...known) : null;
}

/** How late a read may come and still let bots have moved before the timer that has passed. */
const CATCH_UP_MS = 10_000;

/**
 * A bot whose moment came before a timer that is now due moves first, as if someone had been
 * looking: screens poll seconds apart, and its claim shouldn't be lost to the gap. Every bot that
 * still owes something before that same timer gets its go.
 */
function botsBefore(lobby: Lobby, timer: { id: string; at: number }, ctx: Ctx): Lobby {
  const session = lobby.session!;
  const game = gameFor(ctx, session.gameId);
  if (game.realTime || ctx.now - timer.at > CATCH_UP_MS) return lobby;
  const then = { ...ctx, now: Math.max(timer.at - 1, session.movedAt ?? session.startedAt) };
  if (then.now >= timer.at) return lobby;
  const first = nextBotAt(lobby, then);
  if (first === null || first > then.now) return lobby;
  let out = lobby;
  for (let i = 0; i < TIMER_BURST; i++) {
    const same = out.session?.id === session.id && game.nextTimer?.(out.session.state);
    if (out.status !== 'in_game' || !same || same.id !== timer.id || same.at !== timer.at) break;
    const move = botMove(out, then);
    if (!move) break;
    out = playBot(out, move, then);
  }
  return out;
}

/**
 * Fires every game timer that is due, then lets one bot move if its moment has come (in a
 * real-time game, every bot whose own moment has come; see GameModule.realTime) (there are no
 * alarms on Vercel, so the runtime calls this on reads and writes). Each counts as a move: the seq
 * goes up, the game may announce it, and the game can end. Returns the same lobby when nothing was
 * due.
 */
export function runTimers(lobby: Lobby, ctx: Ctx): Lobby {
  let out = lobby;
  for (let i = 0; i < TIMER_BURST; i++) {
    const session = out.session;
    if (out.status !== 'in_game' || !session) return out;
    const game = gameFor(ctx, session.gameId);
    if (session.timerFailed?.seq === session.seq) break;
    const timer = game.nextTimer?.(session.state);
    if (!timer || timer.at > ctx.now || !game.onTimer) break;
    const caughtUp = botsBefore(out, timer, ctx);
    if (caughtUp !== out) {
      out = caughtUp;
      continue;
    }
    const rng = createRng(session.rngState);
    const state = game.onTimer(session.state, timer.id, rng, ctx.now);
    if (state === session.state) break;
    out = finishIfOver(moved(out, game, state, rng.state, ctx), ctx);
  }
  const played = runBot(out, ctx);
  return played === out ? runAway(out, ctx) : played;
}

/**
 * Records that the running game's timer or bot threw, so `runTimers` and `nextTimerAt` leave the
 * game's timers alone until it moves on (the seq changes) instead of failing again on every read.
 * The version isn't bumped: nothing a player sees changes.
 */
export function markTimerFailed(lobby: Lobby): Lobby {
  const session = lobby.session;
  if (!session || session.timerFailed?.seq === session.seq) return lobby;
  return { ...lobby, session: { ...session, timerFailed: { seq: session.seq } } };
}

/**
 * One bot move, if one is due. A move the game refuses (a bot that got it wrong) benches that bot
 * until the game moves on, so it can't stall the lobby by trying again on every read.
 */
function runBot(lobby: Lobby, ctx: Ctx): Lobby {
  const session = lobby.session;
  if (lobby.status === 'in_game' && session && ctx.games[session.gameId]?.realTime)
    return runRealTimeBots(lobby, ctx);
  const at = nextBotAt(lobby, ctx);
  if (at === null || at > ctx.now) return lobby;
  const move = botMove(lobby, ctx);
  if (!move) return lobby;
  return playBot(lobby, move, ctx);
}

/** At most this many real-time bot moves in one go (each bot moves at most once per go). */
const BOT_BURST = 8;

/**
 * A real-time game's bot's wait after its own last move: the game's pace times 0.8 to 1.8,
 * drawn from the session's rng state, the bot's seat and that last move, so other players'
 * moves don't redraw it and every read agrees on when the bot moves.
 */
function ownBotDelay(game: AnyGameModule, session: Session, id: string, since: number): number {
  const pace = game.botDelayMs;
  const base = typeof pace === 'function' ? pace(session.state) : (pace ?? BOT_DELAY_MS);
  const seat = session.playerIds.indexOf(id) + 1;
  const u = createRng(mixSeed(session.rngState, Math.imul(seat, 1_000_003) + since)).next();
  return Math.round(base * (0.8 + u));
}

/**
 * Real-time games: every bot whose own moment has come moves now, the one that has waited
 * longest first (then seat order), each from the game as the bots before it left it. A bot with
 * nothing to do, or whose move is refused, is passed over.
 */
function runRealTimeBots(lobby: Lobby, ctx: Ctx): Lobby {
  const start = lobby.session!;
  const game = gameFor(ctx, start.gameId);
  if (!game.bot) return lobby;
  const bots = new Set(lobby.players.filter((p) => p.bot).map((p) => p.id));
  const due = start.playerIds
    .filter((id) => bots.has(id))
    .map((id) => {
      const since = start.botAt?.[id] ?? start.startedAt;
      return { id, at: since + ownBotDelay(game, start, id, since) };
    })
    .filter((b) => b.at <= ctx.now)
    .sort((a, b) => a.at - b.at)
    .slice(0, BOT_BURST);
  let out = lobby;
  for (const { id } of due) {
    const session = out.session;
    if (out.status !== 'in_game' || !session || session.id !== start.id) break;
    const move = botMove(out, ctx, id);
    if (!move) continue;
    out = playBot(out, move, ctx);
  }
  return out;
}

/** Plays a bot's move; a refused one benches that bot until the game moves on. */
function playBot(lobby: Lobby, move: { id: string; action: unknown; rng: Rng }, ctx: Ctx): Lobby {
  const session = lobby.session!;
  const game = gameFor(ctx, session.gameId);
  try {
    const action = game.actionSchema.parse(move.action);
    const state = game.applyAction(session.state, move.id, action, move.rng, ctx.now);
    if (state === session.state) throw new Error('nothing changed');
    let next = moved(lobby, game, state, move.rng.state, ctx);
    if (game.realTime) {
      const s = next.session!;
      next = { ...next, session: { ...s, botAt: { ...s.botAt, [move.id]: ctx.now } } };
    }
    return finishIfOver(next, ctx);
  } catch {
    const ids = session.botFailed?.seq === session.seq ? session.botFailed.ids : [];
    return touch(
      {
        ...lobby,
        session: { ...session, botFailed: { seq: session.seq, ids: [...ids, move.id] } },
      },
      ctx.now,
    );
  }
}

function finishIfOver(lobby: Lobby, ctx: Ctx): Lobby {
  const session = lobby.session;
  if (!session) return lobby;
  const result = gameFor(ctx, session.gameId).getResult(session.state);
  return result ? endGame(lobby, result, ctx) : lobby;
}

/**
 * One standing per participant, in seat order. Uses the game's standings where it gave them
 * (ignoring ids that didn't play) and falls back to win/loss from `winners` for anyone missing.
 */
function standingsFor(playerIds: string[], result: GameResult): Standing[] {
  const given = new Map((result.standings ?? []).map((s) => [s.playerId, s]));
  return playerIds.map(
    (id) =>
      given.get(id) ?? { playerId: id, outcome: result.winners.includes(id) ? 'win' : 'loss' },
  );
}

/** Move to results: record history and scores, keep the selected game and options. */
export function endGame(lobby: Lobby, given: GameResult, ctx: Ctx): Lobby {
  requireStatus(lobby, 'in_game');
  const session = lobby.session!;
  const standings = standingsFor(session.playerIds, given);
  // Everyone level is a draw. Games name all of them as winners, which would read as a win.
  const level = standings.length > 1 && standings.every((s) => s.outcome === 'draw');
  const result = level && given.winners.length ? { ...given, winners: [] } : given;
  const scores = { ...lobby.scores };
  for (const s of standings) {
    const line = scores[s.playerId] ?? { wins: 0, losses: 0, played: 0 };
    scores[s.playerId] = {
      wins: line.wins + (s.outcome === 'win' ? 1 : 0),
      losses: line.losses + (s.outcome === 'loss' ? 1 : 0),
      played: line.played + 1,
    };
  }
  const names = Object.fromEntries(
    session.playerIds.map((id) => [id, lobby.players.find((p) => p.id === id)?.name ?? 'Unknown']),
  );
  const entry: HistoryEntry = {
    gameId: session.gameId,
    startedAt: session.startedAt,
    endedAt: ctx.now,
    summary: result.summary,
    winners: result.winners,
    players: session.playerIds,
    names,
    standings,
    ...(result.highlights?.length ? { highlights: result.highlights } : {}),
  };
  const over = touch(
    {
      ...lobby,
      ...(lobby.casino ? { casino: cashOut(lobby, ctx) } : {}),
      status: 'results',
      session: null,
      results: { ...result, gameId: session.gameId },
      history: [entry, ...lobby.history].slice(0, HISTORY_LIMIT),
      scores,
    },
    ctx.now,
  );
  return say(over, [`Game over. ${result.summary}`], ctx.now);
}

/**
 * What the running game would record if the host ended it now (see GameModule.partialResult),
 * or null when it has no rounds worth saving.
 */
export function partialResultOf(lobby: Lobby, ctx: Pick<Ctx, 'games'>): GameResult | null {
  const session = lobby.session;
  if (lobby.status !== 'in_game' || !session) return null;
  return ctx.games[session.gameId]?.partialResult?.(session.state) ?? null;
}

/**
 * The host stops the running game for everyone. With `save` and rounds worth saving (
 * 2026-10-24), it finishes as usual on the rounds played so far: history, scores, results.
 * Otherwise nothing is recorded and the lobby goes back to waiting with the same game and options.
 */
export function endGameEarly(lobby: Lobby, hostId: string, ctx: Ctx, save = false): Lobby {
  requireHost(lobby, hostId);
  requireStatus(lobby, 'in_game');
  const partial = save ? partialResultOf(lobby, ctx) : null;
  if (partial) {
    // A game that already says so in its own summary (Mafia) isn't told twice.
    const summary = /^Ended early\b/.test(partial.summary)
      ? partial.summary
      : `Ended early. ${partial.summary}`;
    return endGame(lobby, { ...partial, summary }, ctx);
  }
  // Chips already won or lost stay that way; a bet still on the table goes back to its owner.
  const casino = lobby.casino ? { casino: cashOut(lobby, ctx) } : {};
  const stopped = touch(
    { ...lobby, ...casino, status: 'waiting', session: null, results: null },
    ctx.now,
  );
  return say(stopped, ['The host ended the game early.'], ctx.now);
}

/**
 * What a linked game's other app reported (see GameLink): a result finishes the game as usual,
 * `abandoned` goes back to waiting with nothing recorded. `sessionId` guards against a report
 * about a game that has already been replaced.
 */
export function settleLinked(lobby: Lobby, sessionId: string, status: LinkStatus, ctx: Ctx): Lobby {
  if (!status.over || lobby.status !== 'in_game' || lobby.session?.id !== sessionId) return lobby;
  if ('abandoned' in status)
    return touch({ ...lobby, status: 'waiting', session: null, results: null }, ctx.now);
  return endGame(lobby, status.result, ctx);
}

/** Whether a start or play-again right now would begin the selected game. */
export function startWouldBegin(lobby: Lobby, playerId: string, kind: 'start' | 'playAgain') {
  if (lobby.hostId !== playerId) return false;
  if (kind === 'start') return lobby.status === 'waiting';
  return lobby.status === 'results';
}

/** Back to waiting with the same game and options selected. */
export function backToLobby(lobby: Lobby, hostId: string, ctx: Ctx): Lobby {
  requireHost(lobby, hostId);
  requireStatus(lobby, 'results');
  return touch({ ...lobby, status: 'waiting', results: null }, ctx.now);
}

/** Back to waiting, then start right away if the same game still fits. */
export function playAgain(lobby: Lobby, hostId: string, input: StartInput, ctx: Ctx): Lobby {
  const waiting = backToLobby(lobby, hostId, ctx);
  return startBlocker(waiting, ctx) ? waiting : beginSession(waiting, input, ctx);
}

export function resetScores(lobby: Lobby, hostId: string, ctx: Ctx): Lobby {
  requireHost(lobby, hostId);
  return say(touch({ ...lobby, scores: {} }, ctx.now), ['The host reset the scores.'], ctx.now);
}

// ── What each caller sees ───────────────────────────────────────────────────────────────────

/**
 * The snapshot for one caller. `viewerId` is a player id, or null for a TV display.
 * This, and the game's getPlayerView/getTableView, are the only gates on hidden information:
 * seats, rejoin codes and session state never leave this function.
 */
export function snapshotFor(
  lobby: Lobby,
  viewerId: string | null,
  presence: Presence,
  ctx: Ctx,
): LobbySnapshot {
  const session = lobby.session;
  const seatedIds = new Set(session?.playerIds ?? lobby.players.map((p) => p.id));
  const displays = Object.entries(presence).filter(
    ([id, at]) => id.startsWith('tv:') && ctx.now - at <= ONLINE_WINDOW_MS,
  ).length;
  const snapshot: LobbySnapshot = {
    code: lobby.code,
    version: lobby.version,
    hostId: lobby.hostId,
    status: lobby.status,
    players: lobby.players.map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      joinedAt: p.joinedAt,
      online: Boolean(p.bot) || ctx.now - (presence[p.id] ?? 0) <= ONLINE_WINDOW_MS,
      seated: lobby.status !== 'in_game' || seatedIds.has(p.id),
      ...(p.bot ? { bot: true as const } : {}),
    })),
    displays,
    selectedGameId: lobby.selectedGameId,
    gameOptions:
      lobby.selectedGameId && ctx.games[lobby.selectedGameId]
        ? optionsWithDefaults(lobby, ctx.games[lobby.selectedGameId]!)
        : lobby.gameOptions,
    botLevel: lobby.botLevel ?? DEFAULT_BOT_LEVEL,
    // Polls carry only the latest games; the full record is served separately as stats.
    history: lobby.history.slice(0, SNAPSHOT_HISTORY),
    historyCount: lobby.history.length,
    scores: lobby.scores,
    chat: lobby.chat,
    reactions: liveReactions(lobby, ctx.now),
    me: viewerId,
    session: session
      ? { id: session.id, gameId: session.gameId, seq: session.seq, startedAt: session.startedAt }
      : null,
    serverNow: ctx.now,
  };
  const timerAt = nextTimerAt(lobby, { ...ctx, presence });
  if (timerAt !== null) snapshot.timerAt = timerAt;
  if (lobby.status === 'in_game') snapshot.waitingOn = waitingFor(lobby, ctx);
  if (partialResultOf(lobby, ctx)) snapshot.canSave = true;
  if (lobby.locked) snapshot.locked = true;
  if (lobby.playForAway) snapshot.playForAway = true;
  if (lobby.casino) snapshot.casino = casinoBooks(lobby, lobby.casino);
  if (viewerId !== null && viewerId === lobby.hostId) {
    const knocks = (lobby.knocks ?? []).filter((k) => ctx.now - k.at < KNOCK_TTL_MS);
    if (knocks.length > 0)
      snapshot.knocks = knocks.map((k) => ({ id: k.id, name: k.name, avatar: k.avatar }));
  }
  if (session && lobby.status === 'in_game') {
    const game = gameFor(ctx, session.gameId);
    snapshot.tableView = game.getTableView(session.state);
    if (viewerId && session.playerIds.includes(viewerId)) {
      snapshot.view = game.getPlayerView(session.state, viewerId);
    }
  }
  if (lobby.status === 'results' && lobby.results) snapshot.results = lobby.results;
  if (viewerId) {
    const mine = Object.entries(lobby.rejoinCodes).find(
      ([, r]) => r.playerId === viewerId && r.expiresAt > ctx.now,
    );
    if (mine) snapshot.rejoinCode = { code: mine[0], expiresAt: mine[1].expiresAt };
  }
  return snapshot;
}
