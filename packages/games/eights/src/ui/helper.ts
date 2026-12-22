import type { GameHelper } from '@jackdaw/ui';
import type { eights } from '../rules';

type View = ReturnType<typeof eights.getPlayerView>;
type Table = ReturnType<typeof eights.getTableView>;
export const helper: GameHelper = {
  goal: 'Empty your hand first to win a hand and score toward the target in a longer game.',
  steps: [
    {
      text: 'Look at the top card. Match its number or letter, or match the current suit, the symbol such as hearts or clubs.',
      at: '.octo8-plate',
    },
    {
      text: 'An eight usually fits on anything. When you play one, choose the suit for the next play.',
    },
    {
      text: 'Draw when nothing fits. If twos add a penalty, play another two to pass it on or draw if you have none.',
    },
  ],
  now(v: View, me: string, table: Table) {
    if (table.paused || table.turn !== me) return null;
    if (table.debt)
      return v.draw
        ? 'Draw to clear the penalty. Only another two could pass it on.'
        : 'Play a two to pass the growing penalty to the next player.';
    if (v.draw)
      return 'Draw because nothing fits. Look for the current suit, a matching number or letter, or an eight.';
    if (v.hand.length === 1)
      return 'Play your last card to finish the hand. If it is an eight, pick a suit too.';
    return v.legal.every((c) => c[0] === '8')
      ? 'Play an eight and choose a suit you still have plenty of.'
      : 'Match the number, letter or suit. Try to save an eight for when nothing else fits.';
  },
};
