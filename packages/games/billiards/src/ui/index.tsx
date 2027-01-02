'use client';

import type { GameUi } from '@jackdaw/ui';
import { helper } from './helper';
import { PlayerScreen, TvScreen, WatchScreen } from './screens';

/** Billiards on a royal table of about 1690. It uses Jackdaw's lobby. */
export const billiardsUi: GameUi = {
  helper,
  art: { band: 'vert', field: 'fretty', glyph: 'cue' },
  about: {
    description:
      'Pocket billiards on a table fit for Versailles. Turn your aim, pull the cue back and let go: the balls knock, spin and run on for real. Practice solo, play eight-ball one against one or in two teams, race to the 9, or guard your own five balls at cutthroat.',
    pictures: [
      {
        src: '/games/billiards/phone.webp',
        alt: 'Billiards on a phone: a green table in an inlaid frame, the cue behind the white ball and a line to the ball it will hit.',
      },
      {
        src: '/games/billiards/desktop.webp',
        alt: 'Billiards on a laptop: a green table in an inlaid frame, the cue behind the white ball and a line to the ball it will hit, with both players’ balls above.',
        desktop: true,
      },
    ],
    steps: [
      'Drag on the table to aim, or tap a ball. Pull the cue at the bottom back for power, and let go to shoot. With a mouse, press on the table and pull back.',
      'Solo practice gives you one untimed rack. Sink every ball in any order in as few shots as you can. After a foul, place the cue ball anywhere.',
      'With opponents, sink a ball of yours and you shoot again. Miss and the table passes on.',
      'Eight-ball: the first ball sunk after the break decides who has solids (1 to 7) and who has stripes (9 to 15). Sink all of yours, then the 8, to win.',
      'Nine-ball: always hit the lowest ball first. Whoever sinks the 9 wins, however early.',
      'Cutthroat, for three: each guards five balls and sinks everyone else’s. The last with a ball standing wins.',
      'Sinking the cue ball, hitting the wrong ball first or nothing at all is a foul. The next player puts the cue ball wherever they like.',
      'In competitive eight-ball, sinking the 8 too early, or together with the cue ball, loses the rack.',
    ],
    credit:
      'Pocket billiards by the usual house rules. The table is made from photographs of a cabinet with brass and pewter inlaid in tortoiseshell, by the workshop of André-Charles Boulle, about 1690, in the Cleveland Museum of Art (1949.539, CC0).',
  },
  optionHelp: {
    mode: {
      'Eight-ball':
        'Two sides, solids against stripes. With more than two players, partners take turns. Solo uses 15 balls in any order.',
      'Nine-ball':
        'Everyone for themselves. Hit the lowest ball first and sink the 9 to win. Solo uses 9 balls in any order.',
      Cutthroat: 'Three players guard five balls each. Solo uses 15 balls in any order.',
    },
    racks: 'How many racks someone has to win to take the match. Solo always uses one rack.',
    guide: {
      Long: 'Shows what the cue ball meets, and which way both balls set off. Easiest.',
      Medium: 'Shows what the cue ball will meet.',
      Short: 'A dotted line that grows with your power, and nothing more. Hardest.',
    },
    clock: 'Run out of time and the next player gets the cue ball in hand. Solo has no clock.',
  },
  fit: true,
  edge: true,
  PlayerScreen,
  TvScreen,
  WatchScreen,
};
