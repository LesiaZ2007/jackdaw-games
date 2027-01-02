import type { HistoryEntry, Lobby } from '@jackdaw/engine';
import type { RoomStorage } from './storage';

/**
 * The visit log behind /track: who came, roughly from where, and what was played. Recorded only
 * when the site's owner turns it on (`RuntimeOptions.track`). Nothing is written for a poll, only
 * when someone visits (once per device per day, then a few times as they look around) or a lobby
 * really changes: opened, joined, a game started or finished.
 *
 * It never holds a client address or a device token: the place is the city the host worked out,
 * what sent a visitor is only its name, the device is its system, model and screen size, and
 * entries are deleted after 90 days. A device's own entries share a short mark (`who`), so that one
 * visitor's history can be read in order. It's cut from the token's hash, and nothing can be opened
 * or looked up with it.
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
  /** Roughly where that is, to a tenth of a degree: the city, not the street. */
  lat?: number;
  lon?: number;
}

/** One stop on a visit: one of the site's own pages, and how far down it someone got. */
export interface TrackLook {
  path: string;
  /** When they came to it, and how many seconds it was in front of them. */
  at?: number;
  secs?: number;
  /** 0 to 100. Not set when the whole page fit the screen. */
  depth?: number;
  /** The last heading they got to. */
  reached?: string;
}

/** What a visit was seen on. Sizes are in CSS pixels, [width, height]. */
export interface TrackScreen {
  /** Windows, iPhone and so on. */
  system: string;
  /** Only when the browser gives it. iPhones and computers don't. */
  model?: string;
  /** A phone's or tablet's short side comes first, whichever way it's held. */
  size: [number, number];
  /** What the page had to fit in. */
  window: [number, number];
  /** Real pixels to a CSS pixel. */
  dpr?: number;
}

/** What a request says about whoever sent it, beyond their address. */
export interface TrackFrom {
  place?: TrackPlace;
  device?: TrackDevice;
  /** Visits: the screen. Not set on entries from before it was kept. */
  screen?: TrackScreen;
  /** Visits: what sent them, as `sourceOf` (source.ts) names it. */
  via?: string;
  /** The device's mark (`markOf`). Not set on entries from before it was kept. */
  who?: string;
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
  /** The mark of each of `players`, or null for a seat with no device. */
  whos?: (string | null)[];
  bots?: number;
  /** Finished games. Neither is set when the game was dropped partway. */
  winners?: string[];
  ms?: number;
  /** Visits: the pages looked at, in order. One they went back to is there again. */
  pages?: TrackLook[];
}

/** An entry as the log gives it back. `id` is what `remove` takes. */
export type LoggedEntry = TrackEntry & { id: string };

const LOGGED_ID = /^(\d{4}-\d{2}-\d{2})_([0-9a-f-]{36})$/;

const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10);
const dayKey = (day: string) => `jackdaw:track:${day}`;
/** A device's mark in the log, from its hashed token. */
export const markOf = (deviceKey: string) => deviceKey.slice(0, 12);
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
  return line(text, max);
}

const line = (text: string, max: number) =>
  text
    .replace(/[\p{C}\s]+/gu, ' ')
    .trim()
    .slice(0, max) || undefined;

/** The only pages the log keeps. A lobby's address holds its code, so lobbies aren't here. */
const PAGES = /^\/(?:about|games(?:\/[a-z0-9-]{1,40})?)?$/;
const MAX_LOOKS = 40;

