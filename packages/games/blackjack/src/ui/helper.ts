import type { GameHelper } from '@jackdaw/ui';
import { book, count, pointsOf } from '../hand';
import { active, type BlackjackView } from '../rules';

export const helper: GameHelper = {
  goal: 'Finish with the most counters by getting closer to 21 than the dealer, without going over.',
  steps: [
    { text: 'First, bet some of your counters. A small bet is fine while you learn.' },
    {
      text: 'Add up your cards. Kings, queens and jacks are 10, and an ace is 1 or 11, whichever helps you more.',
    },
    {
      text: 'Hit to take another card, or stand to stop. If you go over 21, you lose your bet right away.',
    },
    {
      text: 'Then the dealer takes cards until they have at least 17. If you’re closer to 21, you win.',
    },
    {
      text: 'Double means bet twice as much for exactly one more card. Split turns two equal cards into two hands.',
    },
  ],
  now(view: BlackjackView, me: string) {
    if (view.phase === 'bet')
      return view.bets[me] === undefined
        ? 'Choose how much to bet. You only lose what you put in.'
        : null;
    if (view.phase !== 'play') return null;
    const hand = view.hands[me]?.[active(view, me)];
    if (!hand) return null;
    const { total, soft } = count(hand.cards);
    const up = pointsOf(view.dealer[0]!);
    const stand = book(hand.cards, up, { double: false, split: false }) === 'stand';
    if (stand)
      return total >= 17
        ? `You have ${total}. That’s high, so it’s usually best to stand.`
        : `You have ${total}. The dealer’s card is weak and they might go over, so it’s best to stand.`;
    return soft || total <= 11
      ? `You have ${total}. One more card can’t put you over 21, so hitting is safe.`
      : `You have ${total}. The dealer could easily beat that, so it’s usually best to hit.`;
  },
};
