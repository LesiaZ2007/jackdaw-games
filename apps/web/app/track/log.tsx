'use client';

import Link from 'next/link';
import { useMemo, useState, useSyncExternalStore } from 'react';
import type { TrackEntry } from '@jackdaw/server';
import { DIRECT, INSTALLED, LOBBY_LINK } from '@jackdaw/server/source';
import { Ruled } from '../parts';
import { ThemeButton } from '../theme-toggle';
import { PlaceMap } from './map';
import { howFar, pageName, placeName, RANGES, rangeStart, sentence, sums } from './sums';

const PAGE = 100;
const TOP = 10;
const never = () => () => {};

const clock = new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit' });
const dayName = new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric' });
const shortDay = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' });

function dayLabel(at: number, now: number): string {
  if (at >= rangeStart(now, 1)) return 'Today';
  if (at >= rangeStart(now, 2)) return 'Yesterday';
  return dayName.format(at);
}

/** The log itself. Times are the reader's own, so it's drawn once the page is in the browser. */
export function TrackLog(props: {
  days: number;
  entries: TrackEntry[];
  games: Record<string, string>;
}) {
  const here = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  return (
    <main className="track papered">
      <header className="track__top">
        <h1 className="jd-display">Visits</h1>
        <div className="track__tools">
          <ThemeButton />
          <form method="post" action="/track/login">
            <button name="leave" value="1" className="jd-plaque jd-plaque--small">
              Sign out
            </button>
          </form>
        </div>
      </header>
      <nav className="track__ranges" aria-label="How far back">
        {RANGES.map((r) => (
          <Link
            key={r.days}
            href={`/track?days=${r.days}`}
            prefetch={false}
            aria-current={r.days === props.days ? 'page' : undefined}
          >
            {r.label}
          </Link>
        ))}
      </nav>
      {here && <Log key={props.days} {...props} />}
    </main>
  );
}

function Log({
  days,
  entries: all,
  games,
}: {
  days: number;
  entries: TrackEntry[];
  games: Record<string, string>;
}) {
  const [now] = useState(() => Date.now());
  const [shown, setShown] = useState(PAGE);
  const { entries, total } = useMemo(() => {
    const entries = all.filter((e) => e.at >= rangeStart(now, days));
    return { entries, total: sums(entries) };
  }, [all, days, now]);
  const gameName = (id: string) => games[id] ?? id;

  if (entries.length === 0)
    return (
      <p className="track__none">
        Nobody yet{days === 1 ? ' today' : ''}. Visits and games show up here as they happen.
      </p>
    );

  const byDay: { day: string; entries: TrackEntry[] }[] = [];
  for (const e of entries.slice(0, shown)) {
    const day = dayLabel(e.at, now);
    const last = byDay.at(-1);
    if (last?.day === day) last.entries.push(e);
    else byDay.push({ day, entries: [e] });
  }

  return (
    <>
      <section className="track__where" aria-labelledby="where">
        <PlaceMap places={total.places} unplaced={total.unplaced} />
        <Count
          id="where"
          title="Where from"
          none="No visits yet."
          rows={total.places.map((p) => ({ key: p.key, name: p.key, side: p.count }))}
        />
      </section>
      <div className="track__sums">
        <Count
          title="How they got here"
          none="No visits yet."
          rows={total.sources.map((s) => ({ key: s.key, name: s.key, side: s.count }))}
        />
        <Count
          title="What they looked at"
          none="No pages yet."
          rows={total.pages.map((p) => ({
            key: p.key,
            name: pageName(p.key, gameName),
            under: usually(p),
            side: p.count,
          }))}
        />
        <Count
          title="Games played"
          none="No games yet."
          rows={total.games.map((g) => ({ key: g.key, name: gameName(g.key), side: g.count }))}
        />
        <Count
          title="People"
          none="No names yet."
          rows={total.people.map((p) => ({
            key: p.name.toLowerCase(),
            name: p.name,
            under: [p.games > 0 && (p.games === 1 ? '1 game' : `${p.games} games`), p.place]
              .filter(Boolean)
              .join(' · '),
            side: p.seen >= rangeStart(now, 1) ? clock.format(p.seen) : shortDay.format(p.seen),
          }))}
        />
      </div>

      <section className="track__log" aria-labelledby="log">
        <Ruled>
          <h2 id="log">Everything</h2>
        </Ruled>
        {byDay.map((d) => (
          <section key={d.day} aria-label={d.day}>
            <h3 className="jd-label">{d.day}</h3>
            <ol>
              {d.entries.map((e, i) => (
                <li key={`${e.at}-${i}`} data-kind={e.kind}>
                  <time dateTime={new Date(e.at).toISOString()}>{clock.format(e.at)}</time>
                  <div>
                    <b>{sentence(e, gameName)}</b>
                    <span>
                      {[
                        e.via && viaWords(e.via),
                        e.code && `Lobby ${e.code}`,
                        placeName(e.place),
                        e.device && e.device[0]!.toUpperCase() + e.device.slice(1),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                    {e.pages && (
                      <p>
                        {e.pages
                          .map((p) => {
                            const far = howFar(p);
                            return `${pageName(p.path, gameName)}${far ? ` (${far})` : ''}`;
                          })
                          .join(' → ')}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        ))}
        {shown < entries.length && (
          <button
            type="button"
            className="jd-plaque jd-plaque--small"
            onClick={() => setShown(shown + PAGE)}
          >
            Show older
          </button>
        )}
      </section>
    </>
  );
}

const usually = (p: Parameters<typeof howFar>[0]) => {
  const far = howFar(p);
  return far ? `Usually ${far}` : undefined;
};

/** A source as part of a visit's line. */
const viaWords = (via: string) =>
  via === DIRECT ? 'Direct' : via === LOBBY_LINK || via === INSTALLED ? via : `From ${via}`;

/** One ruled sheet off the score pad: a name and a number to a line. */
function Count({
  id,
  title,
  none,
  rows,
}: {
  id?: string;
  title: string;
  none: string;
  rows: { key: string; name: string; under?: string; side: string | number }[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <section className="track-pad">
      <h2 id={id}>{title}</h2>
      {rows.length === 0 && <p>{none}</p>}
      <ul>
        {(open ? rows : rows.slice(0, TOP)).map((r) => (
          <li key={r.key}>
            <span>
              {r.name}
              {r.under && <small>{r.under}</small>}
            </span>
            <b>{r.side}</b>
          </li>
        ))}
      </ul>
      {!open && rows.length > TOP && (
        <button type="button" className="jd-link" onClick={() => setOpen(true)}>
          All {rows.length}
        </button>
      )}
    </section>
  );
}
