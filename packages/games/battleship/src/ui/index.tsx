'use client';

import { helper } from './helper';
import { SeatTrack, type GameUi } from '@jackdaw/ui';
import { PlayerScreen } from './player';
import { Reveal, TvReveal } from './reveal';
import { TvScreen } from './tv';
import { WatchScreen } from './watch';

/** Battleship: a printed naval chart. It uses Jackdaw's lobby. */
export const battleshipUi: GameUi = {
  helper,
  art: { band: 'azure', field: 'fretty', glyph: 'ship' },
  about: {
    description:
      'Each of you hides a fleet on a chart the other can’t see. Then you take turns calling squares. Hits and misses are marked, and a ship is named only once it goes down. Sink the whole fleet first to win.',
    steps: [
      'Place your carrier, battleship, cruiser, submarine and destroyer, with water between the ships.',
      'Once both fleets are placed, one of you is picked to fire first.',
      'Call a square. A hit lets you fire again, and a miss ends your turn.',
      'A ship shows on the chart only once it sinks. Until then, the squares you haven’t fired at stay blank.',
      'Sink the last enemy ship to win. With Salvo on, you fire once for each ship you still have afloat.',
    ],
    credit:
      'Battleship is a trademark of Hasbro. The game was published by Milton Bradley. Played here by the classic rules, with a Salvo option from the same family.',
    pictures: [
      {
        src: '/games/battleship/phone.webp',
        alt: 'Battleship on a phone: your shots on a printed sea chart, with rings for misses, crosses for hits, a sunk submarine, and their fleet below.',
      },
      {
        src: '/games/battleship/desktop.webp',
        alt: 'Battleship on a laptop: your fleet and their sea side by side as printed charts, with both fleets listed below.',
        desktop: true,
      },
    ],
  },
  optionHelp: {
    firing: {
      'One shot':
        'You fire one square. A hit lets you fire again. A miss ends your turn. The last ship ends the battle.',
      Salvo: 'You fire once for each ship you still have afloat, all in one turn.',
    },
    turnTimer:
      'Out of time, a shot is fired for you. While the fleets are still being placed, yours is laid out for you.',
  },
  fit: true,
  upright: true,
  edge: true,
  LobbySeats: ({ seats, max, onSeat, onAddBot, reactions }) => (
    <div className="bs-port">
      <SeatTrack
        seats={seats}
        spaces={max}
        cols={Math.min(max, 5)}
        onSeat={onSeat}
        onAddBot={onAddBot}
        reactions={reactions}
        transitions
      />
    </div>
  ),
  PlayerScreen,
  TvScreen,
  WatchScreen,
  Reveal,
  TvReveal,
};
