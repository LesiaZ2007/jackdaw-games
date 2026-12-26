'use client';

import { useState } from 'react';
import {
  AddSeat,
  LobbyChatPanel,
  PlayerReaction,
  ReactionBar,
  Token,
  type GameLobbyProps,
  type GameTvLobbyProps,
} from '@jackdaw/ui';
import { LENGTHS, PROMPTS, TIMERS } from '../constants';
import { meta } from '../meta';
import { optionHelp } from './help';
import { Beast, Book, cx, useBookLook, vars } from './scene';
import { CAST } from './words';
import './slapstick.css';

/**
 * Slapstick's own lobby: the book lies open at its title page, and an animal pops up with a sign
 * for everyone who sits down.
 */

const SETTINGS = [
  { key: 'length', label: 'Length', choices: LENGTHS, usual: 'Standard' },
  { key: 'timer', label: 'Clock', choices: TIMERS, usual: 'Relaxed' },
  { key: 'prompts', label: 'Prompts', choices: PROMPTS, usual: 'Mixed' },
] as const;

function Crowd({
  players,
  me,
  hostId,
  isHost,
  reactions,
  onSeat,
  onAddBot,
  open,
}: Pick<GameLobbyProps, 'players' | 'hostId' | 'reactions'> &
  Partial<Pick<GameLobbyProps, 'me' | 'isHost' | 'onSeat' | 'onAddBot'>> & { open: boolean }) {
  const cells = players.length + (open ? 1 : 0);
  return (
    <ol
      className={cx(
        'slp-crowd',
        cells > 6 && 'slp-crowd--many',
        cells > 8 && 'slp-crowd--full',
        cells < 4 && 'slp-crowd--few',
      )}
    >
      {players.map((p, i) => {
        const mine = p.id === me;
        const inside = (
          <>
            <Beast animal={CAST[i % CAST.length]!} toward={i % 2 ? 'left' : 'right'} />
            <span className="slp-guest__sign">
              <Token avatar={p.avatar} away={!p.online} host={p.id === hostId} />
              <b>{p.name}</b>
              <PlayerReaction reactions={reactions} playerId={p.id} name={p.name} size={52} />
            </span>
          </>
        );
        const cls = cx('slp-guest', mine && 'is-me', !p.online && 'is-away');
        return (
          <li key={p.id} style={vars({ '--i': i })}>
            {onSeat && (mine || isHost) ? (
              <button
                type="button"
                className={cls}
                onClick={() => onSeat(p.id)}
                aria-label={
                  mine
                    ? `${p.name} (you): change your name, crest or color`
                    : `${p.name}${p.bot ? ', computer player' : ''}: remove or make host`
                }
              >
                {inside}
              </button>
            ) : (
              <span className={cls}>{inside}</span>
            )}
          </li>
        );
      })}
      {open && (
        <li>
          <span className="slp-guest slp-guest--open">
            {onAddBot && <AddSeat onAdd={onAddBot} />}
            <span className="slp-guest__sign">
              <b>{onAddBot ? 'Add a bot' : 'Room for more'}</b>
            </span>
          </span>
        </li>
      )}
    </ol>
  );
}

export function SlapstickLobby({
  code,
  players,
  me,
  hostId,
  isHost,
  options,
  setOptions,
  blocker,
  start,
  onSeat,
  changeGame,
  reactions,
  react,
  chat,
  onAddBot,
}: GameLobbyProps) {
  const cls = useBookLook('slp-lobby');
  const [busy, setBusy] = useState(false);
  const host = players.find((p) => p.id === hostId);
  const begin = async () => {
    setBusy(true);
    try {
      await start();
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={cls}>
      <section className="slp-title" aria-label="The table">
        <div className="slp-title__sky">
          <h2>Slapstick</h2>
          <p>{meta.tagline}</p>
          <span className="slp-title__code">Lobby {code}</span>
        </div>
        <div className="slp-title__stage">
          <Crowd
            players={players}
            me={me}
            hostId={hostId}
            isHost={isHost}
            reactions={reactions}
            onSeat={onSeat}
            onAddBot={onAddBot}
            open={players.length < meta.maxPlayers}
          />
          {me && <ReactionBar className="slp-react" onReact={react} />}
        </div>
      </section>
      <section className="slp-setup" aria-label="The game">
        {SETTINGS.map(({ key, label, choices, usual }) => {
          const raw = options[key];
          const value = (choices as readonly unknown[]).includes(raw) ? (raw as string) : usual;
          return (
            <div key={key} className="slp-opt">
              <span className="slp-opt__label" id={`slp-opt-${key}`}>
                {label}
              </span>
              <span className="slp-opt__row" role="radiogroup" aria-labelledby={`slp-opt-${key}`}>
                {choices.map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={value === c}
                    disabled={!isHost}
                    onClick={() => setOptions({ ...options, [key]: c })}
                  >
                    {c}
                  </button>
                ))}
              </span>
              <p>{optionHelp[key]?.[value]}</p>
            </div>
          );
        })}
        <div className="slp-go">
          {isHost ? (
            <button
              type="button"
              className="slp-btn slp-btn--go"
              disabled={busy || Boolean(blocker)}
              onClick={begin}
            >
              {busy ? 'Starting…' : 'Start the show'}
            </button>
          ) : (
            <p className="slp-go__wait">
              Waiting for {host?.name ?? 'the host'} to start the show.
            </p>
          )}
          {blocker && (
            <p className="slp-go__wait" role="status">
              {blocker}
            </p>
          )}
          {changeGame && (
            <button type="button" className="slp-go__link" onClick={changeGame}>
              Play a different game
            </button>
          )}
        </div>
      </section>
      <LobbyChatPanel chat={chat} players={players} className="slp-chat" />
    </div>
  );
}

/** The TV's lobby: the same title page filling the screen, with how to join on a card. */
export function SlapstickTvLobby({ players, hostId, reactions, join, status }: GameTvLobbyProps) {
  const cls = useBookLook('slp--stage slp-tvlobby');
  return (
    <div className={cls}>
      <div className="slp-set slp-set--lobby">
        <Book />
        <div className="slp-tvlobby__left">
          <h2>Slapstick</h2>
          <Crowd players={players} hostId={hostId} reactions={reactions} open={false} />
        </div>
        <aside className="slp-tvlobby__card">
          <div>{join}</div>
          <p>{status}</p>
        </aside>
      </div>
    </div>
  );
}
