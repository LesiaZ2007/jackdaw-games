'use client';

import { Token, useTheme, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import type { SnakesReveal } from '../rules';
import { Board } from './board';
import './snakes.css';

function Summary({ rv, players, tv }: { rv: SnakesReveal; players: ScreenPlayer[]; tv?: boolean }) {
  const look = useTheme();
  const byId = new Map(players.map((p) => [p.id, p]));
  const name = (id: string) => byId.get(id)?.name ?? 'Someone';
  const ordered = [...rv.players].sort(
    (a, b) =>
      (rv.positions[b] ?? 0) - (rv.positions[a] ?? 0) || (rv.rolls[a] ?? 0) - (rv.rolls[b] ?? 0),
  );

  return (
    <div className={`snkpt snkpt-reveal${tv ? ' is-tv' : ''}`} data-look={look}>
      <div className="snkpt-reveal__board">
        <Board
          players={rv.players}
          roster={players}
          positions={rv.positions}
          lastMove={null}
          route={rv.winningRoute}
          label="Winning route"
        />
      </div>
      <div className="snkpt-reveal__list">
        <h3 className="snkpt-reveal__h">
          {rv.winners.length === 1 ? `${name(rv.winners[0]!)}’s route to 100` : 'Final standings'}
        </h3>
        <ol className="snkpt-journeys">
          {ordered.map((id) => {
            const p = byId.get(id);
            const j = rv.lastJourney[id];
            return (
              <li key={id} className={rv.winners.includes(id) ? 'is-win' : ''}>
                {p && <Token avatar={p.avatar} size={tv ? 38 : 26} />}
                <div className="snkpt-journeys__info">
                  <b>{name(id)}</b>
                  <span>
                    {j
                      ? `Last ${j.kind === 'ladder' ? 'rise' : 'fall'}: ${j.label} (${j.from}→${j.to})`
                      : 'No ladders or snakes'}
                  </span>
                </div>
                <strong className="snkpt-journeys__sq">{rv.positions[id] ?? 0}</strong>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

export const Reveal: NonNullable<GameUi['Reveal']> = ({ result, players }) => (
  <Summary rv={result.reveal as SnakesReveal} players={players as ScreenPlayer[]} />
);
export const TvReveal: NonNullable<GameUi['TvReveal']> = ({ result, players }) => (
  <Summary rv={result.reveal as SnakesReveal} players={players as ScreenPlayer[]} tv />
);
