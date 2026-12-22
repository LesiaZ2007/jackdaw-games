import type { GameHelper } from '@jackdaw/ui';
import type { mancala } from '../rules';
import { seat } from '@jackdaw/boards';
type View = ReturnType<typeof mancala.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Collect more seeds than your opponent in your large end bowl, called your store.',
  steps: [
    {
      text: 'On your turn, choose a bowl with seeds on your side. Drop one seed in each following bowl, skipping the other store.',
      at: '.jdduel-note',
    },
    { text: 'Land the last seed in your store to play again if the game continues.' },
    {
      text: 'Land in an empty bowl on your side opposite some seeds to take those seeds and your last seed.',
    },
    { text: 'When one side is empty, the other player collects the seeds left on their side.' },
  ],
  now(v: View, me: string) {
    if (v.pauseUntil || v.ids[seat(v.offer ? -v.offer.side : v.p.turn)] !== me) return null;
    if (v.offer)
      return v.offer.type === 'undo'
        ? 'Accept to take the last move back, or decline to keep the board as it is.'
        : 'Accept to tie this game, or decline to keep playing.';
    return v.p.again
      ? 'You earned another move. Count the seeds to see where the last one will land.'
      : 'Pick a bowl on your side. Look for a move that ends in your store.';
  },
};
