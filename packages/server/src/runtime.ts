import {
  CODE_ALPHABET,
  REJOIN_CODE_LENGTH,
  ClientMessage,
  GameError,
  ONLINE_WINDOW_MS,
  addBot,
  applyGameAction,
  applyServerAction,
  backToLobby,
  chat,
  createLobby,
  createRejoinCode,
  endGameEarly,
  answerKnock,
  joinOrKnock,
  kick,
  leave,
  playAgain,
  playerIdForToken,
  randomSeed,
  react,
  reassignHostIfAway,
  redeemRejoinCode,
  rename,
  resetScores,
  setAvatar,
  setBotLevel,
  setGame,
  setLocked,
  setPlayForAway,
  setCasino,
  setCasinoRefill,
  giveChips,
  setOptions,
  settleLinked,
  markTimerFailed,
  callerSnapshot,
  onTable,
  atTable,
  isTableMessage,
  tableOf,
  tidyTables,
  guardTables,
  reassignKeepers,
  nextTableTimerAt,
  setTables,
  openTable,
  sit,
  standUp,
  sendAway,
  closeTable,
  addTableBot,
  start,
  startBlocker,
  startWouldBegin,
  transferHost,
  lobbyStats,
  nextTimerAt,
  runTimers,
  waitingFor,
  animalOf,
  type Avatar,
  type Ctx,
  type GameLink,
  type GameRegistry,
  type LinkStatus,
  type HistoryEntry,
  type Lobby,
  type LobbySnapshot,
  type LobbyStats,
  type Presence,
  type RngState,
} from '@jackdaw/engine';
import { DEFAULT_AVATARS, isKnownAvatar } from './avatars';
import { RoomError } from './errors';
import {
  isPushSubscription,
  sendPush,
  type PushMessage,
  type PushSubscriptionData,
  type VapidKeys,
} from './push';
import type { RoomStorage } from './storage';
import {
  createTracker,
  markOf,
  trackChanges,
  type TrackEntry,
  type TrackFrom,
  type TrackLook,
} from './track';

/**
 * The room runtime: loads a lobby from storage, runs one message through the pure lobby state
 * machine under a per-lobby lock, saves it, and returns the caller's snapshot. Web-standard APIs
 * only (fetch, crypto), so the same code can run on Vercel or Cloudflare Workers.
 */

export const LOBBY_TTL_SECONDS = 24 * 60 * 60;
const LOCK_TTL_SECONDS = 10;
const LOCK_ATTEMPTS = 80;
/** Presence is rewritten at most this often per id; "online" means seen within 45s. */
export const PRESENCE_WRITE_MS = 25_000;
/** Most lobbies the per-instance read cache holds. */
const READ_CACHE_MAX = 200;

const lobbyKey = (code: string) => `jackdaw:lobby:${code}`;
const lockKey = (code: string) => `jackdaw:lock:${code}`;
const seenKey = (code: string) => `jackdaw:seen:${code}`;
/** Each player's push subscription in a lobby (an empty value means none). */
const pushKey = (code: string) => `jackdaw:push:${code}`;

export interface RuntimeOptions {
  storage: RoomStorage;
  games: GameRegistry;
  /** Fallback avatars, in the order they're handed out. */
  palette?: Avatar[];
  now?: () => number;
  /** Random string of `length` characters from `alphabet`. */
  randomString?: (length: number, alphabet: string) => string;
  /** A new game's rng seed: 32 hex characters (128 bits). Tests may pass a number. */
  seed?: () => RngState;
  /** How long a poll may reuse a lobby read on this instance. Avalon uses 900ms. */
  readCacheMs?: number;
  /** Per device token, per window. */
  rateLimit?: { posts: number; polls: number; windowMs: number };
  /**
   * Per client address. Tokens are made by the client, so they can't be the only key: rotating
   * them would dodge every limit. Counted per window (`rateLimit.windowMs`): `misses` lobby codes
   * asked for that don't exist (someone guessing codes), `creates` lobbies created, and all
   * lobby `posts` (messages, rejoin, push) and `polls` (polls, stats) together. These are
   * generous on purpose: a household behind one address with 15 phones and a TV polls about
   * every 1.5s, roughly 100 polls per 10s. `joins` is counted per minute: new players taking a
   * seat. Any left out keep their defaults.
   */
  addressLimit?: Partial<{
    misses: number;
    creates: number;
    posts: number;
    polls: number;
    joins: number;
  }>;
  /** How long after a linked game starts that the same lobby may start another (default 10s). */
  linkCooldownMs?: number;
  sleep?: (ms: number) => Promise<void>;
  /** Links for games played in another app, by game id (see GameLink in the engine). */
  links?: Record<string, GameLink>;
  /** How often a poll may ask a linked game's app whether the game is over. */
  linkCheckMs?: number;
  /** This site's public origin, for "Back to Jackdaw" links. Falls back to the request's. */
  siteUrl?: string;
  /**
   * Web Push, for "your turn" notifications on locked phones. Without it, subscribing is refused
   * and nothing is sent. `send` is for tests.
   */
  push?: { vapid: VapidKeys; send?: typeof sendPush };
  /**
   * Runs work after the response has gone (Next's `after`), so pushes don't slow a move down.
   * Without it, the work is awaited before replying.
   */
  defer?: (work: Promise<unknown>) => void;
  /** Keep the visit log behind /track (track.ts). Off unless the site's owner sets it up. */
  track?: boolean;
  /**
   * Told right after a lobby is saved, with its new version, so a host with sockets can tell the
   * other screens to look now (docs/LIVE-BELL.md). Only a nudge: nothing depends on it arriving.
   */
  onSaved?: (code: string, version: number) => void;
}

