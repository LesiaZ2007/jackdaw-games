'use client';

import { Token, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import { plural } from '@jackdaw/race';
import { left, type PeaksReveal } from '../rules';
import { Mountains, Sky, SummitSeals } from './scene';
import './peaks.css';

/** Every day as each player left it: summit seals on a clear, remaining cards on nightfall. */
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
                const clearedAll = gone === (1 << 28) - 1;
                const spare = rv.hours - 1 - hour;
                return (
                  <figure key={p.id} title={p.name}>
                    <Sky hour={hour} hours={rv.hours} dark={!clearedAll}>
                      <Mountains gone={gone} />
                      {clearedAll ? (
                        <SummitSeals small />
                      ) : (
                        <span className="tpk-reveal-count">
                          {plural(left({ gone }), 'card')} left
                        </span>
                      )}
                      {clearedAll && spare > 0 && (
                        <span className="tpk-reveal-count">{plural(spare, 'hour')} spare</span>
                      )}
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
