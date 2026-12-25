'use client';

import type { Reaction } from '@jackdaw/engine';
import { PlayerReaction, Token, useCountdown, type ScreenPlayer } from '@jackdaw/ui';
import { SHIPS, shipOf, type ShipId } from '../fleet';
import type { BoardView, LaidShip } from '../rules';
import { OUTLINE } from './plans';

/** The ship from above, to scale with the others in a row of boxes `room` squares wide. */
export function ShipArt({ id, room = 5 }: { id: ShipId; room?: number }) {
  return (
    <svg className="bs-shipart" viewBox={`0 -.5 ${room} 1`} aria-hidden="true">
      <path transform={`translate(${(room - shipOf(id).len) / 2} 0)`} d={OUTLINE[id]} />
    </svg>
  );
}

interface ListedShip {
  id: ShipId;
  hits: number;
  sunk: boolean;
}

/**
 * A fleet's five ships and the hits on each. Only the owner's screen passes `ships`: everyone
 * else learns which ship was hit when it goes down.
 */
function listed(board: BoardView | undefined, ships?: readonly LaidShip[]): ListedShip[] {
  const sunk = new Set(board?.wrecks.map((w) => w.id));
  return SHIPS.map(({ id, len }) => {
    const cells = ships?.find((s) => s.id === id)?.cells ?? [];
    const hits = cells.filter((c) => board?.cells[c] === 'hit').length;
    return { id, hits: sunk.has(id) ? len : hits, sunk: sunk.has(id) };
  });
}

/** One player: who they are, whether it's their turn, and what's left of their fleet. */
export function FleetPanel({
  id,
  player,
  title,
  board,
  ships,
  reactions,
  active,
  current,
  onSelect,
  size = 36,
}: {
  id: string;
  player: ScreenPlayer | undefined;
  title: string;
  board: BoardView | undefined;
  ships?: readonly LaidShip[];
  reactions: Reaction[];
  active: boolean;
  /** Set where the panel turns the view to its sea. */
  current?: boolean;
  onSelect?: () => void;
  size?: number;
}) {
  const body = (
    <>
      <span className="bs-fleet__who">
        <span className="bs-fleet__tok" style={{ width: size, height: size }}>
          {player && <Token avatar={player.avatar} size={size} />}
          <PlayerReaction reactions={reactions} playerId={id} />
        </span>
        <b className="bs-fleet__name">{title}</b>
      </span>
      <span className="bs-fleet__ships">
        {listed(board, ships).map((ship) => {
          const { name, len } = shipOf(ship.id);
          return (
            <span
              key={ship.id}
              role="img"
              className={ship.sunk ? 'is-sunk' : ''}
              title={name}
              aria-label={`${name}, ${ship.sunk ? 'sunk' : ship.hits ? `${ship.hits} hit` : 'afloat'}`}
            >
              <ShipArt id={ship.id} room={len} />
              <i>
                {Array.from({ length: len }, (_, i) => (
                  <u key={i} className={i < ship.hits ? 'is-hit' : ''} />
                ))}
              </i>
            </span>
          );
        })}
      </span>
    </>
  );
  const look = `bs-fleet${active ? ' is-turn' : ''}`;
  return onSelect ? (
    <button type="button" className={look} aria-pressed={current} onClick={onSelect}>
      {body}
    </button>
  ) : (
    <div className={look}>{body}</div>
  );
}

export function Clock({ at, now }: { at: number | null; now: () => number }) {
  const left = useCountdown(at, now);
  if (left === null) return null;
  return (
    <span className={left <= 10 ? 'bs-clock is-low' : 'bs-clock'} role="timer">
      {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
    </span>
  );
}
