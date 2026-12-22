'use client';

import { Token, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import type { InklingReveal } from '../rules';
import './inkling.css';

/** The words, printed large, with who found each and how fast. */
function Words({ rv, players, tv }: { rv: InklingReveal; players: ScreenPlayer[]; tv?: boolean }) {
  return (
    <ol className={`ikl ikl-reveal${tv ? ' ikl-reveal--tv' : ''}`} aria-label="The words">
      {rv.words.map((w) => (
        <li key={w.answer}>
          <span className="ikl-reveal__word" aria-label={w.answer}>
            {[...w.answer].map((c, i) => (
              <b key={i}>{c}</b>
            ))}
          </span>
          <span className="ikl-reveal__who">
            {players
              .filter((p) => p.id in w.tries)
              .map((p) => (
                <span
                  key={p.id}
                  title={p.name}
                  className={w.tries[p.id] === null ? 'is-missed' : ''}
                >
                  <Token avatar={p.avatar} size={tv ? 40 : 26} />
                  {w.tries[p.id] ?? '–'}
                </span>
              ))}
          </span>
        </li>
      ))}
    </ol>
  );
}

export const Reveal: NonNullable<GameUi['Reveal']> = ({ result, players }) => (
  <Words rv={result.reveal as InklingReveal} players={players} />
);
export const TvReveal: NonNullable<GameUi['TvReveal']> = ({ result, players }) => (
  <Words rv={result.reveal as InklingReveal} players={players} tv />
);
