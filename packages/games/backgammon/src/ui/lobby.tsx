'use client';

import { AddSeat, PlayerReaction, seatTransition, Token, useTheme, type GameUi } from '@jackdaw/ui';
import { startPosition } from '../board';
import { CheckerIcon, Tables } from './table';
import './backgammon.css';

const START = startPosition();

/** The case laid open for the first roll, with one seat on each side of it. */
export const LobbySeats: NonNullable<GameUi['LobbySeats']> = ({
  seats,
  max,
  onSeat,
  reactions,
  onAddBot,
}) => {
  const look = useTheme();
  // You sit at the near side, as in the game.
  const near = Math.max(
    0,
    seats.findIndex((s) => s.me),
  );
  const row = (at: number) => {
    const seat = seats[at];
    if (!seat) {
      return (
        <div className="bgm-lobby__seat bgm-lobby__seat--open">
          {onAddBot && <AddSeat onAdd={onAddBot} />}
          <span className="bgm-lobby__name">An empty chair</span>
        </div>
      );
    }
    return (
      <div className={`bgm-lobby__seat${seat.landing ? ' bgm-lobby__seat--landing' : ''}`}>
        <span className="bgm-lobby__tok">
          <Token
            avatar={seat.avatar}
            host={seat.host}
            away={seat.away}
            transitionName={seatTransition(seat.id).token}
          />
          <PlayerReaction reactions={reactions} playerId={seat.id} name={seat.name} />
        </span>
        <span
          className="bgm-lobby__name"
          style={{ viewTransitionName: seatTransition(seat.id).name }}
        >
          {seat.me ? 'You' : seat.name}
          <small>
            {seat.bot ? 'Computer player' : seat.host ? 'Host' : seat.away ? 'Away' : 'Ready'}
          </small>
        </span>
        <CheckerIcon side={at === 0 ? 0 : 1} size={34} />
        {onSeat && seat.action && (
          <button
            type="button"
            className="bgm-lobby__tap"
            aria-label={seat.action}
            onClick={() => onSeat(seat.id)}
          />
        )}
      </div>
    );
  };
  return (
    <div
      className="bgm bgm-lobby"
      data-look={look}
      aria-label={`${seats.length} of ${max} seats taken`}
    >
      {row(near === 0 ? 1 : 0)}
      <div className="bgm-lobby__case">
        <Tables
          pos={START}
          viewer={near === 0 ? 0 : 1}
          dice={null}
          diceSide={null}
          cube={1}
          cubeOwner={null}
          showCube={false}
          label="The board, set up for the first roll"
        />
      </div>
      {row(near)}
    </div>
  );
};
