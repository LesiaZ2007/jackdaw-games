import type { ClientMessage, ErrorBody, LobbySnapshot, LobbyStatus } from '@jackdaw/engine';
import type { UnchangedSnapshot } from '@jackdaw/server';
import type { BellLine } from './bell';
import { observeServerTime, serverClock } from './clock';

/**
 * RoomTransport: how a screen talks to its lobby. Game and lobby UI only use this interface,
 * so swapping polling for WebSockets later doesn't touch them.
 */
export interface RoomTransport {
  /** Start receiving snapshots. Returns an unsubscribe function. */
  subscribe(
    onSnapshot: (s: LobbySnapshot) => void,
    onError?: (e: TransportError) => void,
    /** Called after every poll that reached the server, even when nothing changed. */
    onReach?: () => void,
  ): () => void;
  /** Send one message; resolves with the caller's fresh snapshot or rejects with TransportError. */
  send(message: ClientMessage): Promise<LobbySnapshot>;
  /** Fetch now instead of waiting for the next tick. */
  refresh(): void;
  close(): void;
}

export class TransportError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'TransportError';
  }
}

/** Headers the server reads: a player's device token, or a TV's display id. */
export function identityHeaders(who: {
  token?: string;
  displayId?: string;
}): Record<string, string> {
  const headers: Record<string, string> = {};
  if (who.token) headers['x-player-token'] = who.token;
  if (who.displayId) headers['x-display-id'] = who.displayId;
  return headers;
}

/**
 * How long to wait before the next poll, as in Avalon: quick while things are happening, slower
 * as the lobby sits idle, and slow in a hidden tab.
 */
export function pollDelay(opts: {
  status: LobbyStatus | null;
  idlePolls: number;
  hidden: boolean;
  /** How long nothing has changed and nobody has acted, in ms. */
  idleMs?: number;
}): number {
  if (opts.hidden) return 8000;
  // Long-idle screens slow down further. Still well inside the 45s online window.
  if ((opts.idleMs ?? 0) >= 10 * 60_000) return 12_000;
  if ((opts.idleMs ?? 0) >= 2 * 60_000) return 6000;
  if (opts.status !== 'in_game') return opts.idlePolls >= 12 ? 4000 : 2500;
  if (opts.idlePolls >= 12) return 3000;
  if (opts.idlePolls >= 4) return 2200;
  return 1500;
}

/** Apply an "unchanged" poll (just presence) to the last snapshot. Same object if nothing moved. */
export function mergeUnchanged(snapshot: LobbySnapshot, patch: UnchangedSnapshot): LobbySnapshot {
  const online = new Set(patch.online);
  const moved =
    patch.displays !== snapshot.displays ||
    snapshot.players.some((p) => p.online !== online.has(p.id));
  if (!moved) return snapshot;
  return {
    ...snapshot,
    displays: patch.displays,
    players: snapshot.players.map((p) => ({ ...p, online: online.has(p.id) })),
  };
}

async function readError(res: Response): Promise<TransportError> {
  try {
    const body = (await res.json()) as Partial<ErrorBody>;
    if (body.error) return new TransportError(res.status, body.error.code, body.error.message);
  } catch {
    // fall through
  }
  return new TransportError(
    res.status,
    'HTTP_' + res.status,
    'Could not reach the lobby. Retrying…',
  );
}

export interface PollingOptions {
  code: string;
  /** Players send their device token; TVs send a display id instead. */
  token?: string;
  displayId?: string;
  baseUrl?: string;
  fetch?: typeof fetch;
  /** Opens this lobby's bell (bell.ts), where the site has one. */
  bell?: (heard: (version: number) => void, up: (on: boolean) => void) => BellLine;
  /** For tests. Defaults to the global document, if any. */
  document?: Pick<Document, 'hidden' | 'addEventListener' | 'removeEventListener'>;
}

/** With the bell on, polls are only a check-in and a safety net (well inside the 45s online window). */
export const BELL_POLL_MS = 12_000;
/** The closest together two bell-driven polls come, so a burst of saves is one look, not ten. */
export const BELL_GAP_MS = 300;
const BELL_TRIES = 4;