/** The pages a browser says it showed, made safe to keep. */
export function cleanLooks(raw: unknown): TrackLook[] {
  if (!Array.isArray(raw)) return [];
  const out: TrackLook[] = [];
  for (const item of raw.slice(0, 2 * MAX_LOOKS)) {
    const { path, at, secs, depth, reached } = (item ?? {}) as Record<string, unknown>;
    if (typeof path !== 'string' || !PAGES.test(path)) continue;
    const heading = typeof reached === 'string' ? line(reached, 60) : undefined;
    out.push({
      path,
      ...(typeof at === 'number' && Number.isFinite(at) ? { at: Math.round(at) } : {}),
      ...(typeof secs === 'number' && secs >= 1 && secs <= DAY_MS / 1000
        ? { secs: Math.round(secs) }
        : {}),
      ...(typeof depth === 'number' && depth >= 0 && depth <= 100
        ? { depth: Math.round(depth) }
        : {}),
      ...(heading ? { reached: heading } : {}),
    });
    if (out.length === MAX_LOOKS) break;
  }
  return out;
}

function systemOf(agent: string, touch: boolean): string {
  if (/iPhone|iPod/i.test(agent)) return 'iPhone';
  // iPads say they're Macs, but no Mac has a touchscreen.
  if (/iPad/i.test(agent) || (/Macintosh/i.test(agent) && touch)) return 'iPad';
  if (/Android/i.test(agent)) return 'Android';
  if (/Windows/i.test(agent)) return 'Windows';
  if (/CrOS/i.test(agent)) return 'ChromeOS';
  if (/Macintosh/i.test(agent)) return 'Mac';
  return /Linux/i.test(agent) ? 'Linux' : 'Other';
}

/** The screen a browser says it has, made safe to keep. Empty when it makes no sense. */
export function cleanScreen(raw: unknown, agent: string): Pick<TrackFrom, 'screen' | 'device'> {
  const { sw, sh, vw, vh, dpr, touch, model } = (raw ?? {}) as Record<string, unknown>;
  const sizes = [sw, sh, vw, vh].map((v) =>
    typeof v === 'number' && v >= 1 && v <= 20_000 ? Math.round(v) : 0,
  );
  if (sizes.includes(0)) return {};
  const [w, h, ww, wh] = sizes as [number, number, number, number];
  const system = systemOf(agent, typeof touch === 'number' && touch > 1);
  const turns = ['iPhone', 'iPad', 'Android'].includes(system);
  const named = typeof model === 'string' ? line(model.replace(/[^\w .()+-]/g, ''), 40) : undefined;
  return {
    ...(system === 'iPad' ? { device: 'tablet' } : {}),
    screen: {
      system,
      ...(named ? { model: named } : {}),
      size: turns && w > h ? [h, w] : [w, h],
      window: [ww, wh],
      ...(typeof dpr === 'number' && dpr > 0 && dpr < 20
        ? { dpr: Math.round(dpr * 100) / 100 }
        : {}),
    },
  };
}

/** A latitude or longitude to a tenth of a degree. */
function degrees(raw: string | null, most: number): number | undefined {
  const n = raw?.trim() ? Number(raw) : NaN;
  return Math.abs(n) <= most ? Math.round(n * 10) / 10 : undefined;
}

/**
 * The place and kind of device behind a request. Vercel sets the x-vercel-ip-* headers itself; on
 * Cloudflare the Worker does (apps/web/lib/visitor-place.ts). Elsewhere there's no place.
 */
