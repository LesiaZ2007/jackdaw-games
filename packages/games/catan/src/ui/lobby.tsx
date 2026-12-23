'use client';

import { createRng, type Reaction } from '@jackdaw/engine';
import {
  AddSeat,
  PlayerReaction,
  Token,
  seatTransition,
  type GameTvLobbyProps,
  type GameUi,
  type Seat,
} from '@jackdaw/ui';
import { useId, type CSSProperties } from 'react';
import { makeBoard } from '../board';
import { layout } from '../geometry';
import type { Board, Size } from '../types';
import { shipArt, tileArt } from './chart';
import { SEAT_COLOURS, SEAT_NAMES } from './palette';
import './catan.css';
import './lobby.css';

/** The island at the middle of the chart: the classic one, or the big one from five players. */
const ISLANDS: Record<Size, Board> = {
  classic: makeBoard('classic', 'Beginner', createRng(1)),
  big: makeBoard('big', 'Balanced', createRng(23)),
};

function Chart({ size }: { size: Size }) {
  const uid = useId().replace(/[^\w-]/g, '');
  const L = layout(size);
  const board = ISLANDS[size];
  const [x0, y0, x1, y1] = L.bounds;
  const pad = 0.6;
  const poly = (i: number, k: number) => {
    const t = L.tiles[i]!;
    return t.corners
      .map((c) => {
        const p = L.corners[c]!;
        return `${t.x + (p.x - t.x) * k},${t.y + (p.y - t.y) * k}`;
      })
      .join(' ');
  };
  return (
    <svg
      className="ctn-chart"
      viewBox={`${x0 - pad} ${y0 - pad} ${x1 - x0 + 2 * pad} ${y1 - y0 + 2 * pad}`}
      aria-hidden="true"
    >
      <defs>
        {[...new Set(board.tiles.map((t) => t.terrain))].map((t) => {
          const art = tileArt(t);
          return art ? (
            <pattern
              key={t}
              id={`${uid}-${t}`}
              width="1"
              height="1"
              patternContentUnits="objectBoundingBox"
            >
              <image href={art} width="1" height="1" preserveAspectRatio="xMidYMid slice" />
            </pattern>
          ) : null;
        })}
      </defs>
      {L.tiles.map((_, i) => (
        <polygon key={`s${i}`} points={poly(i, 1.25)} className="ctn-chart__sea" />
      ))}
      {board.tiles.map((t, i) => (
        <g key={i}>
          <polygon points={poly(i, 0.95)} className={`ctn-chart__tile ctn-fill--${t.terrain}`} />
          {tileArt(t.terrain) && (
            <polygon
              points={poly(i, 0.95)}
              fill={`url(#${uid}-${t.terrain})`}
              className={`ctn-paint ctn-paint--${t.terrain}`}
            />
          )}
        </g>
      ))}
    </svg>
  );
}

/** A painted ship at its mooring: the crest on its sail, flying the color this seat builds in. */
/** Where the ships moor, in percent of the chart, so no ship covers another's name. */
const FOUR = [
  [21, 25],
  [79, 25],
  [79, 79],
  [21, 79],
] as const;
const SIX = [
  [27, 29],
  [73, 29],
  [86, 56],
  [72, 83],
  [28, 83],
  [14, 56],
] as const;

function Ship({
  seat,
  index,
  of,
  onSeat,
  reactions,
  onAddBot,
  tv,
}: {
  seat: Seat | null;
  index: number;
  of: number;
  onSeat?: (id: string) => void;
  reactions?: Reaction[];
  onAddBot?: () => void;
  tv?: boolean;
}) {
  // Around the island, starting top left, clockwise.
  const [x, y] = (of > 4 ? SIX : FOUR)[index]!;
  const place = {
    '--x': `${x}%`,
    '--y': `${y}%`,
    '--i': index,
  } as CSSProperties;
  if (!seat && onAddBot)
    return (
      <li className="ctn-ship ctn-ship--open ctn-ship--add" style={place}>
        <span className="ctn-ship__mooring" />
        <span className="ctn-ship__name">Add bot</span>
        <AddSeat onAdd={onAddBot} className="ctn-addseat" />
      </li>
    );
  if (!seat)
    return (
      <li className="ctn-ship ctn-ship--open" style={place} aria-hidden="true">
        <span className="ctn-ship__mooring" />
        <span className="ctn-ship__name">Open</span>
      </li>
    );
  const colour = SEAT_COLOURS[index % SEAT_COLOURS.length]!;
  const size = tv ? 78 : 40;
  const ship = shipArt(index);
  return (
    <li
      className={[
        'ctn-ship',
        seat.me && 'ctn-ship--me',
        seat.landing && 'ctn-ship--landing',
        seat.away && 'ctn-ship--away',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ ...place, '--ctn-own': `var(--ctn-pc-${colour})` } as CSSProperties}
      aria-label={`${seat.name}${seat.me ? ' (you)' : ''}${seat.bot ? ', computer player' : ''}${seat.host ? ', host' : ''}${seat.away ? ', away' : ''}, builds in ${SEAT_NAMES[colour].toLowerCase()}`}
    >
      <img
        src={ship.src}
        alt=""
        draggable={false}
        className={ship.turned ? 'ctn-ship__hull is-turned' : 'ctn-ship__hull'}
      />
      <span className="ctn-ship__tok">
        <svg className="ctn-ship__flag" viewBox="0 0 40 30" aria-hidden="true">
          <path d="M4 30V1" className="ctn-ship__pole" />
          <path d="M5 2H37L28 9.5 37 17H5Z" className="ctn-ship__pennant" />
        </svg>
        <Token
          avatar={seat.avatar}
          size={size}
          host={seat.host}
          away={seat.away}
          transitionName={tv ? undefined : seatTransition(seat.id).token}
        />
        <PlayerReaction reactions={reactions} playerId={seat.id} name={seat.name} size={size} />
        {seat.bot && (
          <span className="ctn-ship__bot" aria-hidden="true">
            Bot
          </span>
        )}
      </span>
      <span
        className="ctn-ship__name"
        style={tv ? undefined : { viewTransitionName: seatTransition(seat.id).name }}
      >
        {seat.me ? 'You' : seat.bot ? seat.name.replace(/^Bot /, '') : seat.name}
      </span>
      {onSeat && seat.action && (
        <button
          type="button"
          className="ctn-ship__tap"
          aria-label={seat.action}
          onClick={() => onSeat(seat.id)}
        />
      )}
    </li>
  );
}

