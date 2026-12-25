'use client';

import type { GameUi } from '@jackdaw/ui';
import type { TetraTableView } from '../rules';
import { helper } from './helper';
import { PlayerScreen } from './player';
import { Reveal, TvReveal } from './reveal';
import { TvScreen } from './tv';

/** Tetra: falling panes of stained glass. It uses Jackdaw's lobby. */
export const tetraUi: GameUi = {
  helper,
  art: { band: 'azure', field: 'checky', glyph: 'lancet' },
  about: {
    description:
      'Panes of stained glass fall into your window. Turn them, slide them, and fill whole rows to clear them. Play alone against the clock, or against bots and friends: every good clear throws rubble into someone else’s window, and the last one standing takes the round.',
    pictures: [
      {
        src: '/games/tetra/phone.webp',
        alt: 'Tetra on a phone: panes of colored glass stacked in a stone window, the other players’ small windows and the next five pieces beside it, and the buttons below.',
      },
      {
        src: '/games/tetra/desktop.webp',
        alt: 'Tetra on a laptop: panes of colored glass stacked in a tall stone window, three other players’ windows on the left and the next five pieces on the right.',
        desktop: true,
      },
    ],
    steps: [
      'Drag on the window to slide the falling glass, tap a side to turn it, and flick down to drop it. There are buttons too, and keys on a laptop.',
      'A full row clears. Each one lights a little more of the old window behind, and forty rows light all of it.',
      'Hold one piece back for later, and watch the next five coming.',
      'In Versus, clearing two or more rows throws rubble at someone else. Four rows at once, a T turned into its slot, clears back to back and chains of clears all throw more.',
      'Rubble on its way to you shows as red blocks beside your window. Clear rows before it lands to stop it; otherwise it rises from the sill after your next piece.',
      'Glass over the top and you’re out. Last one standing wins the round; first to the set number of rounds wins the match.',
      'Sprint: clear forty rows as fast as you can. Blitz: score all you can in two minutes.',
    ],
    credit:
      'A falling-block game in the tradition of the 1980s, by the modern rules. The glass, the window behind it and the stone are photographs of medieval work in the Cleveland Museum of Art (CC0): 1919.1.1, 1927.436, 1954.149, 1954.150, 1955.71, 1959.334.a, 1977.89 and 2024.171.1.',
  },
  optionHelp: {
    mode: {
      Versus: 'Everyone plays at once and throws rubble. Needs two or more (bots count).',
      Sprint: 'Forty rows, fastest wins. Good alone.',
      Blitz: 'Two minutes, best score wins. Good alone.',
    },
    firstTo: 'Versus only: round wins needed to take the match.',
    targeting: {
      Even: 'Rubble goes to whoever has had the least so far.',
      Random: 'Rubble goes to anyone still standing.',
      Payback: 'Rubble goes back to whoever last threw at you.',
    },
    pace: 'Versus only: how fast the glass falls at first, and how quickly it speeds up.',
  },
  fit: true,
  edge: true,
  livePoll: (t) => {
    const v = t as TetraTableView;
    if (v.phase !== 'play') return null;
    // Alone, the phone needs nothing from the server mid-round; a TV still follows the glass.
    const tv = typeof location !== 'undefined' && location.pathname.startsWith('/tv/');
    return v.boards.length === 1 && !tv ? 7_500 : 1_000;
  },
  PlayerScreen,
  TvScreen,
  Reveal,
  TvReveal,
};
