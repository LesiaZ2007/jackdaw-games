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

const dayName = new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric' });

export function dayLabel(at: number, now: number): string {
  if (at >= rangeStart(now, 1)) return 'Today';
  if (at >= rangeStart(now, 2)) return 'Yesterday';
  return dayName.format(at);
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

/** Long side over short side, and the names screens go by. */
const RATIOS: [string, number][] = [
  ['23:16', 23 / 16],
  ['4:3', 4 / 3],
  ['3:2', 3 / 2],
  ['16:10', 16 / 10],
  ['16:9', 16 / 9],
  ['2:1', 2],
  ['19.5:9', 19.5 / 9],
  ['20:9', 20 / 9],
  ['21:9', 21 / 9],
  ['32:9', 32 / 9],
];

/** "16:9", or "16:9, upright" when it's taller than wide. */
export function shapeOf([w, h]: [number, number]): string {
  const ratio = Math.max(w, h) / Math.min(w, h);
  const off = ([, r]: [string, number]) => Math.abs(r - ratio);
  const [near] = RATIOS.reduce((a, b) => (off(b) < off(a) ? b : a));
  return h > w ? `${near}, upright` : near;
}

/** The widths the page is read at, in steps of 200. */
function widthOf([w]: [number, number]): string {
  if (w >= 2000) return '2000 or more';
  const from = Math.floor(w / 200) * 200;
  return `${from} to ${from + 199}`;
}

const sizeName = ([w, h]: [number, number]) => `${w} × ${h}`;

/** "Android, Pixel 10 · 412 × 915", or null for a visit from before screens were kept. */
export function screenName({ screen: s }: TrackEntry): string | null {
  if (!s) return null;
  return `${s.system}${s.model ? `, ${s.model}` : ''} · ${sizeName(s.size)}`;
}

/** How many people came on one day of the range, on two, and so on. */
function returning(all: Person[]): Tally[] {
  const groups: [string, (days: number) => boolean][] = [
    ['One day', (d) => d === 1],
    ['2 or 3 days', (d) => d === 2 || d === 3],
    ['4 to 6 days', (d) => d >= 4 && d <= 6],
    ['7 days or more', (d) => d >= 7],
  ];
  return groups
    .map(([key, fits]) => ({ key, count: all.filter((p) => fits(p.days)).length }))
    .filter((t) => t.count > 0);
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

/** A visit's stops with each page once, at the furthest they got, so a count is of visitors. */
function onePerPage(stops: TrackLook[]): TrackLook[] {
  const by = new Map<string, TrackLook>();
  for (const s of stops) {
    const was = by.get(s.path);
    if (!was || (s.depth ?? -1) > (was.depth ?? -1)) by.set(s.path, s);
  }
  return [...by.values()];
}

function pages(visits: TrackEntry[]): PageTally[] {
  const looks = visits.flatMap((e) => onePerPage(e.pages ?? []));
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

/** Someone who came: everyone with one name, or one device that never gave a name. */
export interface Person {
  key: string;
  name: string;
  /** False when `name` only says where they were. */
  named: boolean;
  seen: number;
  /** Days they came by, on their own or to a lobby. */
  days: number;
  games: number;
  place: string | null;
}

/**
 * Who each entry is about. A device goes by the last name it gave, so what it did before giving
 * one counts too, and one name on a phone and a laptop is one person. A visit from before devices
 * had marks, with no name, stands alone.
 */
export function whoIs(entries: TrackEntry[]) {
  const names = new Map<string, string>();
  const learn = (who: string | null | undefined, name: string | undefined) => {
    if (who && name && !names.has(who)) names.set(who, name);
  };
  // Newest first, so the first name found is the latest.
  for (const e of entries) {
    learn(e.who, e.name);
    e.players?.forEach((name, i) => learn(e.whos?.[i], name));
  }
  const one = (who: string | null | undefined, name: string | undefined, e: TrackEntry) => {
    const known = (who && names.get(who)) || name;
    return known
      ? { key: known.toLowerCase(), name: known }
      : { key: who ? `device ${who}` : `visit ${e.at}`, name: undefined };
  };
  return (e: TrackEntry): { key: string; name?: string }[] =>
    e.players
      ? e.players.map((name, i) => one(e.whos?.[i], name, e))
      : e.who || e.name || e.kind === 'visit'
        ? [one(e.who, e.name, e)]
        : [];
}

/** Visits by someone who gave no name and played nothing: the only ones the page offers to remove. */
export function strangers<T extends TrackEntry>(entries: T[]): T[] {
  const who = whoIs(entries);
  const known = new Set(
    entries.filter((e) => e.kind !== 'visit').flatMap((e) => who(e).map((p) => p.key)),
  );
  return entries.filter((e) => {
    const [p] = who(e);
    return e.kind === 'visit' && !!p && p.name === undefined && !known.has(p.key);
  });
}

const dayOf = (at: number) => new Date(at).toDateString();

/** Everyone who came, most recently seen first. */
function people(entries: TrackEntry[]): Person[] {
  const by = new Map<string, Person & { on: Set<string> }>();
  const who = whoIs(entries);
  // Newest first, so the first sighting is the last time seen.
  for (const e of entries)
    for (const { key, name } of who(e)) {
      const p = by.get(key) ?? {
        ...{ key, name: name ?? 'Someone', named: name !== undefined },
        ...{ seen: e.at, days: 0, games: 0, place: null, on: new Set<string>() },
      };
      p.place ??= placeName(e.place);
      if (e.kind === 'started') p.games++;
      p.on.add(dayOf(e.at));
      by.set(key, p);
    }
  return [...by.values()]
    .map(({ on, ...p }) => ({
      ...p,
      days: on.size,
      name: p.named || !p.place ? p.name : `Someone in ${p.place.split(',')[0]}`,
    }))
    .sort((a, b) => b.seen - a.seen);
}

/** One thing a visitor did, for their history. */
export type Step =
  | { at: number; kind: 'page'; look: TrackLook }
  | { at: number; kind: 'entry'; entry: TrackEntry; won?: boolean };

/** Everything one person did, newest first, and what it adds up to. */
export function historyOf(entries: TrackEntry[], key: string) {
  const who = whoIs(entries);
  const steps: Step[] = [];
  const mine: TrackEntry[] = [];
  let won = 0;
  for (const e of entries) {
    const seat = who(e).findIndex((p) => p.key === key);
    if (seat < 0) continue;
    mine.push(e);
    const name = e.players?.[seat];
    const win = e.winners && name !== undefined ? e.winners.includes(name) : undefined;
    if (win) won++;
    // Pages with a time of their own are stops in the history; older visits keep theirs inside.
    const timed = (e.pages ?? []).filter((p) => p.at !== undefined);
    for (const look of timed) steps.push({ at: Math.max(look.at!, e.at), kind: 'page', look });
    steps.push({
      at: e.at,
      kind: 'entry',
      entry: timed.length > 0 ? { ...e, pages: undefined } : e,
      ...(win === undefined ? {} : { won: win }),
    });
  }
  // Sorting keeps ties as they are, and a page seen as the visit began came after it.
  const order = (s: Step) => (s.kind === 'page' ? 1 : 0);
  steps.sort((a, b) => b.at - a.at || order(b) - order(a));
  const some = (list: (string | null | undefined)[]) => [...new Set(list.filter((x) => !!x))];
  return {
    steps,
    won,
    places: some(mine.map((e) => placeName(e.place))) as string[],
    devices: some(mine.map((e) => e.device)) as string[],
    screens: some(mine.map(screenName)) as string[],
    /** How they came the first time in the range. */
    via: mine.filter((e) => e.kind === 'visit').at(-1)?.via,
    first: mine.at(-1)?.at,
  };
}

/** "45 s", "12 min", "1 h 5 min". */
export function howLong(secs: number): string {
  if (secs < 60) return `${secs} s`;
  const min = Math.round(secs / 60);
  if (min < 60) return `${min} min`;
  return min % 60 === 0 ? `${min / 60} h` : `${Math.floor(min / 60)} h ${min % 60} min`;
}

/** Everything the page counts, from a range's entries, newest first. */
export function sums(entries: TrackEntry[]) {
  const visits = entries.filter((e) => e.kind === 'visit');
  const everyone = people(entries);
  const screens = visits.flatMap((e) => e.screen ?? []);
  return {
    visits: visits.length,
    lobbies: entries.filter((e) => e.kind === 'created').length,
    games: tally(entries.filter((e) => e.kind === 'started').map((e) => e.gameId)),
    places: places(visits),
    /** Visits whose place has no spot on the map. */
    unplaced: visits.filter((e) => e.place?.lat === undefined).length,
    sources: tally(visits.map((e) => e.via ?? 'Not noted')),
    pages: pages(visits),
    people: everyone,
    returning: returning(everyone),
    systems: tally(screens.map((s) => s.system)),
    models: tally(screens.map((s) => s.model)),
    sizes: tally(screens.map((s) => sizeName(s.size))),
    shapes: tally(screens.map((s) => shapeOf(s.size))),
    widths: tally(screens.map((s) => widthOf(s.window))),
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