/** Polls GET /api/lobby/:code?v=N and posts messages to the same URL. */
export class PollingTransport implements RoomTransport {
  private snapshot: LobbySnapshot | null = null;
  private listeners = new Set<{
    onSnapshot: (s: LobbySnapshot) => void;
    onError?: (e: TransportError) => void;
    onReach?: () => void;
  }>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** When the game's next timer fires (server time), to poll right then. */
  private timerAt: number | null = null;
  private inFlight = false;
  private idlePolls = 0;
  /** Failed polls in a row, for backing off. */
  private failures = 0;
  /** When the lobby last changed or this screen last sent something. */
  private lastActiveAt = Date.now();
  /** A real-time game's poll interval while it runs (GameUi.livePollMs), or null. */
  private livePollMs: number | null = null;
  private stopped = false;
  private bell: BellLine | null = null;
  private bellOn = false;
  /** The newest version the bell has told of. */
  private wanted = 0;
  /** Polls in a row that didn't have it yet. */
  private missed = 0;
  private sending = 0;
  private lastPollAt = 0;
  private readonly fetch: typeof fetch;
  private readonly doc: PollingOptions['document'];
  private readonly url: string;

  constructor(private opts: PollingOptions) {
    this.fetch = opts.fetch ?? globalThis.fetch.bind(globalThis);
    this.doc = opts.document ?? (typeof document === 'undefined' ? undefined : document);
    this.url = `${opts.baseUrl ?? ''}/api/lobby/${encodeURIComponent(opts.code)}`;
    this.doc?.addEventListener('visibilitychange', this.onVisibility);
  }

  get latest(): LobbySnapshot | null {
    return this.snapshot;
  }

  subscribe(
    onSnapshot: (s: LobbySnapshot) => void,
    onError?: (e: TransportError) => void,
    onReach?: () => void,
  ) {
    const entry = { onSnapshot, onError, onReach };
    this.listeners.add(entry);
    if (this.snapshot) onSnapshot(this.snapshot);
    if (this.listeners.size === 1 && !this.timer && !this.inFlight) void this.poll();
    this.bell ??= this.opts.bell?.(this.onBell, this.onBellUp) ?? null;
    return () => {
      this.listeners.delete(entry);
      if (this.listeners.size === 0) this.clearTimer();
    };
  }

  async send(message: ClientMessage): Promise<LobbySnapshot> {
    // The bell also rings for this screen's own move, whose reply is already on its way.
    this.sending++;
    try {
      return await this.post(message);
    } finally {
      this.sending--;
      if (this.behind()) this.schedule();
    }
  }