/** Where a message came from: this site's own address, and the client's address. */
export interface RequestInfo {
  origin?: string;
  /** The client's address, when known (the HTTP layer always supplies one). */
  ip?: string | null;
  /** Roughly where, and on what, for the visit log. */
  from?: TrackFrom;
}

export interface CreateInput {
  token: string;
  /** The client's address, when known. */
  ip?: string | null;
  from?: TrackFrom;
  name: string;
  avatar?: Avatar;
  gameId?: string;
}

/** What a poll returns when nothing in the lobby changed: just who is online now. */
export interface UnchangedSnapshot {
  unchanged: true;
  version: number;
  online: string[];
  displays: number;
  serverNow: number;
  timerAt?: number;
}

const ID_ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';

/** Distinct TV displays a lobby records as online, and the most `tv:` fields it will ever hold. */
const TV_LIMIT = 8;
const TV_FIELDS_MAX = 64;
/** Rate-limit counters kept per instance before the oldest are dropped. */
const HITS_MAX = 10_000;

/** Whether a stored document looks like a lobby; anything else is treated as missing. */
function isLobbyDoc(doc: unknown): doc is Lobby {
  if (typeof doc !== 'object' || doc === null) return false;
  const d = doc as { code?: unknown; players?: unknown };
  return typeof d.code === 'string' && Array.isArray(d.players);
}

export function cryptoRandomString(length: number, alphabet: string): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  let out = '';
  // Modulo bias is negligible for ids this short; nothing here guards secrets by entropy alone.
  for (const b of bytes) out += alphabet[b % alphabet.length];
  return out;
}

/** Seat keys are SHA-256 hashes of device tokens, so storage never holds a usable token. */
export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function isValidToken(token: unknown): token is string {
  return typeof token === 'string' && /^[A-Za-z0-9_-]{16,128}$/.test(token);
}

export function isValidDisplayId(id: unknown): id is string {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{4,64}$/.test(id);
}

