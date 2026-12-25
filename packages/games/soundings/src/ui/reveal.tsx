'use client';

import type { CSSProperties } from 'react';
import { Token, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import type { SoundingsReveal } from '../rules';
import { Chart, Flag, Mine } from './chart';
import { Sea } from './sea';
import './soundings.css';

/** Every board finished: flat water with numbers, mines shown on sand squares. */
function Charts({
  rv,
  players,
  tv,
}: {
  rv: SoundingsReveal;
  players: ScreenPlayer[];
  tv?: boolean;
}) {
  return (
    <ol className={`snd snd-reveal${tv ? ' snd-reveal--tv' : ''}`} aria-label="Finished boards">
      {rv.charts.map(({ chart, hits }, n) => {
        const allClean = Object.values(hits).every((h) => h !== null);
        return (
          <li key={n}>
            <div className="snd-frame">
              <Chart
                cols={chart.cols}
                rows={chart.rows}
                sea={
                  <Sea
                    cols={chart.cols}
                    rows={chart.rows}
                    land={chart.cells.map((c) => c === -1)}
                  />
                }
              >
                <div className="snd-grid">
                  {chart.cells.map((c, i) => (
                    <span
                      key={i}
                      className={`snd-cell${c === -1 ? ' is-land' : ' is-open'}`}
                      style={
                        {
                          gridArea: `${Math.floor(i / chart.cols) + 1} / ${(i % chart.cols) + 1}`,
                        } as CSSProperties
                      }
                    >
                      {c === -1 ? (
                        allClean ? (
                          <Flag />
                        ) : (
                          <Mine />
                        )
                      ) : c ? (
                        <span className={`snd-num is-${c}`}>{c}</span>
                      ) : null}
                    </span>
                  ))}
                </div>
              </Chart>
            </div>
            <span className="snd-reveal__who">
              {players
                .filter((p) => p.id in hits)
                .map((p) => (
                  <span key={p.id} title={p.name}>
                    <Token avatar={p.avatar} size={tv ? 40 : 26} />
                    {hits[p.id] === null
                      ? 'Lost'
                      : hits[p.id] === 0
                        ? 'Clean'
                        : `${hits[p.id]} hit`}
                  </span>
                ))}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export const Reveal: NonNullable<GameUi['Reveal']> = ({ result, players }) => (
  <Charts rv={result.reveal as SoundingsReveal} players={players} />
);
export const TvReveal: NonNullable<GameUi['TvReveal']> = ({ result, players }) => (
  <Charts rv={result.reveal as SoundingsReveal} players={players} tv />
);
