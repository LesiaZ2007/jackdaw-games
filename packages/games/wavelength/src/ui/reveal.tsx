'use client';

import { useState } from 'react';
import type { GameUi } from '@jackdaw/ui';
import { TEAM_NAME, other, rating, type WavelengthReveal } from '../rules';
import { pointsLine } from './words';
import { Lettering, Dial } from './dial';

/** Under the verdict: every round, its card, clue and psychic, and where the dial landed. */
export const Reveal: NonNullable<GameUi['Reveal']> = ({ result, players }) => {
  const rv = result.reveal as WavelengthReveal;
  const [index, setIndex] = useState(Math.max(0, rv.history.length - 1));
  const name = (id: string) => players.find((p) => p.id === id)?.name ?? 'Someone';
  return (
    <section className="wl wl-reveal" aria-label="Every round">
      <p className="wl-reveal__total">
        {rv.mode === 'teams' && rv.winner && (
          <strong>
            {TEAM_NAME[rv.winner]} wins by {Math.abs(rv.scores.sun - rv.scores.moon)} ·{' '}
          </strong>
        )}
        {rv.mode === 'teams'
          ? `Sun ${rv.scores.sun}, Moon ${rv.scores.moon}`
          : `${rv.scores.sun} points: ${rating(rv.scores.sun, rv.history.length)}`}
      </p>
      {rv.history.length > 1 && (
        <nav className="wl-rounds" aria-label="Round history">
          <button type="button" disabled={index === 0} onClick={() => setIndex(index - 1)}>
            Earlier
          </button>
          <span role="status">
            Round {index + 1} of {rv.history.length}
          </span>
          <button
            type="button"
            disabled={index === rv.history.length - 1}
            onClick={() => setIndex(index + 1)}
          >
            Later
          </button>
        </nav>
      )}
      <ol className="wl-reveal__list" start={index + 1}>
        {rv.history.slice(index, index + 1).map((h) => (
          <li key={h.n} className={`wl-reveal__round wl-reveal__round--${h.team}`}>
            <div className="wl-reveal__dial">
              <Dial spectrum={h.spectrum} value={h.guess} target={h.target} team={h.team} open />
            </div>
            <div className="wl-reveal__text">
              <p className="wl-reveal__clue">
                “<Lettering text={h.clue} />”
              </p>
              <p>
                {name(h.psychic)}
                {rv.mode === 'teams' && ` for ${TEAM_NAME[h.team]}`}:{' '}
                <Lettering text={pointsLine(h)} />
                {h.call &&
                  `. ${TEAM_NAME[other(h.team)]} called ${h.call}${h.callPoint ? ', +1' : ''}`}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
};

export const TvReveal: NonNullable<GameUi['TvReveal']> = ({ result }) => {
  const rv = result.reveal as WavelengthReveal;
  const last = rv.history.at(-1);
  if (!last) return null;
  return (
    <section className="wl wl-last">
      <h2>
        “<Lettering text={last.clue} />”
      </h2>
      <div className="wl-stage">
        <Dial
          size="tv"
          spectrum={last.spectrum}
          value={last.guess}
          target={last.target}
          team={last.team}
          open
        />
      </div>
      <p className="wl-stamp">
        Round <span className="wl-number">{last.n}</span> · <Lettering text={pointsLine(last)} />
      </p>
    </section>
  );
};
