'use client';

import { Token, useTheme, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import type { StarsReveal } from '../rules';
import { StarBoard } from './star-board';
import { StoneBadge } from './stones';
import './stars.css';

function Summary({ rv, players, tv }: { rv: StarsReveal; players: ScreenPlayer[]; tv?: boolean }) {
  const look = useTheme();
  const byId = new Map(players.map((p) => [p.id, p]));
  const names = Object.fromEntries(players.map((p) => [p.id, p.name]));
  const name = (id: string) => names[id] ?? 'Someone';
  const ordered = [...rv.players].sort((a, b) => {
    const wa = rv.winners.includes(a) ? 1 : 0;
    const wb = rv.winners.includes(b) ? 1 : 0;
    if (wa !== wb) return wb - wa;
    return (rv.inHome[b] ?? 0) - (rv.inHome[a] ?? 0);
  });

  return (
    <div className={`strmq strmq-reveal${tv ? ' is-tv' : ''}`} data-look={look}>
      <div className="strmq-reveal__board">
        <StarBoard
          board={rv.board}
          homePoints={rv.homePoints}
          targetPoints={rv.targetPoints}
          winners={rv.winners}
          players={rv.players}
          names={names}
          mySeat={-1}
          interactive={false}
          selected={null}
          staged={null}
          lastMove={rv.lastMove}
          replay
          label="Final star position"
        />
      </div>

      <div className="strmq-reveal__list">
        <h3 className="strmq-reveal__h">
          {rv.winners.length === 1 ? `${name(rv.winners[0]!)} came home first` : 'Final standings'}
        </h3>
        <ol className="strmq-standings">
          {ordered.map((id) => {
            const seat = rv.players.indexOf(id);
            const home = rv.inHome[id] ?? 0;
            const out = 10 - home;
            const p = byId.get(id);
            return (
              <li key={id} className={rv.winners.includes(id) ? 'is-win' : ''}>
                {p && <Token avatar={p.avatar} size={tv ? 36 : 24} />}
                <div className="strmq-standings__info">
                  <b>{name(id)}</b>
                  <span>
                    {home} of 10 home · {out} still out · best chain {rv.longestHop[id] ?? 0}
                  </span>
                </div>
                <StoneBadge seat={seat} size={tv ? 34 : 24} active={rv.winners.includes(id)} />
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

export const Reveal: NonNullable<GameUi['Reveal']> = ({ result, players }) => (
  <Summary rv={result.reveal as StarsReveal} players={players as ScreenPlayer[]} />
);
export const TvReveal: NonNullable<GameUi['TvReveal']> = ({ result, players }) => (
  <Summary rv={result.reveal as StarsReveal} players={players as ScreenPlayer[]} tv />
);
