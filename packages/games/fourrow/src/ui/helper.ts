import type { GameHelper } from '@jackdaw/ui';
import type { fourrow } from '../rules';
import { seat } from '@jackdaw/boards';
type View = ReturnType<typeof fourrow.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Line up four discs first, or five on the nine-column board, to win a game.',
  steps: [
    {
      text: 'On your turn, choose a column with space at the top. Tap it and press Drop, or drag across and release.',
      at: '.jdduel-note',
    },
    { text: 'Your disc falls to the lowest open space in that column.' },
    {
      text: 'Look for lines across, down and diagonally. Block a line your opponent could finish on the next turn.',
    },
  ],
  now(v: View, me: string) {
    if (v.pauseUntil || v.ids[seat(v.offer ? -v.offer.side : v.p.turn)] !== me) return null;
    if (v.offer)
      return v.offer.type === 'undo'
        ? 'Accept to take the last move back, or decline to keep the board as it is.'
        : 'Accept to tie this game, or decline to keep playing.';
    return `Drop a disc to build a line of ${v.p.target}. Check what your opponent could play on top of it.`;
  },
};
