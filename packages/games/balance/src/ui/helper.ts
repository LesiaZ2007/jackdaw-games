import type { GameHelper } from '@jackdaw/ui';
import type { BalancePlayerView } from '../rules';

export const helper: GameHelper = {
  goal: 'Play the thing card that best fits the lead word. First to the target score wins.',
  steps: [
    {
      text: 'The lead weight shows the word for this round and two short clues under it.',
      at: '.onbal-scale',
    },
    {
      text: 'Pick one card from your hand of seven that fits the word best, funny or literal.',
      at: '.onbal-hand',
    },
    {
      text: 'All played cards are shuffled without names, so nobody knows who played what.',
    },
    {
      text: 'The judge picks the winner, or in vote mode everyone votes except for their own card.',
    },
    { text: 'The winning card tips the brass scale and earns its owner one round point.' },
  ],
  now(view: BalancePlayerView, me: string) {
    if (view.phase === 'over') return null;
    if (view.phase === 'play') {
      if (view.mode === 'judge' && view.judge === me) return null;
      if (view.played) return null;
      return 'Pick a card from your hand that best matches the word on the weight.';
    }
    if (view.phase === 'pick') {
      if (view.mode === 'judge') {
        return view.judge === me
          ? 'Tap a card to weigh it on the scale, then choose the winner.'
          : null;
      }
      return view.myVote === null ? 'Vote for the best card. You cannot vote for your own.' : null;
    }
    if (view.phase === 'reveal') {
      if (view.mode === 'judge' && view.judge === me) return 'Tap Next round when ready.';
      if (view.mode === 'vote' && view.ids[0] === me) return 'Tap Next round when ready.';
    }
    return null;
  },
};