export function createRoomRuntime(opts: RuntimeOptions) {
  const { storage, games } = opts;
  const palette = opts.palette ?? DEFAULT_AVATARS;
  const now = opts.now ?? Date.now;
  const randomString = opts.randomString ?? cryptoRandomString;
  const seed = opts.seed ?? randomSeed;
  const readCacheMs = opts.readCacheMs ?? 900;
  const limits = opts.rateLimit ?? { posts: 30, polls: 40, windowMs: 10_000 };
  const addressLimits = {
    misses: 12,
    creates: 10,
    posts: 200,
    polls: 400,
    joins: 40,
    ...opts.addressLimit,
  };
  const JOIN_WINDOW_MS = 60_000;
  const VISIT_WINDOW_MS = 10 * 60_000;
  const linkCooldownMs = opts.linkCooldownMs ?? 10_000;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const links = opts.links ?? {};
  const linkCheckMs = opts.linkCheckMs ?? 5_000;

  const ctx = (): Ctx => ({ now: now(), games });
  const tracker = opts.track ? createTracker({ storage, now }) : null;

  /** Writes to the visit log after the reply. It's only a log, so it never fails a request. */
  async function track(entries: TrackEntry[]) {
    if (!tracker || entries.length === 0) return;
    const work = tracker
      .add(entries)
      .catch((e) => console.error('[jackdaw] the visit log failed', e));
    if (opts.defer) opts.defer(work);
    else await work;
  }

  // ── Per-instance caches (best effort; each serverless instance has its own) ──────────────
  const readCache = new Map<string, { at: number; value: Promise<Lobby | null> }>();
  const presenceCache = new Map<string, { at: number; value: Promise<Presence> }>();
  const tokenHashes = new Map<string, string>();
  /** Request times per limiter key, with the window they count over. */
  const hits = new Map<string, { at: number[]; windowMs: number }>();
  const linkChecks = new Map<string, number>();
  /** When each lobby last started a linked game (see `linkCooldownMs`). */
  const linkStarts = new Map<string, number>();

  async function tokenKey(token: string): Promise<string> {
    let key = tokenHashes.get(token);
    if (!key) {
      key = await hashToken(token);
      if (tokenHashes.size > 5000) tokenHashes.clear();
      tokenHashes.set(token, key);
    }
    return key;
  }

  /** Counters that must survive a flood of throwaway keys: guessing and creating guards. */
  const keepKey = (key: string) => key.startsWith('miss:') || key.startsWith('create-ip:');

  /**
   * Keeps the counters under their cap without ever clearing them all: first drops those whose
   * window has passed, then, if still over, the oldest ones that aren't the guessing and
   * creating guards.
   */
  function trimHits() {
    if (hits.size <= HITS_MAX) return;
    const t = now();
    for (const [key, entry] of hits) {
      const last = entry.at[entry.at.length - 1] ?? 0;
      if (t - last >= entry.windowMs) hits.delete(key);
    }
    if (hits.size <= HITS_MAX) return;
    for (const key of hits.keys()) {
      if (hits.size <= HITS_MAX * 0.9) break;
      if (!keepKey(key)) hits.delete(key);
    }
  }

  /** Records a hit for `who` and returns the hits inside the window. */
  function addHit(who: string, windowMs: number): number[] {
    const t = now();
    const recent = (hits.get(who)?.at ?? []).filter((at) => t - at < windowMs);
    recent.push(t);
    // Delete first so the entry moves to the back: eviction takes the least recently used.
    hits.delete(who);
    hits.set(who, { at: recent, windowMs });
    trimHits();
    return recent;
  }

  /** Throws RATE_LIMITED if `who` has sent more than `max` requests in the window. */
  function rateLimit(who: string, max: number, windowMs = limits.windowMs) {
    if (addHit(who, windowMs).length > max)
      throw new RoomError(429, 'RATE_LIMITED', 'Slow down a little and try again.');
  }

  /** Counts one request from a client address against its bucket (no-op without an address). */
  function limitAddress(ip: string | null | undefined, kind: 'posts' | 'polls' | 'joins') {
    if (!ip) return;
    rateLimit(
      `ip-${kind}:${ip}`,
      addressLimits[kind],
      kind === 'joins' ? JOIN_WINDOW_MS : undefined,
    );
  }

  /** Recent hits for `who`, without counting a new one. */
  function recentHits(who: string): number[] {
    const t = now();
    const entry = hits.get(who);
    return entry ? entry.at.filter((at) => t - at < entry.windowMs) : [];
  }

  /**
   * Guards one request from a client address: refuses it while that address has asked for too
   * many lobbies that don't exist lately. The HTTP layer calls this before handling a request.
   */
  function checkAddress(ip: string) {
    if (recentHits(`miss:${ip}`).length >= addressLimits.misses)
      throw new RoomError(
        429,
        'RATE_LIMITED',
        'Too many wrong codes. Wait a moment and try again.',
      );
  }

  /** Counts a request for a lobby that doesn't exist against its address. */
  function noteMiss(ip: string) {
    addHit(`miss:${ip}`, limits.windowMs);
  }

  // ── Storage helpers ─────────────────────────────────────────────────────────────────────
  /** The stored lobby, or null when there is none or the document isn't a lobby. */
  async function load(code: string): Promise<Lobby | null> {
    return parseLobby(code, await storage.get(lobbyKey(code)));
  }

  function parseLobby(code: string, raw: string | null): Lobby | null {
    if (!raw) return null;
    let doc: unknown;
    try {
      doc = JSON.parse(raw);
    } catch {
      doc = null;
    }
    if (!isLobbyDoc(doc)) {
      console.error(`[jackdaw] stored lobby ${code} is malformed; treating it as missing`);
      return null;
    }
    return doc;
  }

  /** Remembers a read, dropping expired entries (then the oldest) once the cache is full. */
  function cacheRead(code: string, value: Promise<Lobby | null>) {
    const t = now();
    readCache.delete(code);
    if (readCache.size >= READ_CACHE_MAX) {
      for (const [key, entry] of readCache) if (t - entry.at >= readCacheMs) readCache.delete(key);
      for (const key of readCache.keys()) {
        if (readCache.size < READ_CACHE_MAX) break;
        readCache.delete(key);
      }
    }
    readCache.set(code, { at: t, value });
  }

  /**
   * A read shared between polls on this instance for under a second. Treat as read-only. A screen
   * that was told about version `atLeast` never gets an older copy from the cache.
   */
  async function loadShared(code: string, atLeast = 0): Promise<Lobby | null> {
    if (readCacheMs <= 0) return load(code);
    const hit = readCache.get(code);
    if (hit && now() - hit.at < readCacheMs) {
      const lobby = await hit.value;
      if (!lobby || lobby.version >= atLeast) return lobby;
      // Someone else on this instance may have started the fresh read meanwhile.
      const newer = readCache.get(code);
      if (newer && newer !== hit) {
        const read = await newer.value;
        if (!read || read.version >= atLeast) return read;
      }
    }
    const value = load(code);
    cacheRead(code, value);
    value.catch(() => readCache.delete(code));
    return value;
  }

  /**
   * Saves a lobby loaded under the lock `owner` holds. If the lock expired meanwhile (a stalled
   * instance), someone else may have saved since, so nothing is written and the caller retries.
   */
  async function save(lobby: Lobby, owner: string) {
    const saved = await storage.setIfHeld(
      lockKey(lobby.code),
      owner,
      lobbyKey(lobby.code),
      JSON.stringify(lobby),
      LOBBY_TTL_SECONDS,
    );
    if (!saved) throw new RoomError(503, 'BUSY', 'The lobby is busy. Try again in a moment.');
    if (readCacheMs > 0) cacheRead(lobby.code, Promise.resolve(lobby));
    opts.onSaved?.(lobby.code, lobby.version);
  }

  async function loadPresence(code: string): Promise<Presence> {
    const raw = await storage.hgetall(seenKey(code));
    return Object.fromEntries(Object.entries(raw).map(([id, at]) => [id, Number(at)]));
  }

  /** Presence shared between polls on this instance for under a second (like `loadShared`). */
  function loadPresenceShared(code: string): Promise<Presence> {
    if (readCacheMs <= 0) return loadPresence(code);
    const hit = presenceCache.get(code);
    if (hit && now() - hit.at < readCacheMs) return hit.value;
    const value = loadPresence(code);
    rememberPresence(code, value);
    value.catch(() => presenceCache.delete(code));
    return value;
  }

  function rememberPresence(code: string, value: Promise<Presence>) {
    presenceCache.delete(code);
    for (const key of presenceCache.keys()) {
      if (presenceCache.size < READ_CACHE_MAX) break;
      presenceCache.delete(key);
    }
    presenceCache.set(code, { at: now(), value });
  }

  /** Records a check-in, but only writes when the stored one is getting old. */
  async function checkIn(code: string, id: string, presence: Presence): Promise<Presence> {
    const t = now();
    if (t - (presence[id] ?? 0) < PRESENCE_WRITE_MS) return presence;
    await storage.hset(seenKey(code), id, String(t), LOBBY_TTL_SECONDS);
    const updated = { ...presence, [id]: t };
    if (readCacheMs > 0 && presenceCache.has(code))
      presenceCache.set(code, { at: presenceCache.get(code)!.at, value: Promise.resolve(updated) });
    return updated;
  }

  /**
   * Pushes "your move" to players the game has just started waiting on, if they asked for
   * notifications. A subscription the push service says is gone is forgotten.
   */
  async function notifyWaiting(before: Lobby | null, after: Lobby) {
    if (after.tables) {
      for (const t of after.tables) {
        if (t.status !== 'in_game') continue;
        const was = before?.tables?.find((b) => b.id === t.id);
        await notifyWaiting(before && was ? atTable(before, was) : null, atTable(after, t));
      }
      return;
    }
    const push = opts.push;
    if (!push || after.status !== 'in_game' || !after.session) return;
    const sameGame = before?.status === 'in_game' && before.session?.id === after.session.id;
    const was = new Set(sameGame ? waitingFor(before!, { games }) : []);
    const fresh = waitingFor(after, { games }).filter((id) => !was.has(id));
    if (fresh.length === 0) return;
    const game = games[after.session.gameId]?.meta.name ?? 'the game';
    const work = (async () => {
      const subs = await storage.hgetall(pushKey(after.code));
      await Promise.all(
        fresh.map(async (id) => {
          const raw = subs[id];
          if (!raw) return;
          const message: PushMessage = {
            title: `Your move in ${game}`,
            body: `Lobby ${after.code} is waiting for you.`,
            url: `/r/${after.code}`,
            tag: `jackdaw-${after.code}`,
          };
          const sent = await (push.send ?? sendPush)(
            JSON.parse(raw) as PushSubscriptionData,
            message,
            push.vapid,
          );
          if (sent === 'gone') await storage.hset(pushKey(after.code), id, '', LOBBY_TTL_SECONDS);
        }),
      );
    })().catch((e) => console.error('[jackdaw] notifying failed', e));
    if (opts.defer) opts.defer(work);
    else await work;
  }

  /** Takes the lobby's lock and reads the lobby with it, in one trip to the storage. */
  async function lock(
    code: string,
  ): Promise<{ owner: string; lobby: Lobby | null; release: () => Promise<void> }> {
    const owner = randomString(12, ID_ALPHABET);
    for (let attempt = 0; attempt < LOCK_ATTEMPTS; attempt++) {
      const got = await storage.lockAndGet(lockKey(code), owner, LOCK_TTL_SECONDS, lobbyKey(code));
      if (got.locked) {
        const release = () => storage.delIfEquals(lockKey(code), owner).catch(() => {});
        return { owner, lobby: parseLobby(code, got.value), release };
      }
      await sleep(40 + Math.random() * 40);
    }
    throw new RoomError(503, 'BUSY', 'The lobby is busy. Try again in a moment.');
  }

  /**
   * Load, change and save a lobby while holding its lock, so two phones acting at once can't
   * overwrite each other. If `mutate` throws, nothing is saved. `joiner` is where a message to
   * join came from, for the visit log.
   */
  async function withLobby<T>(
    code: string,
    mutate: (lobby: Lobby) => { lobby: Lobby; result: T },
    joiner?: TrackFrom,
  ) {
    const { owner, lobby, release } = await lock(code);
    let saved = false;
    let changes: TrackEntry[] = [];
    let out: { lobby: Lobby; result: T };
    try {
      if (!lobby) throw notFound();
      out = mutate(lobby);
      if (out.lobby !== lobby) {
        await save(out.lobby, owner);
        saved = true;
        if (tracker) changes = trackChanges(lobby, out.lobby, now(), joiner);
      }
    } finally {
      // A save drops the lock itself.
      if (!saved) await release();
    }
    await track(changes);
    return out;
  }

  /**
   * Fires due game timers, but a game that throws while doing so (a bug, or a game no longer
   * registered) must not take the whole lobby down with it: the error is logged and the lobby
   * carries on, with the failure noted on its session, so chat, leaving and the host's End game
   * still work.
   */
  function safeTimers(lobby: Lobby, c: Ctx): Lobby {
    // Each casino table on its own, so one that fails doesn't stop the rest.
    if (lobby.tables)
      return lobby.tables.reduce((l, t) => onTable(l, t.id, (at) => safeTimers(at, c)), lobby);
    try {
      return runTimers(lobby, c);
    } catch (e) {
      console.error(`[jackdaw] a game timer failed in ${lobby.code}`, e);
      // Remember it, so the next read doesn't try (and fail) all over again until the game moves.
      return markTimerFailed(lobby);
    }
  }

  function safeTimerAt(lobby: Lobby, c: Ctx): number | null {
    try {
      if (lobby.tables) return nextTableTimerAt(lobby, c);
      return nextTimerAt(lobby, c);
    } catch {
      return null;
    }
  }

  /** A host, or a casino table's keeper, who has been away hands over to someone who's here. */
  const settleHosts = (lobby: Lobby, presence: Presence, c: Ctx): Lobby =>
    reassignKeepers(reassignHostIfAway(lobby, presence, c), presence, c);

  const notFound = () =>
    new RoomError(404, 'NOT_FOUND', 'That lobby does not exist or has expired. Check the code.');

  function cleanAvatar(avatar: Avatar | undefined): Avatar | undefined {
    if (!avatar) return undefined;
    // A phone may still remember a crest from before the animals.
    const known = { ...avatar, crest: animalOf(avatar.crest) ?? avatar.crest };
    return isKnownAvatar(known) ? known : undefined;
  }

  // ── Public API ──────────────────────────────────────────────────────────────────────────

  /** Create a lobby with this device as host. Retries on code collisions. */
  async function create(
    input: CreateInput,
  ): Promise<{ code: string; playerId: string; snapshot: LobbySnapshot }> {
    rateLimit(`create:${input.token}`, 5);
    if (input.ip) rateLimit(`create-ip:${input.ip}`, addressLimits.creates);
    const key = await tokenKey(input.token);
    if (input.gameId && !games[input.gameId])
      throw new RoomError(400, 'UNKNOWN_GAME', 'That game is not available.');
    const hostId = randomString(10, ID_ALPHABET);
    const avatar = cleanAvatar(input.avatar) ?? palette[0]!;
    for (let attempt = 0; attempt < 20; attempt++) {
      const code = randomString(4, CODE_ALPHABET);
      const lobby = createLobby(
        {
          code,
          hostId,
          hostName: input.name,
          hostAvatar: avatar,
          tokenKey: key,
          gameId: input.gameId,
        },
        ctx(),
      );
      if (await storage.setIfAbsent(lobbyKey(code), JSON.stringify(lobby), LOBBY_TTL_SECONDS)) {
        await track([
          {
            kind: 'created',
            at: now(),
            name: input.name,
            code,
            ...(input.gameId ? { gameId: input.gameId } : {}),
            ...input.from,
            who: markOf(key),
          },
        ]);
        const presence = await checkIn(code, hostId, {});
        return { code, playerId: hostId, snapshot: callerSnapshot(lobby, hostId, presence, ctx()) };
      }
    }
    throw new RoomError(503, 'BUSY', 'Could not find a free lobby code. Try again.');
  }

  /**
   * For Start or Play again on a linked game: open the game in its own app first (outside the
   * lock, since it's a network call) and return what `setup` needs. Undefined when the message
   * won't begin a linked game, so the lobby machine handles it (and its errors) as usual.
   */
  async function prepareLink(
    code: string,
    key: string,
    msg: Extract<ClientMessage, { type: 'start' | 'playAgain' }>,
    info: RequestInfo,
  ): Promise<{ data: unknown; playerIds: string[] } | undefined> {
    const lobby = await load(code);
    if (!lobby) throw notFound();
    const me = playerIdForToken(lobby, key);
    const game = lobby.selectedGameId ? games[lobby.selectedGameId] : undefined;
    if (!me || !game?.linked || !startWouldBegin(lobby, me, msg.type)) return undefined;
    if (startBlocker(lobby, { games })) return undefined;
    const link = links[game.meta.id];
    if (!link)
      throw new GameError('NOT_SET_UP', `${game.meta.name} isn't set up on this server yet.`);
    // Start and End in a loop must not hammer the other app: one start per lobby per cooldown.
    const t = now();
    if (t - (linkStarts.get(lobby.code) ?? -Infinity) < linkCooldownMs)
      throw new GameError('RATE_LIMITED', 'Wait a few seconds before starting again.');
    linkStarts.set(lobby.code, t);
    if (linkStarts.size > 1000) linkStarts.clear();
    const origin = (opts.siteUrl || info.origin || '').replace(/\/$/, '');
    let data: unknown;
    try {
      data = await link.start({
        lobbyCode: lobby.code,
        hostId: lobby.hostId,
        players: lobby.players.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar })),
        options: game.optionsSchema.parse({
          ...game.defaultOptions(lobby.players.length),
          ...lobby.gameOptions,
        }),
        returnUrl: `${origin}/r/${lobby.code}`,
        look: msg.look ?? 'light',
      });
    } catch (e) {
      // Nothing was opened over there, so the host can press Start again at once.
      linkStarts.delete(lobby.code);
      throw e;
    }
    return { data, playerIds: lobby.players.map((p) => p.id) };
  }

  /** Apply one message from a device and return that device's fresh snapshot. */
  async function post(
    code: string,
    token: string,
    input: unknown,
    info: RequestInfo = {},
  ): Promise<LobbySnapshot> {
    rateLimit(`post:${token}`, limits.posts);
    limitAddress(info.ip, 'posts');
    const parsed = ClientMessage.safeParse(input);
    if (!parsed.success) {
      throw new RoomError(
        400,
        'BAD_REQUEST',
        parsed.error.issues[0]?.message ?? 'That message is not valid.',
      );
    }
    const msg = parsed.data;
    const key = await tokenKey(token);

    // Membership first, from the cheap shared read, so a stranger never takes the lobby's lock.
    // A device that looks unseated gets one fresh read (the shared one may be a second old).
    // Who's here is read alongside it, so a move waits for one trip rather than two.
    const presenceRead = loadPresence(code);
    presenceRead.catch(() => {});
    let known = await loadShared(code);
    if (!known) throw notFound();
    let seated = playerIdForToken(known, key) !== null;
    if (!seated) {
      known = await load(code);
      if (!known) throw notFound();
      seated = playerIdForToken(known, key) !== null;
    }
    if (msg.type === 'join') {
      if (!seated) limitAddress(info.ip, 'joins');
    } else if (!seated) {
      throw new GameError('NOT_A_PLAYER', 'You are not in this lobby. Join it first.');
    }

    const presence = await presenceRead;
    const linked =
      msg.type === 'start' || msg.type === 'playAgain'
        ? await prepareLink(code, key, msg, info)
        : undefined;

    // A linked game the host ends here should end in its own app too (after the save).
    let ending: { gameId: string; state: unknown } | undefined;
    let previous: Lobby | null = null;
    let refusal: { code: string; message: string } | undefined;
    const joiner = msg.type === 'join' ? info.from : undefined;
    const started = withLobby(
      code,
      (loaded) => {
        refusal = undefined;
        const seat = playerIdForToken(loaded, key);
        const now = ctx();
        // Whoever sent this is here, whatever the stored check-in says.
        const c = { ...now, presence: seat ? { ...presence, [seat]: now.now } : presence };
        ending = undefined;
        previous = loaded;
        // A game timer that came due before this message fires first.
        const current = msg.type === 'endGame' ? loaded : safeTimers(loaded, c);
        if (msg.type === 'join') {
          const joined = joinOrKnock(
            current,
            {
              tokenKey: key,
              newPlayerId: randomString(10, ID_ALPHABET),
              knockId: randomString(8, ID_ALPHABET),
              name: msg.name,
              avatar: cleanAvatar(msg.avatar),
              palette,
            },
            c,
          );
          // A removed player's knock is saved for the host, then refused below.
          refusal = joined.refusal;
          return { lobby: joined.lobby, result: joined.playerId ?? '' };
        }
        const me = playerIdForToken(current, key);
        if (!me) throw new GameError('NOT_A_PLAYER', 'You are not in this lobby. Join it first.');
        const before = settleHosts(current, { ...presence, [me]: c.now }, c);
        // The other app's room was opened for exactly these players; if the table changed while
        // it was being made, start again rather than seat the wrong people.
        if (linked && linked.playerIds.join() !== before.players.map((p) => p.id).join())
          throw new GameError(
            'TABLE_CHANGED',
            'Someone joined or left just then. Press Start again.',
          );
        const next = apply(before, me, msg, c, linked?.data);
        if (msg.type === 'endGame' && before.session && links[before.session.gameId])
          ending = { gameId: before.session.gameId, state: before.session.state };
        return { lobby: next, result: me };
      },
      joiner,
    );
    // The other app already opened a game for this Start; if it didn't take here (the table
    // changed, a second tap got there first), close it again rather than leave it dealt.
    const { lobby, result: playerId } = linked
      ? await started.catch(async (e: unknown) => {
          const gameId = (await load(code))?.selectedGameId;
          if (gameId) await endLink(gameId, linked.data);
          throw e;
        })
      : await started;

    if (refusal) throw new GameError(refusal.code, refusal.message);
    if (ending) await endLink(ending.gameId, ending.state);
    await notifyWaiting(previous, lobby);
    const fresh = await checkIn(code, playerId, presence);
    return callerSnapshot(lobby, playerId, fresh, ctx());
  }

  function apply(lobby: Lobby, me: string, msg: ClientMessage, c: Ctx, linked?: unknown): Lobby {
    if (!lobby.tables) return applyHere(lobby, me, msg, c, linked);
    const table = tableOf(lobby, me);
    if (table) {
      if (isTableMessage(msg.type))
        return onTable(lobby, table.id, (at) => applyHere(at, me, msg, c));
      if (msg.type === 'kick') return sendAway(lobby, me, msg.playerId, c);
      if (msg.type === 'addBot') return addTableBot(lobby, me, newBot(), c);
    }
    guardTables(lobby, me, msg);
    return tidyTables(applyHere(lobby, me, msg, c));
  }

  // Dealt from a shuffled palette, so bots don't turn up in the order the crests are listed.
  const newBot = () => ({
    newPlayerId: randomString(10, ID_ALPHABET),
    palette: palette
      .map((avatar) => ({ avatar, at: Math.random() }))
      .sort((a, b) => a.at - b.at)
      .map((x) => x.avatar),
    pick: Math.random(),
  });

  function applyHere(
    lobby: Lobby,
    me: string,
    msg: ClientMessage,
    c: Ctx,
    linked?: unknown,
  ): Lobby {
    switch (msg.type) {
      case 'join':
        return lobby; // handled by the caller
      case 'setGame':
        return setGame(lobby, me, msg.gameId, c);
      case 'setOptions':
        return setOptions(lobby, me, msg.options, c);
      case 'start':
        return start(
          lobby,
          me,
          { sessionId: randomString(10, ID_ALPHABET), seed: seed(), linked },
          c,
        );
      case 'action':
        return applyGameAction(
          lobby,
          me,
          { sessionId: msg.sessionId, seq: msg.seq, action: msg.action },
          c,
        );
      case 'playAgain':
        return playAgain(
          lobby,
          me,
          { sessionId: randomString(10, ID_ALPHABET), seed: seed(), linked },
          c,
        );
      case 'backToLobby':
        return backToLobby(lobby, me, c);
      case 'kick':
        return kick(lobby, me, msg.playerId, c);
      case 'transferHost':
        return transferHost(lobby, me, msg.playerId, c);
      case 'leave':
        return leave(lobby, me, c);
      case 'rename':
        return rename(lobby, me, msg.name, c);
      case 'setAvatar':
        if (!isKnownAvatar(msg.avatar))
          throw new GameError('BAD_REQUEST', 'That avatar does not exist.');
        return setAvatar(lobby, me, msg.avatar, c);
      case 'chat':
        return chat(lobby, me, msg.text, randomString(10, ID_ALPHABET), c);
      case 'createRejoinCode':
        return createRejoinCode(lobby, me, randomString(REJOIN_CODE_LENGTH, CODE_ALPHABET), c);
      case 'resetScores':
        return resetScores(lobby, me, c);
      case 'endGame':
        return endGameEarly(lobby, me, c, msg.save);
      case 'react':
        return react(lobby, me, msg.kind, randomString(10, ID_ALPHABET), c);
      case 'addBot':
        return addBot(lobby, me, newBot(), c);
      case 'setBotLevel':
        return setBotLevel(lobby, me, msg.level, c);
      case 'setLocked':
        return setLocked(lobby, me, msg.locked, c);
      case 'setPlayForAway':
        return setPlayForAway(lobby, me, msg.on, c);
      case 'setCasino':
        return setCasino(lobby, me, msg.pool, c);
      case 'setCasinoRefill':
        return setCasinoRefill(lobby, me, msg.on, c);
      case 'setTables':
        return setTables(lobby, me, msg.on, c);
      case 'openTable':
        return openTable(
          lobby,
          me,
          { tableId: randomString(8, ID_ALPHABET), gameId: msg.gameId },
          c,
        );
      case 'sit':
        return sit(lobby, me, msg.tableId, c);
      case 'standUp':
        return standUp(lobby, me, c);
      case 'closeTable':
        return closeTable(lobby, me, msg.tableId, c);
      case 'giveChips':
        return giveChips(lobby, me, msg.amount, c);
      case 'answerKnock':
        return answerKnock(lobby, me, msg.id, msg.allow, c);
    }
  }

  /**
   * Read the lobby for a device (token) or a TV (no token, optional display id).
   * Returns `unchanged` when the caller already has this version.
   */
  async function poll(
    code: string,
    who: {
      token?: string | null;
      displayId?: string | null;
      ip?: string | null;
      /** An internal read (not a screen): the display id isn't recorded as a TV. */
      internal?: boolean;
    },
    sinceVersion?: number | null,
    /** The version this screen was told about, if it was (see `onSaved`). */
    atLeast = 0,
  ): Promise<LobbySnapshot | UnchangedSnapshot> {
    rateLimit(`poll:${who.token ?? who.displayId ?? code}`, limits.polls);
    limitAddress(who.ip, 'polls');
    const presenceRead = loadPresenceShared(code);
    presenceRead.catch(() => {});
    let lobby = await loadShared(code, atLeast);
    if (!lobby) throw notFound();
    let presence = await presenceRead;

    const me = who.token ? playerIdForToken(lobby, await tokenKey(who.token)) : null;
    if (me) presence = await checkIn(code, me, presence);
    else if (who.displayId && !who.internal) {
      // A display id is client-chosen, so only a few distinct ones are ever recorded: past the
      // cap a new id is still served, just not counted.
      const id = `tv:${who.displayId}`;
      const tvs = Object.keys(presence).filter((k) => k.startsWith('tv:'));
      const fresh = tvs.filter((k) => now() - (presence[k] ?? 0) <= ONLINE_WINDOW_MS).length;
      if (id in presence || (fresh < TV_LIMIT && tvs.length < TV_FIELDS_MAX))
        presence = await checkIn(code, id, presence);
    }

    // Lazy host handover: only take the lock when the host really has been away.
    const c = { ...ctx(), presence };
    if (settleHosts(lobby, presence, c) !== lobby) {
      lobby = (
        await withLobby(code, (l) => ({
          lobby: settleHosts(l, presence, ctx()),
          result: null,
        }))
      ).lobby;
    }

    lobby = await checkLink(lobby);

    // A game timer that's due fires now (there are no alarms on Vercel).
    // Many screens poll right at a timer, so look again without the lock first: whoever got there
    // first has already fired it, and the rest only read the result.
    let due = safeTimerAt(lobby, c);
    if (due !== null && due <= c.now) {
      const latest = await load(code);
      if (!latest) throw notFound();
      if (latest.version !== lobby.version) {
        lobby = latest;
        if (readCacheMs > 0) cacheRead(code, Promise.resolve(latest));
        due = safeTimerAt(lobby, c);
      }
    }
    if (due !== null && due <= c.now) {
      let loaded: Lobby | null = null;
      lobby = (
        await withLobby(code, (l) => {
          loaded = l;
          return { lobby: safeTimers(l, { ...ctx(), presence }), result: null };
        })
      ).lobby;
      await notifyWaiting(loaded, lobby);
    }

    if (sinceVersion === lobby.version) {
      // At a casino table, only its own game's timer matters to this phone.
      const table = tableOf(lobby, me);
      const timerAt = table
        ? safeTimerAt(atTable(lobby, table), c)
        : lobby.tables
          ? null
          : safeTimerAt(lobby, c);
      const fresh = (id: string) => c.now - (presence[id] ?? 0) <= ONLINE_WINDOW_MS;
      return {
        unchanged: true,
        version: lobby.version,
        online: lobby.players.filter((p) => p.bot || fresh(p.id)).map((p) => p.id),
        displays: Object.keys(presence).filter((id) => id.startsWith('tv:') && fresh(id)).length,
        serverNow: c.now,
        ...(timerAt !== null ? { timerAt } : {}),
      };
    }
    return callerSnapshot(lobby, me, presence, c);
  }

  /**
   * While a linked game runs, ask its app (at most every `linkCheckMs` per lobby on this
   * instance) whether it's over, and settle the lobby if so. A failed check just waits for the
   * next one.
   */
  async function checkLink(lobby: Lobby): Promise<Lobby> {
    const session = lobby.session;
    const link = session && lobby.status === 'in_game' ? links[session.gameId] : undefined;
    if (!session || !link) return lobby;
    const t = now();
    if (t - (linkChecks.get(session.id) ?? 0) < linkCheckMs) return lobby;
    linkChecks.set(session.id, t);
    if (linkChecks.size > 1000) linkChecks.clear();
    let status: LinkStatus;
    try {
      status = await link.check(session.state);
    } catch (e) {
      console.error('[jackdaw] linked game check failed', e);
      return lobby;
    }
    if (!status.over) return lobby;
    return (
      await withLobby(lobby.code, (l) => ({
        lobby: settleLinked(l, session.id, status, ctx()),
        result: null,
      }))
    ).lobby;
  }

  /**
   * A server-only move for the lobby's current session (GameModule.serverActionSchema), made by
   * the server itself, e.g. a live room reporting its scores. Not reachable over HTTP: callers
   * check their own signature first. Throws (stale session, bad shape, refused) like a move.
   */
  async function serverAction(code: string, sessionId: string, action: unknown): Promise<void> {
    await withLobby(code, (l) => ({
      lobby: applyServerAction(l, { sessionId, action }, ctx()),
      result: null,
    }));
  }

  /** Tell a linked game's app the host ended it here. Best effort: Jackdaw has already moved on. */
  async function endLink(gameId: string, state: unknown) {
    try {
      await links[gameId]?.end?.(state);
    } catch (e) {
      console.error('[jackdaw] ending a linked game failed', e);
    }
  }

  /**
   * Remember (or, with null, forget) this player's push subscription for the lobby, so they're
   * notified when it's their move.
   */
  async function setPush(
    code: string,
    token: string,
    subscription: unknown,
    info: RequestInfo = {},
  ): Promise<void> {
    rateLimit(`push:${token}`, 10);
    limitAddress(info.ip, 'posts');
    if (!opts.push) throw new RoomError(501, 'NOT_SET_UP', 'Notifications aren’t set up here.');
    if (subscription !== null && !isPushSubscription(subscription))
      throw new RoomError(400, 'BAD_REQUEST', 'That isn’t a push subscription.');
    const lobby = await loadShared(code);
    if (!lobby) throw notFound();
    const me = playerIdForToken(lobby, await tokenKey(token));
    if (!me) throw new GameError('NOT_A_PLAYER', 'You are not in this lobby. Join it first.');
    const value = subscription
      ? JSON.stringify({
          endpoint: subscription.endpoint,
          keys: { p256dh: subscription.keys.p256dh, auth: subscription.keys.auth },
        })
      : '';
    await storage.hset(pushKey(code), me, value, LOBBY_TTL_SECONDS);
  }

  /** Move a seat to this device with a one-time rejoin code. */
  async function redeemRejoin(
    code: string,
    token: string,
    rejoinCode: string,
    info: RequestInfo = {},
  ): Promise<LobbySnapshot> {
    rateLimit(`rejoin:${token}`, 10);
    limitAddress(info.ip, 'posts');
    const key = await tokenKey(token);
    // A wrong guess counts against the address like a wrong lobby code does.
    const invalid = () => {
      if (info.ip) noteMiss(info.ip);
      return new GameError('REJOIN_INVALID', 'That rejoin code is wrong or has expired.');
    };
    // Check the lobby and the code from cheap reads before taking the lock.
    const usable = (l: Lobby) => {
      const entry = l.rejoinCodes[rejoinCode];
      return Boolean(entry && entry.expiresAt > now());
    };
    let known = await loadShared(code);
    if (!known) throw notFound();
    if (!usable(known)) {
      known = await load(code);
      if (!known) throw notFound();
      if (!usable(known)) throw invalid();
    }
    const presence = await loadPresence(code);
    const { lobby, result: playerId } = await withLobby(code, (current) => {
      try {
        const out = redeemRejoinCode(current, rejoinCode, key, ctx());
        return { lobby: out.lobby, result: out.playerId };
      } catch (e) {
        if (e instanceof GameError && e.code === 'REJOIN_INVALID' && info.ip) noteMiss(info.ip);
        throw e;
      }
    });
    // Notifications belonged to the old device.
    if (opts.push) await storage.hset(pushKey(code), playerId, '', LOBBY_TTL_SECONDS);
    const fresh = await checkIn(code, playerId, presence);
    return callerSnapshot(lobby, playerId, fresh, ctx());
  }

  /**
   * The lobby's full record for the Game stats menu. Fetched on demand rather than with every
   * poll, since history can hold 200 games. Everything in it was revealed when each game ended.
   */
  async function stats(
    code: string,
    who: { token?: string | null; ip?: string | null } = {},
  ): Promise<{ stats: LobbyStats; history: HistoryEntry[] }> {
    // One bucket per caller, not per lobby, so one noisy phone can't lock everyone out of stats.
    rateLimit(`stats:${who.token ?? who.ip ?? code}`, limits.polls);
    limitAddress(who.ip, 'polls');
    const lobby = await loadShared(code);
    if (!lobby) throw notFound();
    return { stats: lobbyStats(lobby.history), history: lobby.history };
  }

  /**
   * Logs that a device opened the site, once a day, or, given `pages`, what it looked at since.
   * Does nothing (and stores nothing) when the visit log is off.
   */
  async function visit(
    token: string,
    name: string | undefined,
    info: RequestInfo = {},
    pages?: TrackLook[],
  ) {
    if (!tracker) return;
    rateLimit(`visit:${token}`, 5);
    if (info.ip) rateLimit(`visit-ip:${info.ip}`, 30, VISIT_WINDOW_MS);
    const key = await tokenKey(token);
    const work = (
      pages ? tracker.looked(key, pages) : tracker.visit(key, name, info.from ?? {})
    ).catch((e) => console.error('[jackdaw] the visit log failed', e));
    if (opts.defer) opts.defer(work);
    else await work;
  }

  return {
    create,
    post,
    visit,
    poll,
    redeemRejoin,
    stats,
    setPush,
    checkAddress,
    noteMiss,
    serverAction,
  };
}

export type RoomRuntime = ReturnType<typeof createRoomRuntime>;
