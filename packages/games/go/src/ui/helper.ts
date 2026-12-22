import type { GameHelper } from '@jackdaw/ui';
import type { go } from '../rules';
import { seat } from '@jackdaw/boards';
type View = ReturnType<typeof go.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Score more points by surrounding empty space and keeping your groups alive.',
  steps: [
    {
      text: 'On your turn, place a stone where lines cross. Stones of one color touching across or down form a group.',
      at: '.jdduel-note',
    },
    {
      text: 'A group needs an empty neighbor next to it, along a line. Fill the last one to capture the whole group.',
    },
    {
      text: 'Pass when you see no useful move. After two passes, mark groups that cannot survive and agree on the score.',
    },
  ],
  now(v: View, me: string) {
    if (v.pauseUntil || v.ids[seat(v.offer ? -v.offer.side : v.p.turn)] !== me) return null;
    if (v.offer)
      return v.offer.type === 'undo'
        ? 'Accept to take the last move back, or decline to keep the board as it is.'
        : 'Accept to tie this game, or decline to keep playing.';
    if (v.p.passes === 2)
      return 'Mark groups that cannot survive. Agree if the score looks right or resume play.';
    return v.p.passes
      ? 'Place a stone or pass to start scoring. Check for groups in danger first.'
      : 'Place a stone on an empty crossing. Keep open spaces beside your groups.';
  },
};
