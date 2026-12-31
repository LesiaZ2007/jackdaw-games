'use client';

import { helper } from './helper';
import type { GameUi } from '@jackdaw/ui';
import { LobbySeats } from './lobby';
import { PlayerScreen } from './player';
import { Reveal, TvReveal } from './reveal';
import { TvScreen, WatchScreen } from './tv';

/** Backgammon: a plum leather case in 3D, drawn flat in the lobby. */
export const backgammonUi: GameUi = {
  helper,
  art: { band: 'gules', field: 'paly', glyph: 'tables' },
  about: {
    description:
      'Two players, fifteen checkers each, racing in opposite directions around the board. Every roll is a choice: run for home, build a wall of points the other side can’t pass, or hit a lone checker and send it back to the start. Play a single game or a match, with the doubling cube to raise the stakes.',
    steps: [
      'Each of you rolls one die. The higher roll moves first, using both numbers.',
      'Move by each die. Two or more enemy checkers close a point, and a lone one is hit and sent to the bar.',
      'A checker on the bar must re-enter before you move anything else. Doubles are played four times.',
      'With the doubling cube on, you may double before you roll. Your opponent takes it, or drops and loses the game.',
      'Bear off all fifteen checkers first to win. Win before they bear off any and it counts double.',
    ],
    credit:
      'Backgammon is a traditional game, played in Europe since the Middle Ages as tables. Played here by the usual modern rules: the doubling cube, gammons and backgammons, and the Crawford rule in matches.',
    pictures: [
      {
        src: '/games/backgammon/phone.webp',
        alt: 'Backgammon on a phone: a plum case turned on end so it fills the screen, with cream and black checkers on rose and blue points, gold rings on the ones that can move, and Undo and Done below.',
      },
      {
        src: '/games/backgammon/desktop.webp',
        alt: 'Backgammon on a laptop: the board across the screen with dice and doubling cube, and the players, last moves, Undo and Done beside it.',
        desktop: true,
      },
    ],
  },
  optionHelp: {
    matchTo: {
      '1 point': 'One game decides it. The cube still raises the stakes of that game.',
      '3 points': 'Games are played until someone has three points. A gammon counts two.',
      '5 points': 'Games are played until someone has five points. A gammon counts two.',
      '7 points': 'A long match, to seven points.',
    },
    cube: {
      On: 'Before rolling you may double the stakes. The other player takes or drops.',
      Off: 'Every game is worth one, two for a gammon, three for a backgammon.',
    },
    turnTimer: 'Out of time, the table rolls or moves for you, and takes a cube offered to you.',
  },
  fit: true,
  edge: true,
  LobbySeats,
  PlayerScreen,
  TvScreen,
  WatchScreen,
  Reveal,
  TvReveal,
};
