'use client';

import { Token, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import type { PeaksReveal } from '../rules';
import { Mountains, Sky } from './scene';
import './peaks.css';

/** Every day as each player left it: the hour they stopped and what was still standing. */
function Days({ rv, players, tv }: { rv: PeaksReveal; players: ScreenPlayer[]; tv?: boolean }) {
  return (
    <ol className={`tpk tpk-reveal${tv ? ' tpk-reveal--tv' : ''}`} aria-label="The days">
      {rv.days.map((day, n) => (
        <li key={n}>
          {rv.days.length > 1 && <h3>Day {n + 1}</h3>}
          <div>
            {players
              .filter((p) => p.id in day)
              .map((p) => {
                const { gone, hour, points } = day[p.id]!;
                return (
                  <figure key={p.id} title={p.name}>
                    <Sky hour={hour} hours={rv.hours} dark={gone !== (1 << 28) - 1}>
                      <Mountains gone={gone} hour={hour} hours={rv.hours} />
                    </Sky>
                    <figcaption>
                      <Token avatar={p.avatar} size={tv ? 36 : 24} />
                      <b>{points}</b>
                    </figcaption>
                  </figure>
                );
              })}
          </div>
        </li>
      ))}
    </ol>
  );
}

export const Reveal: NonNullable<GameUi['Reveal']> = ({ result, players }) => (
  <Days rv={result.reveal as PeaksReveal} players={players} />
);
export const TvReveal: NonNullable<GameUi['TvReveal']> = ({ result, players }) => (
  <Days rv={result.reveal as PeaksReveal} players={players} tv />
);
