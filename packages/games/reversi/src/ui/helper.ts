import type { GameHelper } from '@jackdaw/ui';
import type { reversi } from '../rules';
import { seat } from '@jackdaw/boards';
type View = ReturnType<typeof reversi.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Have more discs of your color when neither player can move.',
  steps: [
    {
      text: 'Black starts. On your turn, pick an empty square and confirm to put down a disc.',
      at: '.jdduel-note',
    },
    {
      text: 'Your new disc must trap a straight line of enemy discs between it and one of yours. Diagonals count too.',
    },
    {
      text: 'Every trapped line flips to your color. If you cannot play, the game skips your turn.',
    },
  ],
  now(v: View, me: string) {
    if (v.pauseUntil || v.ids[seat(v.offer ? -v.offer.side : v.p.turn)] !== me) return null;
    if (v.offer)
      return v.offer.type === 'undo'
        ? 'Accept to take the last move back, or decline to keep the board as it is.'
        : 'Accept to tie this game, or decline to keep playing.';
    return 'Place a disc to trap a line. Look for a corner because it can never be flipped.';
  },
};
