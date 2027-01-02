'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMemo, useState, useSyncExternalStore } from 'react';
import type { LoggedEntry, TrackLook } from '@jackdaw/server';
import { DIRECT, INSTALLED, LOBBY_LINK } from '@jackdaw/server/source';
import { Ruled } from '../parts';
import { ThemeButton } from '../theme-toggle';
import { PlaceMap } from './map';
import { Removing } from './removing';
import {
  dayLabel,
  historyOf,
  howFar,
  howLong,
  pageName,
  placeName,
  RANGES,
  rangeStart,
  screenName,
  sentence,
  sums,
  whoIs,
  type Person,
  type Step,
  type Tally,
} from './sums';

const PAGE = 100;
const TOP = 10;
const never = () => () => {};

const clock = new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit' });
const shortDay = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' });

/** Opens one person's history, or everyone's again. The back button undoes it. */
function show(who: string | null) {
  const url = new URL(location.href);
  if (who) url.searchParams.set('who', who);
  else url.searchParams.delete('who');
  window.history.pushState(null, '', url);
  window.scrollTo(0, 0);
}

/** The log itself. Times are the reader's own, so it's drawn once the page is in the browser. */
export function TrackLog(props: {
  days: number;
  entries: LoggedEntry[];
  games: Record<string, string>;
}) {
  const here = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  const who = useSearchParams().get('who');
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
            href={`/track?days=${r.days}${who ? `&who=${encodeURIComponent(who)}` : ''}`}
            prefetch={false}
            aria-current={r.days === props.days ? 'page' : undefined}
          >
            {r.label}
          </Link>
        ))}
      </nav>
      {here && <Log key={props.days} who={who} {...props} />}
    </main>
  );
}

