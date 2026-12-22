import type { GameHelper } from '@jackdaw/ui';
import type { ultimate } from '../rules';
import { seat } from '@jackdaw/boards';
type View = ReturnType<typeof ultimate.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Win three small boards in a straight line across the big board.',
  steps: [
    {
      text: 'On your turn, mark an empty square. Three marks in a row across, down or diagonally win that small board.',
      at: '.jdduel-note',
    },
    {
      text: 'Your square decides where the other player goes. Pick the top left square and they must play on the top left board.',
    },
    {
      text: 'If that board is already finished, they can choose any open board. Check where your move sends them.',
    },
  ],
  now(v: View, me: string) {
    if (v.pauseUntil || v.ids[seat(v.offer ? -v.offer.side : v.p.turn)] !== me) return null;
    if (v.offer)
      return v.offer.type === 'undo'
        ? 'Accept to take the last move back, or decline to keep the board as it is.'
        : 'Accept to tie this game, or decline to keep playing.';
    return v.p.target < 0
      ? 'Choose any open board. Check where your square will send the other player.'
      : 'Play on the required board. Avoid sending the other player where they can finish a line.';
  },
};
