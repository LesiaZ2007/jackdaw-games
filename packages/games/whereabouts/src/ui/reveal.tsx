'use client';

import { Token, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import { miText, type WhereaboutsReveal } from '../rules';
import './whereabouts.css';

/** A departures board: every place, where it was, and who came closest. */
function Board({
  rv,
  players,
  tv,
}: {
  rv: WhereaboutsReveal;
  players: ScreenPlayer[];
  tv?: boolean;
}) {
  return (
    <ol className={`wha wha-reveal${tv ? ' wha-reveal--tv' : ''}`} aria-label="The places">
      {rv.answers.map((a) => {
        const best = players
          .filter((p) => a.guesses[p.id])
          .sort((x, y) => a.guesses[x.id]!.km - a.guesses[y.id]!.km)[0];
        return (
          <li key={a.name}>
            <b>{a.name}</b>
            <span>{a.where}</span>
            {best ? (
              <span className="wha-reveal__best" title={best.name}>
                <Token avatar={best.avatar} size={tv ? 40 : 26} />
                {miText(a.guesses[best.id]!.km)}
              </span>
            ) : (
              <span className="wha-reveal__best">No pins</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export const Reveal: NonNullable<GameUi['Reveal']> = ({ result, players }) => (
  <Board rv={result.reveal as WhereaboutsReveal} players={players} />
);
export const TvReveal: NonNullable<GameUi['TvReveal']> = ({ result, players }) => (
  <Board rv={result.reveal as WhereaboutsReveal} players={players} tv />
);
