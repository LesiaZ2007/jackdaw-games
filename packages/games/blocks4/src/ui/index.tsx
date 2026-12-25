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
      'Pick a piece from the tray to preview it on the floor. Tap or drag to move it; use Turn and Flip to orient it.',
      'Every piece after your first must touch your own stone at a diagonal corner and never along a flat edge.',
      'Small dots mark valid corners. A solid preview is legal; a hatched preview is blocked.',
      'Players with no legal move pass automatically. When nobody can move, the fewest squares left wins.',
    ],
    credit: 'Styled after medieval Cosmati and opus sectile inlaid marble floors.',
    pictures: [
      { src: '/games/blocks4/phone.webp', alt: 'Cornerstones played on a phone' },
      { src: '/games/blocks4/desktop.webp', alt: 'Cornerstones played on a laptop', desktop: true },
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
