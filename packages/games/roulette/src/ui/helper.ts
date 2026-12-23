import type { GameHelper } from '@jackdaw/ui';
import type { RoulettePlayerView } from '../rules';

export const helper: GameHelper = {
  goal: 'Finish the last spin with the most play chips. No real money is used.',
  steps: [
    {
      text: 'The medieval wheel has numbers 0 through 36 in European order. Your figure marks your place.',
      at: '.rlt-wheel',
    },
    {
      text: 'Choose a play chip size, then tap any number, dozen, column, color, odd, even, or half.',
      at: '.rlt-board',
    },
    {
      text: 'Straight numbers pay 35 to 1. Dozens and columns pay 2 to 1. Colors and halves pay 1 to 1.',
    },
    {
      text: 'Tap Place bets to lock in your wagers. Use Same again to repeat your last spin or Clear.',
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
      const active = view.ids.filter((id) => !view.out[id] && (view.chips[id] ?? 0) > 0);
      const lead = active[0] ?? view.ids[0];
      if (lead === me) return 'Tap Next spin when everyone has seen the result.';
    }
    return null;
  },
};
