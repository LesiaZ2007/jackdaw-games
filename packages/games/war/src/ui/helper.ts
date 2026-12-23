import type { GameHelper } from '@jackdaw/ui';
import type { WarPlayerView } from '../rules';

export const helper: GameHelper = {
  goal: 'Win every card or hold the most cards when the clashes end. Aces are high.',
  steps: [
    {
      text: 'The six-panel screen shows each army holding space equal to its share of the 52 cards.',
      at: '.wrr-byobu-wrap',
    },
    {
      text: 'Tap March to flip your top card at the same time as everyone else. Highest card wins all.',
      at: '.wrr-actions',
    },
    {
      text: 'Tap March 5 to play five clashes in a row automatically and move the front line faster.',
    },
    {
      text: 'A tie triggers War: three cards face down and one face up. The highest new card takes the pile.',
    },
    {
      text: 'Quick games end after 26 clashes. Full games run until one army holds all 52 cards.',
    },
  ],
  now(view: WarPlayerView, me: string) {
    if (view.phase === 'over') return null;
    if (!view.aliveIds.includes(me)) return null;
    if (view.myQueued > 0) return null;
    return 'Tap March to turn your top card, or March 5 to fight five clashes in a row.';
  },
};
