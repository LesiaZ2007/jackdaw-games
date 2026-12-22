'use client';

import type { GameUi, ScreenPlayer } from '@jackdaw/ui';
import type { FoursReveal } from '../rules';
import { Mark } from './cabinet';
import './fours.css';

function Answers({ rv, players, tv }: { rv: FoursReveal; players: ScreenPlayer[]; tv?: boolean }) {
  const name = (id: string) => players.find((p) => p.id === id)?.name ?? 'Someone';
  return (
    <div className={`fok fok-answers${tv ? ' fok-answers--tv' : ''}`}>
      {rv.cabinets.map((c, n) => (
        <ol key={n} aria-label={`Cabinet ${n + 1}`}>
          {c.groups.map((g) => (
            <li key={g.kind} className={`fok-k${g.kind}`}>
              <Mark kind={g.kind} />
              <span>
                <b>{g.name}</b>
                <small>{g.words.join(', ')}</small>
                {!tv && g.missed.length > 0 && players.length > 1 && (
                  <em>Missed by {g.missed.map(name).join(', ')}</em>
                )}
              </span>
            </li>
          ))}
        </ol>
      ))}
    </div>
  );
}

export const Reveal: NonNullable<GameUi['Reveal']> = ({ result, players }) => (
  <Answers rv={result.reveal as FoursReveal} players={players} />
);
export const TvReveal: NonNullable<GameUi['TvReveal']> = ({ result, players }) => (
  <Answers rv={result.reveal as FoursReveal} players={players} tv />
);
