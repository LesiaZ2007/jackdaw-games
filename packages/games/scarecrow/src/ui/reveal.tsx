'use client';

import { Token, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import type { ScarecrowReveal } from '../rules';
import { Phrase } from './parts';
import './scarecrow.css';

/** Every phrase on its rules, with how many crows each player drew. */
function Phrases({
  rv,
  players,
  tv,
}: {
  rv: ScarecrowReveal;
  players: ScreenPlayer[];
  tv?: boolean;
}) {
  return (
    <ol className={`scw scw-reveal${tv ? ' scw-reveal--tv' : ''}`} aria-label="The phrases">
      {rv.phrases.map((p) => (
        <li key={p.text}>
          <Phrase words={p.text.split(' ').map((w) => [...w])} label={p.text} />
          {p.setter && (
            <small>From {players.find((x) => x.id === p.setter)?.name ?? 'someone'}</small>
          )}
          <span className="scw-reveal__who">
            {players
              .filter((x) => x.id in p.crows)
              .map((x) => (
                <span key={x.id} title={x.name}>
                  <Token avatar={x.avatar} size={tv ? 40 : 26} />
                  {p.crows[x.id] === null ? 'Lost' : p.crows[x.id]}
                  {p.crows[x.id] !== null && <i className="scw-crow" aria-label="crows" />}
                </span>
              ))}
          </span>
        </li>
      ))}
    </ol>
  );
}

export const Reveal: NonNullable<GameUi['Reveal']> = ({ result, players }) => (
  <Phrases rv={result.reveal as ScarecrowReveal} players={players} />
);
export const TvReveal: NonNullable<GameUi['TvReveal']> = ({ result, players }) => (
  <Phrases rv={result.reveal as ScarecrowReveal} players={players} tv />
);
