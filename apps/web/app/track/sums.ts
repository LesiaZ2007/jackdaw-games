import { HEIGHT, WIDTH } from '@jackdaw/game-whereabouts/geo';
import type { TrackEntry, TrackLook, TrackPlace } from '@jackdaw/server';

/** The ranges /track offers. */
export const RANGES = [
  { days: 1, label: 'Today' },
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
] as const;

/** Midnight, here, at the start of the range: today and the days before it. */
export function rangeStart(now: number, days: number): number {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - (days - 1)).getTime();
}

/** "Chicago, IL, United States", or null when the host didn't say. */
export function placeName(place: TrackPlace | undefined): string | null {
  if (!place) return null;
  let country = place.country;
  try {
    if (country) country = new Intl.DisplayNames(['en'], { type: 'region' }).of(country) ?? country;
  } catch {
    // Not a country code (Cloudflare's T1 is Tor): show it as it came.
  }
  // Region codes are only familiar as letters; many countries number theirs.
  const region = place.region && /^[A-Z]{2,3}$/.test(place.region) ? place.region : undefined;
  return [place.city, region, country].filter(Boolean).join(', ') || null;
}

export interface Tally {
  key: string;
  count: number;
}

function tally(keys: (string | null | undefined)[]): Tally[] {
  const counts = new Map<string, number>();
  for (const key of keys) if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  return [...counts]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

/** A place people visited from, and where it goes on the map when the host said. */
export interface PlaceTally extends Tally {
  lat?: number;
  lon?: number;
}

function places(visits: TrackEntry[]): PlaceTally[] {
  const spots = new Map<string, { lat: number; lon: number }>();
  const name = (e: TrackEntry) => placeName(e.place) ?? 'Somewhere unknown';
  for (const e of visits) {
    const { lat, lon } = e.place ?? {};
    if (lat !== undefined && lon !== undefined && !spots.has(name(e)))
      spots.set(name(e), { lat, lon });
  }
  return tally(visits.map(name)).map((t) => ({ ...t, ...spots.get(t.key) }));
}

const SHAPE = 8 / 5;
/** The closest the map goes: about 50 degrees across, enough coast to know where you're looking. */
const CLOSEST = 1000;

/** The part of the map that holds every dot, with room around them. */
export function frame(dots: { x: number; y: number }[]) {
  const xs = dots.map((d) => d.x);
  const ys = dots.map((d) => d.y);
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  const w = Math.min(
    WIDTH,
    Math.max(CLOSEST, (right - left) * 1.25, (bottom - top) * 1.25 * SHAPE),
  );
  const h = w / SHAPE;
  const y =
    h > HEIGHT ? (HEIGHT - h) / 2 : Math.min(HEIGHT - h, Math.max(0, (top + bottom) / 2 - h / 2));
  return { x: (left + right) / 2 - w / 2, y, w, h };
}

export interface PageTally extends Tally {
  /** How far down half of the visitors got, of those whose screen didn't fit it all. */
  depth?: number;
  /** The heading most of them stopped at. */
  reached?: string;
}

function pages(visits: TrackEntry[]): PageTally[] {
  const looks = visits.flatMap((e) => e.pages ?? []);
  return tally(looks.map((l) => l.path)).map((t) => {
    const here = looks.filter((l) => l.path === t.key);
    const depths = here.flatMap((l) => l.depth ?? []).sort((a, b) => a - b);
    const depth = depths[Math.floor((depths.length - 1) / 2)];
    const reached = tally(here.map((l) => l.reached))[0]?.key;
    return {
      ...t,
      ...(depth === undefined ? {} : { depth }),
      ...(reached ? { reached } : {}),
    };
  });
}

/** What the log calls one of the site's pages. */
export function pageName(path: string, gameName: (id: string) => string): string {
  if (path === '/') return 'Front page';
  if (path === '/games') return 'All the games';
  if (path === '/about') return 'About';
  return gameName(path.replace('/games/', ''));
}

/** "60% down, to Card games". */
export function howFar({ depth, reached }: Pick<TrackLook, 'depth' | 'reached'>): string | null {
  if (depth === undefined) return null;
  if (depth === 0) return 'didn’t scroll';
  return `${depth === 100 ? 'to the end' : `${depth}% down`}${reached && depth < 100 ? `, to ${reached}` : ''}`;
}

export interface Person {
  name: string;
  seen: number;
  games: number;
  place: string | null;
}

/** Everyone who gave a name, most recently seen first. The same name counts as one person. */
function people(entries: TrackEntry[]): Person[] {
  const by = new Map<string, Person>();
  const see = (name: string, e: TrackEntry) => {
    const id = name.toLowerCase();
    const p = by.get(id) ?? { name, seen: e.at, games: 0, place: null };
    p.place ??= placeName(e.place);
    if (e.kind === 'started') p.games++;
    by.set(id, p);
  };
  // Newest first, so the first sighting is the last time seen.
  for (const e of entries) {
    if (e.name) see(e.name, e);
    for (const name of e.players ?? []) see(name, e);
  }
  return [...by.values()].sort((a, b) => b.seen - a.seen);
}

/** Everything the page counts, from a range's entries, newest first. */
export function sums(entries: TrackEntry[]) {
  const visits = entries.filter((e) => e.kind === 'visit');
  return {
    visits: visits.length,
    lobbies: entries.filter((e) => e.kind === 'created').length,
    games: tally(entries.filter((e) => e.kind === 'started').map((e) => e.gameId)),
    places: places(visits),
    /** Visits whose place has no spot on the map. */
    unplaced: visits.filter((e) => e.place?.lat === undefined).length,
    sources: tally(visits.map((e) => e.via ?? 'Not noted')),
    pages: pages(visits),
    people: people(entries),
  };
}

const list = (names: string[]) =>
  names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

/** Who sat down to a game: "Wren, Rook and 2 bots". */
function table(e: TrackEntry): string {
  const bots = e.bots ? [e.bots === 1 ? '1 bot' : `${e.bots} bots`] : [];
  return list([...(e.players ?? []), ...bots]) || 'Nobody';
}

/** One entry as a sentence, without its time or place. */
export function sentence(e: TrackEntry, gameName: (id: string) => string): string {
  const who = e.name ?? 'Someone';
  const game = e.gameId ? gameName(e.gameId) : 'a game';
  switch (e.kind) {
    case 'visit':
      return `${who} visited`;
    case 'created':
      return `${who} opened a lobby${e.gameId ? ` for ${game}` : ''}`;
    case 'joined':
      return `${who} joined`;
    case 'started':
      return `${table(e)} started ${game}`;
    case 'finished': {
      if (!e.winners) return `${game} stopped early`;
      const after =
        e.ms === undefined ? '' : ` after ${Math.max(1, Math.round(e.ms / 60_000))} min`;
      return e.winners.length > 0
        ? `${list(e.winners)} won ${game}${after}`
        : `${game} ended with no winner${after}`;
    }
  }
}
