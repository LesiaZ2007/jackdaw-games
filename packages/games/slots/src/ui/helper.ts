import type { GameHelper } from '@jackdaw/ui';
import { left, type SlotsView } from '../rules';

export const helper: GameHelper = {
  goal: 'Finish your pulls with the most chips. No real money is used.',
  steps: [
    { text: 'Three reels turn behind the arches. Only the middle row counts.', at: '.slt-reels' },
    {
      text: 'Three alike pay what it says here for each chip you staked. Two alike from the left give your stake back.',
      at: '.slt-pays',
    },
    { text: 'An elephant stands for anything. Two on the line also take the pot.', at: '.slt-pot' },
    { text: 'Now and then the clock strikes as you pull. That pull pays double.', at: '.slt-bird' },
    {
      text: 'Pick a stake, then pull. The falcon lever works too. Everyone has the same number of pulls.',
      at: '.slt-pull',
    },
  ],
  now: (v: SlotsView, me: string) =>
    v.over || left(v, me) < 1 ? null : 'Pick a stake, then pull. Take your time.',
};
