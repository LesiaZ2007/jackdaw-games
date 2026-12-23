import type { GameHelper } from '@jackdaw/ui';
import type { RoulettePlayerView } from '../rules';

export const helper: GameHelper = {
  goal: 'Finish the last spin with the most play chips. No real money is used.',
  steps: [
    {
      text: 'The ball drops into one of 37 pockets, 0 to 36, and stops at the front. The ringed figure shows how rich you are.',
      at: '.rlt-wheel',
    },
    {
      text: 'Pick a chip, then tap where to put it. The numbers you cover get a brass stud on the wheel.',
      at: '.rlt-board',
    },
    {
      text: 'Straight numbers pay 35 to 1. Dozens and columns pay 2 to 1. Colors and halves pay 1 to 1.',
    },
    {
      text: 'Tap Place bets to lock in your wagers. Undo takes back your last chip, and Same again repeats your last bets.',
      at: '.rlt-actions',
    },
    {
      text: 'The wheel spins after everyone bets or passes. Running dry grants one loan of 10 play chips.',
    },
  ],
  now(view: RoulettePlayerView, me: string) {
    if (view.phase === 'over') return null;
    if (view.out[me]) return null;
    if (view.phase === 'bet') {
      if (view.myBets !== null) return null;
      return 'Pick your play chip spots, then tap Place bets or leave it empty to pass.';
    }
    if (view.phase === 'result') {
      return 'The next spin opens by itself in a few seconds, or tap Next spin.';
    }
    return null;
  },
};