function Log({
  days,
  entries: all,
  games,
  who,
}: {
  who: string | null;
  days: number;
  entries: LoggedEntry[];
  games: Record<string, string>;
}) {
  const [now] = useState(() => Date.now());
  const [shown, setShown] = useState(PAGE);
  const [removing, setRemoving] = useState(false);
  const { entries, total, about } = useMemo(() => {
    const entries = all.filter((e) => e.at >= rangeStart(now, days));
    return { entries, total: sums(entries), about: whoIs(entries) };
  }, [all, days, now]);
  const gameName = (id: string) => games[id] ?? id;

  if (who)
    return (
      <History
        key={who}
        who={who}
        person={total.people.find((p) => p.key === who)}
        {...{ entries, days, now, gameName }}
      />
    );

  if (entries.length === 0)
    return (
      <p className="track__none">
        Nobody yet{days === 1 ? ' today' : ''}. Visits and games show up here as they happen.
      </p>
    );

  if (removing)
    return <Removing {...{ entries, days, now, gameName }} onDone={() => setRemoving(false)} />;

  const byDay: { day: string; entries: LoggedEntry[] }[] = [];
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
          none="Nobody yet."
          rows={total.people.map((p) => ({
            key: p.key,
            name: p.name,
            open: () => show(p.key),
            under: [
              p.days > 1 && `${p.days} days`,
              p.games > 0 && (p.games === 1 ? '1 game' : `${p.games} games`),
              p.named && p.place,
            ]
              .filter(Boolean)
              .join(' · '),
            side: p.seen >= rangeStart(now, 1) ? clock.format(p.seen) : shortDay.format(p.seen),
          }))}
        />
        <Count title="Days people came" none="Nobody yet." rows={plain(total.returning)} />
        <Count title="Systems" none="None noted yet." rows={plain(total.systems)} />
        <Count
          title="Models"
          none="None noted yet. iPhones and computers don’t say."
          rows={plain(total.models)}
        />
        <Count title="Screen sizes" none="None noted yet." rows={plain(total.sizes)} />
        <Count title="Screen shapes" none="None noted yet." rows={plain(total.shapes)} />
        <Count title="Window widths" none="None noted yet." rows={plain(total.widths)} />
      </div>

      <section className="track__log" aria-labelledby="log">
        <Ruled>
          <h2 id="log">Everything</h2>
        </Ruled>
        <button
          type="button"
          className="jd-plaque jd-plaque--small"
          onClick={() => {
            setRemoving(true);
            window.scrollTo(0, 0);
          }}
        >
          Remove visits
        </button>
        {byDay.map((d) => (
          <section key={d.day} aria-label={d.day}>
            <h3 className="jd-label">{d.day}</h3>
            <ol>
              {d.entries.map((e, i) => (
                <li key={`${e.at}-${i}`} data-kind={e.kind}>
                  <time dateTime={new Date(e.at).toISOString()}>{clock.format(e.at)}</time>
                  <div>
                    {e.players ? (
                      <b>{sentence(e, gameName)}</b>
                    ) : (
                      <button type="button" onClick={() => show(about(e)[0]!.key)}>
                        {sentence({ ...e, name: about(e)[0]!.name }, gameName)}
                      </button>
                    )}
                    <span>
                      {[
                        e.via && viaWords(e.via),
                        e.code && `Lobby ${e.code}`,
                        placeName(e.place),
                        screenName(e) ?? (e.device && capital(e.device)),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                    {e.pages && <p>{trail(e.pages, gameName)}</p>}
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

const plain = (rows: Tally[]) => rows.map((r) => ({ key: r.key, name: r.key, side: r.count }));

const capital = (word: string) => word[0]!.toUpperCase() + word.slice(1);

/** A visit's pages on one line. */
export const trail = (pages: TrackLook[], gameName: (id: string) => string) =>
  pages
    .map((p) => {
      const far = howFar(p);
      return `${pageName(p.path, gameName)}${far ? ` (${far})` : ''}`;
    })
    .join(' → ');

/** Everything one person did: each day from its start, the latest day first. */
function History({
  who,
  person,
  entries,
  days,
  now,
  gameName,
}: {
  who: string;
  person: Person | undefined;
  entries: LoggedEntry[];
  days: number;
  now: number;
  gameName: (id: string) => string;
}) {
  const [shown, setShown] = useState(PAGE);
  const past = useMemo(() => historyOf(entries, who), [entries, who]);
  const back = (
    <button type="button" className="jd-link track-one__back" onClick={() => show(null)}>
      Everyone
    </button>
  );
  if (!person)
    return (
      <section className="track-one">
        {back}
        <p className="track__none">
          Nothing from them {days === 1 ? 'today' : `in these ${days} days`}.
        </p>
      </section>
    );

  const byDay: { day: string; steps: Step[] }[] = [];
  for (const s of past.steps.slice(0, shown)) {
    const day = dayLabel(s.at, now);
    const last = byDay.at(-1);
    if (last?.day === day) last.steps.unshift(s);
    else byDay.push({ day, steps: [s] });
  }
  const facts = [
    ['Days here', String(person.days)],
    ['Games', person.games > 0 ? `${person.games}, won ${past.won}` : 'None'],
    ['Found it', past.via && viaWords(past.via)],
    ['Where', past.places.join(' · ')],
    ['On', (past.screens.length > 0 ? past.screens : past.devices).join('; ')],
  ].filter((f): f is [string, string] => !!f[1]);

  return (
    <section className="track-one" aria-labelledby="who">
      {back}
      <h2 id="who">{person.name}</h2>
      <dl>
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt className="jd-label">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <div className="track__log">
        {byDay.map((d) => (
          <section key={d.day} aria-label={d.day}>
            <h3 className="jd-label">{d.day}</h3>
            <ol>
              {d.steps.map((s, i) => (
                <StepRow key={`${s.at}-${i}`} step={s} gameName={gameName} />
              ))}
            </ol>
          </section>
        ))}
        {shown < past.steps.length && (
          <button
            type="button"
            className="jd-plaque jd-plaque--small"
            onClick={() => setShown(shown + PAGE)}
          >
            Show older
          </button>
        )}
      </div>
    </section>
  );
}

function StepRow({ step: s, gameName }: { step: Step; gameName: (id: string) => string }) {
  const [kind, words, side] =
    s.kind === 'page'
      ? [
          'page',
          pageName(s.look.path, gameName),
          [s.look.secs && howLong(s.look.secs), howFar(s.look)],
        ]
      : [
          s.entry.kind,
          s.entry.kind === 'visit' ? 'Came to the site' : sentence(s.entry, gameName),
          [
            s.won === undefined ? null : s.won ? 'Won' : 'Didn’t win',
            s.entry.via && viaWords(s.entry.via),
            s.entry.code && `Lobby ${s.entry.code}`,
            placeName(s.entry.place),
            screenName(s.entry) ?? (s.entry.device && capital(s.entry.device)),
          ],
        ];
  return (
    <li data-kind={kind}>
      <time dateTime={new Date(s.at).toISOString()}>{clock.format(s.at)}</time>
      <div>
        <b>{words}</b>
        <span>{side.filter(Boolean).join(' · ')}</span>
        {s.kind === 'entry' && s.entry.pages && <p>{trail(s.entry.pages, gameName)}</p>}
      </div>
    </li>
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
  rows: {
    key: string;
    name: string;
    under?: string;
    side: string | number;
    open?: () => void;
  }[];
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
              {r.open ? (
                <button type="button" onClick={r.open}>
                  {r.name}
                </button>
              ) : (
                r.name
              )}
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