  private async post(message: ClientMessage): Promise<LobbySnapshot> {
    const sentAt = Date.now();
    const res = await this.fetch(this.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...identityHeaders(this.opts) },
      body: JSON.stringify(message),
      cache: 'no-store',
    });
    if (!res.ok) throw await readError(res);
    const snapshot = (await res.json()) as LobbySnapshot;
    this.heard(snapshot, sentAt);
    // The reply is a fresh read, so it stands in for the "poll right after sending".
    this.idlePolls = 0;
    this.lastActiveAt = Date.now();
    this.publish(snapshot);
    this.schedule();
    return snapshot;
  }

  /** Poll every `ms` while a game is running (null for the usual pace). */
  setLivePoll(ms: number | null) {
    this.livePollMs = ms === null ? null : Math.max(600, ms);
  }

  refresh() {
    if (this.inFlight || this.stopped) return;
    this.clearTimer();
    void this.poll();
  }

  close() {
    this.stopped = true;
    this.clearTimer();
    this.bell?.close();
    this.bell = null;
    this.listeners.clear();
    this.doc?.removeEventListener('visibilitychange', this.onVisibility);
  }

  private onVisibility = () => {
    if (this.doc?.hidden) return;
    this.bell?.check();
    this.refresh();
  };

  private onBell = (version: number) => {
    if (version <= this.wanted) return;
    this.wanted = version;
    if (this.behind() && !this.inFlight && this.sending === 0) this.schedule();
  };

  private onBellUp = (on: boolean) => {
    if (on === this.bellOn || this.stopped) return;
    this.bellOn = on;
    // Anything saved while the line was down was missed, so look once now.
    if (on) this.refresh();
    else if (!this.inFlight) this.schedule();
  };

  /** The bell has told of a version this screen hasn't seen. */
  private behind(): boolean {
    return this.snapshot !== null && this.wanted > this.snapshot.version;
  }

  private clearTimer() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private schedule() {
    if (this.stopped || this.listeners.size === 0) return;
    this.clearTimer();
    const hidden = Boolean(this.doc?.hidden);
    const live = this.livePollMs !== null && this.snapshot?.status === 'in_game' && !hidden;
    let delay = this.bellOn
      ? BELL_POLL_MS
      : live
        ? this.livePollMs!
        : pollDelay({
            status: this.snapshot?.status ?? null,
            idlePolls: this.idlePolls,
            hidden,
            idleMs: Date.now() - this.lastActiveAt,
          });
    // Told of something new: look now, though no more often than the game asks for.
    if (this.behind() && this.sending === 0) {
      const gap = live ? this.livePollMs! : BELL_GAP_MS;
      delay = Math.max(0, this.lastPollAt + gap - Date.now());
    }
    // After failed polls (rate limited, down, offline) wait longer each time, up to 15s.
    if (this.failures > 0)
      delay = Math.max(delay, Math.min(15_000, 2000 * 2 ** (this.failures - 1)));
    // A game timer due sooner (the next deal, a turn running out): poll just after it, spread
    // out so the screens don't all arrive together. A hidden tab doesn't wake for it.
    const untilTimer =
      this.timerAt === null || hidden || this.failures > 0
        ? Infinity
        : this.timerAt -
          serverClock() +
          // With the bell, the first screen there tells the rest.
          (this.bellOn ? 60 + Math.random() * 300 : 150 + Math.random() * 600);
    const least = this.behind() ? 0 : 100;
    this.timer = setTimeout(() => void this.poll(), Math.max(least, Math.min(delay, untilTimer)));
  }

  /** Learn the server's clock and the game's next timer from any reply. */
  private heard(body: { serverNow?: number; timerAt?: number }, sentAt: number) {
    if (typeof body.serverNow === 'number') observeServerTime(body.serverNow, sentAt, Date.now());
    this.timerAt = typeof body.timerAt === 'number' ? body.timerAt : null;
  }

  private publish(snapshot: LobbySnapshot) {
    if (snapshot === this.snapshot) return;
    // Ignore a reply that is older than what we already show (e.g. a slow poll racing a send).
    if (this.snapshot && snapshot.version < this.snapshot.version) return;
    this.snapshot = snapshot;
    for (const l of this.listeners) l.onSnapshot(snapshot);
  }

  private async poll() {
    if (this.stopped || this.inFlight) return;
    this.inFlight = true;
    this.timer = null;
    try {
      const want = this.wanted;
      const v = this.snapshot
        ? `?v=${this.snapshot.version}${this.behind() ? `&want=${want}` : ''}`
        : '';
      const sentAt = Date.now();
      this.lastPollAt = sentAt;
      const res = await this.fetch(this.url + v, {
        headers: identityHeaders(this.opts),
        cache: 'no-store',
      });
      if (!res.ok) throw await readError(res);
      const body = (await res.json()) as LobbySnapshot | UnchangedSnapshot;
      this.heard(body, sentAt);
      this.failures = 0;
      // What the bell told of isn't readable yet (a lagging copy): ask a few times more, then go
      // back to the usual pace.
      if (want <= body.version) this.missed = 0;
      else if (++this.missed >= BELL_TRIES) {
        this.wanted = 0;
        this.missed = 0;
      }
      if ('unchanged' in body) {
        this.idlePolls++;
        if (this.snapshot) this.publish(mergeUnchanged(this.snapshot, body));
      } else {
        this.idlePolls = 0;
        this.lastActiveAt = Date.now();
        this.publish(body);
      }
      for (const l of this.listeners) l.onReach?.();
    } catch (e) {
      const err =
        e instanceof TransportError
          ? e
          : new TransportError(0, 'NETWORK', 'Connection lost. Retrying…');
      this.failures++;
      for (const l of this.listeners) l.onError?.(err);
      // A lobby that's gone won't come back: stop polling.
      if (err.status === 404) this.stopped = true;
    } finally {
      this.inFlight = false;
      this.schedule();
    }
  }
}
