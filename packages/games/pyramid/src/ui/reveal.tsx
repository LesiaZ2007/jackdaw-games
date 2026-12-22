'use client';

import { Token, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import { plural } from '@jackdaw/race';
import type { PyramidReveal } from '../rules';
import { MiniPyramid } from './scene';
import './pyramid.css';

function Boards({ rv, players, tv }: { rv: PyramidReveal; players: ScreenPlayer[]; tv?: boolean }) {
  return (
    <ol className={`pyrmd pyrmd-reveal${tv ? ' pyrmd-reveal--tv' : ''}`} aria-label="The pyramids">
      {rv.boards.map((board, n) => (
        <li key={n}>
          {rv.boards.length > 1 && <h3>Pyramid {n + 1}</h3>}
          <div>
            {players
              .filter((p) => p.id in board)
              .map((p) => {
                const prog = board[p.id]!;
                return (
                  <figure key={p.id} title={p.name}>
                    <div className={`pyrmd-reveal__scene${prog.cleared ? ' is-won' : ''}`}>
                      <MiniPyramid gone={prog.gone} />
                      <span className="pyrmd-reveal__count">
                        {prog.cleared
                          ? `Cleared (pass ${prog.pass})`
                          : `${plural(prog.left, 'card')} left`}
                      </span>
                    </div>
                    <figcaption>
                      <Token avatar={p.avatar} size={tv ? 36 : 24} />
                      <b>{prog.points}</b>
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
  <Boards rv={result.reveal as PyramidReveal} players={players} />
);
export const TvReveal: NonNullable<GameUi['TvReveal']> = ({ result, players }) => (
  <Boards rv={result.reveal as PyramidReveal} players={players} tv />
);
