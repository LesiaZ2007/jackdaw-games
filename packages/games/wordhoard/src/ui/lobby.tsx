'use client';

import { AddSeat, PlayerReaction, seatTransition, Token, type GameUi } from '@jackdaw/ui';
import { BonusMark, Tile } from './pieces';
import './wordhoard.css';

/** Three rows of nine squares, with a word already down across the middle. */
const WORD = 'JACKDAW';
const MARKS: Record<string, 'tw' | 'dw' | 'tl' | 'dl'> = {
  '0,0': 'tw',
  '0,4': 'dl',
  '0,8': 'tw',
  '1,0': 'dw',
  '1,8': 'dw',
  '2,2': 'tl',
  '2,6': 'tl',
};

/** The lobby: a strip of the board, and a wooden rack for every seat, yours in green. */
export const LobbySeats: NonNullable<GameUi['LobbySeats']> = ({
  seats,
  max,
  onSeat,
  reactions,
  onAddBot,
}) => (
  <div className="wh wh-lobby" aria-label={`${seats.length} of ${max} seats taken`}>
    <div className="wh-lobby__strip" aria-hidden="true">
      <div className="wh-lobby__cells">
        {Array.from({ length: 27 }, (_, i) => {
          const row = Math.floor(i / 9);
          const col = i % 9;
          const letter = row === 1 ? WORD[col - 1] : undefined;
          const mark = MARKS[`${row},${col}`];
          return (
            <span key={i} className={mark ? `wh-sq wh-sq--${mark}` : 'wh-sq'}>
              {letter ? <Tile letter={letter} /> : mark ? <BonusMark kind={mark} /> : null}
            </span>
          );
        })}
      </div>
    </div>
    <ul className="wh-lobby__seats">
      {seats.map((seat) => (
        <li
          key={seat.id}
          className={[
            'wh-lobby__seat',
            seat.me && 'wh-lobby__seat--me',
            seat.landing && 'wh-lobby__seat--landing',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          <span className="wh-lobby__tok">
            <Token
              avatar={seat.avatar}
              host={seat.host}
              away={seat.away}
              transitionName={seatTransition(seat.id).token}
            />
            <PlayerReaction reactions={reactions} playerId={seat.id} name={seat.name} />
          </span>
          <span
            className="wh-lobby__name"
            title={seat.name}
            style={{ viewTransitionName: seatTransition(seat.id).name }}
          >
            {seat.me ? 'You' : seat.name}
          </span>
          {onSeat && seat.action && (
            <button
              type="button"
              className="wh-lobby__tap"
              aria-label={seat.action}
              onClick={() => onSeat(seat.id)}
            />
          )}
        </li>
      ))}
      {onAddBot && seats.length < max && (
        <li className="wh-lobby__seat">
          <AddSeat onAdd={onAddBot} />
          <span className="wh-lobby__open">Add a bot</span>
        </li>
      )}
    </ul>
  </div>
);