export function trackFrom(headers: Headers): TrackFrom {
  const city = clean(headers.get('x-vercel-ip-city'), 60);
  const region = clean(headers.get('x-vercel-ip-country-region'), 10);
  const country = clean(headers.get('x-vercel-ip-country'), 2);
  const lat = degrees(headers.get('x-vercel-ip-latitude'), 90);
  const lon = degrees(headers.get('x-vercel-ip-longitude'), 180);
  const place = {
    ...(city ? { city } : {}),
    ...(region ? { region } : {}),
    ...(country ? { country } : {}),
    ...(lat !== undefined && lon !== undefined ? { lat, lon } : {}),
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
  const people = new Map([...before.players, ...after.players].map((p) => [p.id, p]));
  const marks = new Map(
    Object.entries({ ...before.seats, ...after.seats }).map(([key, id]) => [id, markOf(key)]),
  );
  for (const p of after.players) {
    if (p.bot || here.has(p.id)) continue;
    const who = marks.get(p.id);
    out.push({
      kind: 'joined',
      at,
      name: p.name,
      code: after.code,
      ...from,
      ...(who ? { who } : {}),
    });
  }
  const seats = (play: Play) => {
    const seated = play.playerIds.flatMap((id) => people.get(id) ?? []);
    const bots = seated.filter((p) => p.bot).length;
    const players = seated.filter((p) => !p.bot);
    return {
      players: players.map((p) => p.name),
      whos: players.map((p) => marks.get(p.id) ?? null),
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
    const id = crypto.randomUUID();
    if (!(await storage.setIfAbsent(seenKey(dayOf(at), deviceKey), id, SEEN_TTL_SECONDS))) return;
    const entry: TrackEntry = {
      kind: 'visit',
      at,
      ...(name ? { name } : {}),
      ...from,
      who: markOf(deviceKey),
    };
    await storage.hset(dayKey(dayOf(at)), id, JSON.stringify(entry), TRACK_TTL_SECONDS);
  }

  /**
   * Adds the pages a device looked at to its visit, replacing what it said before. They go in a
   * field of their own beside the visit's, so nothing has to be read and written back.
   */
  async function looked(deviceKey: string, seen: TrackLook[]) {
    if (seen.length === 0) return;
    // The times are the visitor's own clock's. One that's far off is left out.
    const [from, to] = [now() - 2 * DAY_MS, now() + 5 * 60_000];
    const pages = seen.map(({ at, ...look }) =>
      at !== undefined && at > from && at < to ? { ...look, at } : look,
    );
    // The UTC day can turn over partway through a visit: in the evening, in the Americas.
    for (const day of [dayOf(now()), dayOf(now() - DAY_MS)]) {
      const id = await storage.get(seenKey(day, deviceKey));
      if (!id) continue;
      // Visits logged before pages were kept left a '1' here instead of their id.
      if (id !== '1')
        await storage.hset(dayKey(day), `${id}+`, JSON.stringify(pages), TRACK_TTL_SECONDS);
      return;
    }
  }

  /** The last `days` UTC days and today so far, newest first. */
  async function list(days: number): Promise<LoggedEntry[]> {
    const today = now();
    const count = Math.min(Math.max(Math.floor(days), 0), TRACK_DAYS) + 1;
    // One round trip however long the range: Cloudflare caps the requests a page may make.
    const on = Array.from({ length: count }, (_, i) => dayOf(today - i * DAY_MS));
    const logs = await storage.hgetallMany(on.map(dayKey));
    const read = <T>(raw: string | undefined): T | undefined => {
      try {
        return raw === undefined ? undefined : (JSON.parse(raw) as T);
      } catch {
        return undefined;
      }
    };
    return logs
      .flatMap((log, i) =>
        Object.entries(log).flatMap(([id, raw]) => {
          const entry = id.endsWith('+') ? undefined : read<TrackEntry>(raw);
          if (!entry) return [];
          const pages = read<TrackLook[]>(log[`${id}+`]);
          return [{ ...entry, ...(pages ? { pages } : {}), id: `${on[i]}_${id}` }];
        }),
      )
      .sort((a, b) => b.at - a.at);
  }

  /** Takes entries out of the log for good, by the ids `list` gave. */
  async function remove(ids: string[]): Promise<void> {
    const byDay = new Map<string, string[]>();
    for (const id of ids) {
      const [, day, field] = LOGGED_ID.exec(id) ?? [];
      // A visit's pages are in a field of their own.
      if (day && field) byDay.set(day, [...(byDay.get(day) ?? []), field, `${field}+`]);
    }
    await Promise.all([...byDay].map(([day, fields]) => storage.hdel(dayKey(day), fields)));
  }

  return { add, visit, looked, list, remove };
}
