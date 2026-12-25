import type { TrackEntry, TrackPlace } from '@jackdaw/server';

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
    places: tally(visits.map((e) => placeName(e.place) ?? 'Somewhere unknown')),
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
  const who = e.name ?? 'Someone new';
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
