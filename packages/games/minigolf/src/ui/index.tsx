'use client';

import type { GameUi } from '@jackdaw/ui';
import { helper } from './helper';
import { PlayerScreen, Reveal, TvReveal, TvScreen, WatchScreen } from './screens';

/** Mini Golf: Persian chahar-bagh garden carpet putting. */
export const minigolfUi: GameUi = {
  art: { band: 'tenne', field: 'lozengy', glyph: 'chahar' },
  about: {
    description:
      'Plays like classic mini golf: everyone putts at the same time across nine Persian garden carpets seen from above. Balls never bump into each other, so you aim and roll at your own pace while watching the others glide faintly across the wool. Lowest total strokes wins.',
    steps: [
      'Pick 3, 6, or 9 woven garden carpet holes in the lobby.',
      'Drag back anywhere on the carpet to aim and set power, then let go to putt. Arrow buttons and Putt work too.',
      'Avoid the water channels (plus one stroke and back to where you putted) and flower-bed rough (slows the ball).',
      'Some carpets have slopes the ball rolls down, sliding gates and turning paddles. They never stop, so time your putt.',
      'A hole ends after 7 strokes, when everyone sinks into the star cup, or 60 seconds after the first finishes.',
    ],
    credit: 'Styled after 17th-century Persian chahar-bagh garden carpets.',
    pictures: [
      { src: '/games/minigolf/phone.webp', alt: 'Mini Golf played on a phone' },
      { src: '/games/minigolf/desktop.webp', alt: 'Mini Golf played on a laptop', desktop: true },
    ],
  },
  optionHelp: {
    holes: {
      '3': 'Three quick holes ending on the Sluice Gate.',
      '6': 'Six varied holes ending on the Grand Garden.',
      '9': 'All nine woven carpets in rising difficulty.',
    },
  },
  helper,
  fit: true,
  upright: true,
  edge: true,
  livePollMs: 1000,
  PlayerScreen,
  TvScreen,
  WatchScreen,
  Reveal,
  TvReveal,
};
