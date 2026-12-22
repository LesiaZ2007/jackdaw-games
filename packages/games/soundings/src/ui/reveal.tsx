'use client';

import type { CSSProperties } from 'react';
import { Token, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import type { SoundingsReveal } from '../rules';
import { Chart, Mine } from './chart';
import './soundings.css';

/** Every chart filled in: all water, with an island wherever there was a mine. */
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
    <ol className={`snd snd-reveal${tv ? ' snd-reveal--tv' : ''}`} aria-label="The charts">
      {rv.charts.map(({ chart, hits }, n) => (
        <li key={n}>
          <div className="snd-frame">
            <Chart
              cols={chart.cols}
              rows={chart.rows}
              rose={chart.start}
              covered={chart.cells.map((c) => c === -1)}
            >
              <div className="snd-grid">
                {chart.cells.map((c, i) => (
                  <span
                    key={i}
                    className="snd-cell"
                    style={
                      {
                        gridArea: `${Math.floor(i / chart.cols) + 1} / ${(i % chart.cols) + 1}`,
                      } as CSSProperties
                    }
                  >
                    {c === -1 ? (
                      <Mine />
                    ) : c ? (
                      <span className={`snd-num is-${Math.min(c, 4)}`}>{c}</span>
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
                  {hits[p.id] === null ? 'Sunk' : hits[p.id] === 0 ? 'Clean' : `${hits[p.id]} hit`}
                </span>
              ))}
          </span>
        </li>
      ))}
    </ol>
  );
}

export const Reveal: NonNullable<GameUi['Reveal']> = ({ result, players }) => (
  <Charts rv={result.reveal as SoundingsReveal} players={players} />
);
export const TvReveal: NonNullable<GameUi['TvReveal']> = ({ result, players }) => (
  <Charts rv={result.reveal as SoundingsReveal} players={players} tv />
);