function Harbour({
  seats,
  onSeat,
  reactions,
  onAddBot,
  tv,
}: {
  seats: Seat[];
  onSeat?: (id: string) => void;
  reactions?: Reaction[];
  onAddBot?: () => void;
  tv?: boolean;
}) {
  const size: Size = seats.length >= 5 ? 'big' : 'classic';
  // Once four are aboard, the fifth and sixth moorings show, so there's always room to join.
  const of = seats.length >= 4 ? 6 : 4;
  return (
    <div className={tv ? 'ctn-harbourmap ctn-harbourmap--tv' : 'ctn-harbourmap'}>
      <img src="/games/catan/compass.webp" alt="" draggable={false} className="ctn-compass" />
      <Chart size={size} />
      <ol className="ctn-ships">
        {Array.from({ length: of }, (_, i) => (
          <Ship
            key={seats[i]?.id ?? `open-${i}`}
            seat={seats[i] ?? null}
            index={i}
            of={of}
            onSeat={onSeat}
            reactions={reactions}
            onAddBot={onAddBot}
            tv={tv}
          />
        ))}
      </ol>
    </div>
  );
}

/** Which island, by expansion: the base game's, or the expansion's name. */
const islandWords = (expansion: string) =>
  expansion === 'Base game' ? 'The classic island' : expansion;

/** Catan's seats in Jackdaw's lobby: ships bound for the island, one per player. */
export const LobbySeats: NonNullable<GameUi['LobbySeats']> = ({
  seats,
  options,
  onSeat,
  reactions,
  onAddBot,
}) => (
  <div className="ctn ctn-muster" aria-label={`${seats.length} of 6 seats taken`}>
    <p className="ctn-muster__title">
      <span>Bound for Catan</span>
      <small>
        {islandWords(String(options.expansion ?? 'Base game'))}
        {seats.length >= 5
          ? ' · 5 to 6'
          : seats.length === 4
            ? ' · bigger with 5 or 6'
            : ' · 3 to 4'}
      </small>
    </p>
    <Harbour seats={seats} onSeat={onSeat} reactions={reactions} onAddBot={onAddBot} />
  </div>
);

/** The TV's lobby: the island large with the ships round it, how to join beside it. */
export function CatanTvLobby({
  players,
  hostId,
  options,
  reactions,
  join,
  status,
}: GameTvLobbyProps) {
  const seats: Seat[] = players.map((p) => ({
    id: p.id,
    name: p.name,
    avatar: p.avatar,
    host: p.id === hostId,
    away: !p.online,
    bot: p.bot,
  }));
  const expansion = String(options.expansion ?? 'Base game');
  const target =
    Number(options.points ?? 10) +
    (expansion.includes('Cities') ? 3 : 0) +
    (expansion.includes('Seafarers') ? 4 : 0);
  return (
    <div className="ctn ctn-tvmuster">
      <div className="ctn-tvmuster__sea">
        <Harbour seats={seats} reactions={reactions} tv />
      </div>
      <aside className="ctn-tvmuster__side">
        <h2 className="ctn-tvmuster__title">Catan</h2>
        <p className="ctn-tvmuster__sub">
          {String(options.expansion ?? 'Base game') !== 'Base game' &&
            `${String(options.expansion)}. `}
          Build on the island, trade for what you lack. First to {target} points wins.
        </p>
        {join}
        <p className="ctn-tvmuster__status">{status}</p>
      </aside>
    </div>
  );
}
