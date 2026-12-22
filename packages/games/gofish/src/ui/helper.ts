import type { GameHelper } from '@jackdaw/ui';
import type { GoFishPlayerView } from '../rules';

export const helper: GameHelper = {
  goal: 'Collect four cards of the same rank. That’s a book, and the most books wins.',
  steps: [
    {
      text: 'These are your cards. A rank is the number or letter, like all the 7s.',
      at: '.gfsh-hand',
    },
    {
      text: 'On your turn, pick a rank you have and the player you want to ask for it.',
      at: '.gfsh-seats',
    },
    { text: 'If they have any, you get all of them and you go again.' },
    {
      text: 'If they don’t, you draw a card from the pond, the pile of leftover cards. Then it’s usually the next player’s turn.',
    },
    { text: 'Watch what other people ask for. It tells you what they’re holding.' },
  ],
  now(view: GoFishPlayerView, me: string) {
    if (view.over || view.turn !== me || !view.hand.length) return null;
    const count = new Map<string, number>();
    for (const c of view.hand) count.set(c[0]!, (count.get(c[0]!) ?? 0) + 1);
    const most = Math.max(...count.values());
    if (most === 3) return 'You have three of a rank. Ask someone for the last one.';
    if (most === 2) return 'Ask for a rank you have two of. You’re halfway to a book.';
    return 'Pick a card, then a player to ask. Think about what they asked for before.';
  },
};
