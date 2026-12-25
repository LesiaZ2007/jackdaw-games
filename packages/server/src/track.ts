import type { HistoryEntry, Lobby } from '@jackdaw/engine';
import type { RoomStorage } from './storage';

/**
 * The visit log behind /track: who came, roughly from where, and what was played. Recorded only
 * when the site's owner turns it on (`RuntimeOptions.track`). Nothing is written for a poll, only
 * when someone visits (once per device per day) or a lobby really changes: opened, joined, a game
 * started or finished.
 *
 * It never holds a client address or a device token: the place is the city the host worked out,
 * and entries are deleted after 90 days.
 */

export const TRACK_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;
const TRACK_TTL_SECONDS = TRACK_DAYS * 24 * 60 * 60;
/** Outlives the UTC day it guards, wherever in it the visit came. */
const SEEN_TTL_SECONDS = 25 * 60 * 60;

export type TrackKind = 'visit' | 'created' | 'joined' | 'started' | 'finished';
export type TrackDevice = 'phone' | 'tablet' | 'computer';

/** Where a request came from, as the host's own geolocation headers put it. */
export interface TrackPlace {
  city?: string;
  /** The host's short code, such as CA in the United States. */
  region?: string;
  /** Two letters. */
  country?: string;
}

/** What a request says about whoever sent it, beyond their address. */
export interface TrackFrom {
  place?: TrackPlace;
  device?: TrackDevice;
}

export interface TrackEntry extends TrackFrom {
  kind: TrackKind;
  at: number;
  /** Who visited, opened the lobby or joined it. */
  name?: string;
  code?: string;
  gameId?: string;
  /** Started and finished games: the people who played, and how many bots sat with them. */
  players?: string[];
  bots?: number;
  /** Finished games. Neither is set when the game was dropped partway. */
  winners?: string[];
  ms?: number;
}

const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10);
const dayKey = (day: string) => `jackdaw:track:${day}`;
const seenKey = (day: string, device: string) => `jackdaw:track-seen:${day}:${device}`;

/** A header's text made safe to keep and show: decoded, one line, short. */
function clean(raw: string | null, max: number): string | undefined {
  if (!raw) return undefined;
  let text = raw;
  try {
    text = decodeURIComponent(raw);
  } catch {
    // Not percent-encoded after all.
  }
  return (
    text
      .replace(/[\p{C}\s]+/gu, ' ')
      .trim()
      .slice(0, max) || undefined
  );
}

/**
 * The place and kind of device behind a request. Vercel sets the x-vercel-ip-* headers itself; on
 * Cloudflare the Worker does (apps/web/lib/visitor-place.ts). Elsewhere there's no place.
 */
export function trackFrom(headers: Headers): TrackFrom {
  const city = clean(headers.get('x-vercel-ip-city'), 60);
  const region = clean(headers.get('x-vercel-ip-country-region'), 10);
  const country = clean(headers.get('x-vercel-ip-country'), 2);
  const place = {
    ...(city ? { city } : {}),
    ...(region ? { region } : {}),
    ...(country ? { country } : {}),
  };
  const agent = headers.get('user-agent') ?? '';
  const device: TrackDevice | undefined = !agent
    ? undefined
    : /iPad|Tablet|Android(?!.*Mobile)/i.test(agent)
      ? 'tablet'
      : /Mobi|iPhone|iPod/i.test(agent)
        ? 'phone'
        : 'computer';
  return {
    ...(Object.keys(place).length > 0 ? { place } : {}),
    ...(device ? { device } : {}),
  };
}

interface Play {
  id: string;
  gameId: string;
  startedAt: number;
  playerIds: string[];
}

/** The games being played in a lobby, by session id: one, or one per casino table. */
function playsIn(lobby: Lobby): Map<string, Play> {
  const all = [lobby, ...(lobby.tables ?? [])];
  return new Map(
    all.flatMap((at) =>
      at.status === 'in_game' && at.session ? [[at.session.id, at.session] as const] : [],
    ),
  );
}

const recordOf = (lobby: Lobby, play: Play): HistoryEntry | undefined =>
  lobby.history.find(
    (h) =>
      h.gameId === play.gameId &&
      h.startedAt === play.startedAt &&
      h.players.some((id) => play.playerIds.includes(id)),
  );

/**
 * What happened between two saves of a lobby. `from` belongs to whoever sent the message, so only
 * pass it when that's the person joining.
 */
export function trackChanges(
  before: Lobby,
  after: Lobby,
  at: number,
  from: TrackFrom = {},
): TrackEntry[] {
  const out: TrackEntry[] = [];
  const here = new Set(before.players.map((p) => p.id));
  for (const p of after.players)
    if (!p.bot && !here.has(p.id))
      out.push({ kind: 'joined', at, name: p.name, code: after.code, ...from });

  const people = new Map([...before.players, ...after.players].map((p) => [p.id, p]));
  const seats = (play: Play) => {
    const seated = play.playerIds.flatMap((id) => people.get(id) ?? []);
    const bots = seated.filter((p) => p.bot).length;
    return {
      players: seated.filter((p) => !p.bot).map((p) => p.name),
      ...(bots > 0 ? { bots } : {}),
    };
  };
  const was = playsIn(before);
  const is = playsIn(after);
  for (const [id, play] of was) {
    if (is.has(id)) continue;
    const record = recordOf(after, play);
    out.push({
      kind: 'finished',
      at,
      code: after.code,
      gameId: play.gameId,
      ...seats(play),
      ...(record
        ? {
            winners: record.winners.map((w) => record.names[w] ?? people.get(w)?.name ?? 'Someone'),
            ms: record.endedAt - record.startedAt,
          }
        : {}),
    });
  }
  for (const [id, play] of is)
    if (!was.has(id))
      out.push({ kind: 'started', at, code: after.code, gameId: play.gameId, ...seats(play) });
  return out;
}

export function createTracker({
  storage,
  now = Date.now,
}: {
  storage: RoomStorage;
  now?: () => number;
}) {
  async function add(entries: TrackEntry[]): Promise<void> {
    await Promise.all(
      entries.map((e) =>
        storage.hset(
          dayKey(dayOf(e.at)),
          crypto.randomUUID(),
          JSON.stringify(e),
          TRACK_TTL_SECONDS,
        ),
      ),
    );
  }

  /** Logs a visit unless this device (its hashed token) already has one today. */
  async function visit(deviceKey: string, name: string | undefined, from: TrackFrom) {
    const at = now();
    if (!(await storage.setIfAbsent(seenKey(dayOf(at), deviceKey), '1', SEEN_TTL_SECONDS))) return;
    await add([{ kind: 'visit', at, ...(name ? { name } : {}), ...from }]);
  }

  /** The last `days` UTC days and today so far, newest first. */
  async function list(days: number): Promise<TrackEntry[]> {
    const today = now();
    const count = Math.min(Math.max(Math.floor(days), 0), TRACK_DAYS) + 1;
    const pages = await Promise.all(
      Array.from({ length: count }, (_, i) => storage.hgetall(dayKey(dayOf(today - i * DAY_MS)))),
    );
    return pages
      .flatMap((page) => Object.values(page))
      .flatMap((raw) => {
        try {
          return [JSON.parse(raw) as TrackEntry];
        } catch {
          return [];
        }
      })
      .sort((a, b) => b.at - a.at);
  }

  return { add, visit, list };
}
