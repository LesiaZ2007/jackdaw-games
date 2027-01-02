'use client';

import { useState } from 'react';
import type { LoggedEntry } from '@jackdaw/server';
import { Ruled } from '../parts';
import { trail } from './log';
import { dayLabel, placeName, screenName, strangers } from './sums';

/** As many as one form may carry (remove/route.ts). */
const MOST = 500;
const clock = new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit' });

/** Picking visits to take out of the log. People who gave a name or played aren't offered. */
export function Removing({
  entries,
  days,
  now,
  gameName,
  onDone,
}: {
  entries: LoggedEntry[];
  days: number;
  now: number;
  gameName: (id: string) => string;
  onDone: () => void;
}) {
  const visits = strangers(entries).slice(0, MOST);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const all = picked.size === visits.length;
  const toggle = (id: string) => {
    const next = new Set(picked);
    if (!next.delete(id)) next.add(id);
    setPicked(next);
  };
  const byDay = new Map<string, LoggedEntry[]>();
  for (const e of visits) {
    const day = dayLabel(e.at, now);
    byDay.set(day, [...(byDay.get(day) ?? []), e]);
  }
  const many = `${picked.size} ${picked.size === 1 ? 'visit' : 'visits'}`;

  return (
    <form
      method="post"
      action="/track/remove"
      className="track__log track-rm"
      aria-labelledby="remove"
      onSubmit={(e) => {
        if (!window.confirm(`Remove ${many} for good?`)) e.preventDefault();
      }}
    >
      <Ruled>
        <h2 id="remove">Remove visits</h2>
      </Ruled>
      <p className="track__none">
        {visits.length > 0
          ? 'People who gave a name or played a game aren’t listed.'
          : 'Nothing to remove. Everyone here gave a name or played a game.'}
      </p>
      <input type="hidden" name="days" value={days} />
      <div className="track-rm__bar">
        <button type="button" className="jd-plaque jd-plaque--small" onClick={onDone}>
          Cancel
        </button>
        {visits.length > 0 && (
          <>
            <button
              type="button"
              className="jd-plaque jd-plaque--small"
              onClick={() => setPicked(new Set(all ? [] : visits.map((v) => v.id)))}
            >
              {all ? 'Pick none' : 'Pick all'}
            </button>
            <button className="jd-plaque jd-plaque--small" disabled={picked.size === 0}>
              {picked.size === 0 ? 'Remove' : `Remove ${many}`}
            </button>
          </>
        )}
      </div>
      {[...byDay].map(([day, list]) => (
        <section key={day} aria-label={day}>
          <h3 className="jd-label">{day}</h3>
          <ol>
            {list.map((e) => (
              <li key={e.id}>
                <label>
                  <input
                    type="checkbox"
                    name="id"
                    value={e.id}
                    checked={picked.has(e.id)}
                    onChange={() => toggle(e.id)}
                  />
                  <time dateTime={new Date(e.at).toISOString()}>{clock.format(e.at)}</time>
                  <span>
                    <b>{placeName(e.place) ?? 'Somewhere unknown'}</b>
                    <small>
                      {[screenName(e) ?? e.device, e.via, e.pages && trail(e.pages, gameName)]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  </span>
                </label>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </form>
  );
}
