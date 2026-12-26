'use client';

import type { GameUi } from '@jackdaw/ui';
import { helper } from './helper';
import { PlayerScreen, Reveal, TvReveal, TvScreen, WatchScreen } from './screens';

/** Cornerstones: medieval opus sectile / Cosmati inlaid marble floor. */
export const blocks4Ui: GameUi = {
  art: { band: 'vert', field: 'checky', glyph: 'cornerstones' },
  about: {
    description:
      'Plays like Blokus: take turns setting inlaid marble pieces onto a shared cathedral floor. Your first piece covers your starting mark; every piece after must touch your own stone at a corner and never along an edge. Pass is automatic when no piece fits. Score minus one per square left, plus 15 for placing all 21 pieces (and 5 more if your last is the single Unit).',
    steps: [
      'Two players share a 14×14 floor with starting marks; three or four players share a 20×20 floor with corner marks.',
      'Each player holds all 21 polyomino pieces of 1 to 5 squares, carved from their own stone pattern.',
      'Tap a piece, or drag it onto the floor. Tap or drag to move it, and use Turn and Flip to fit it in.',
      'Every piece after your first must touch your own stone at a diagonal corner and never along a flat edge.',
      'Small diamonds mark the corners you can build from. A piece that doesn’t fit there turns see-through.',
      'Players with no legal move pass automatically. When nobody can move, the fewest squares left wins.',
    ],
    credit: 'Styled after medieval Cosmati and opus sectile inlaid marble floors.',
    pictures: [
      {
        src: '/games/blocks4/phone.webp',
        alt: 'Cornerstones on a phone: a pale marble floor as wide as the screen, slabs of red, green, gold and blue stone on it, and your pieces below.',
      },
      {
        src: '/games/blocks4/desktop.webp',
        alt: 'Cornerstones on a laptop: the marble floor with a piece held over it, and all your pieces beside it.',
        desktop: true,
      },
    ],
  },
  helper,
  fit: true,
  upright: true,
  edge: true,
  PlayerScreen,
  TvScreen,
  WatchScreen,
  Reveal,
  TvReveal,
};
