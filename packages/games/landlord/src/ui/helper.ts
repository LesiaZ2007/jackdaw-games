import type { GameHelper } from '@jackdaw/ui';
import { describeCombo, findBeatingPlays } from '../combos';
import type { LandlordPlayerView } from '../rules';

export const helper: GameHelper = {
  goal: 'Get rid of all your cards. One player is the landlord, and the other two team up against them.',
  steps: [
    {
      text: 'These are your cards. 3 is the lowest and 2 beats an ace. The two jokers are the highest.',
      at: '.lndrd-hand',
    },
    {
      text: 'First, everyone bids. The highest bid becomes the landlord, who gets three extra cards and plays first.',
      at: '.lndrd-controls',
    },
    {
      text: 'Then take turns. Play the same kind of cards as the last player, but higher. A pair beats a lower pair.',
    },
    {
      text: 'You can always pass. If both others pass, the last player starts again with anything.',
    },
    { text: 'Four of the same card is a bomb. It beats almost everything and doubles the points.' },
  ],
  now(view: LandlordPlayerView, me: string) {
    if (view.phase === 'over' || view.turn !== me) return null;
    if (view.phase === 'bid') {
      if (view.redeals >= 2 && view.ids[view.firstBidder] === me && view.highBid === 0)
        return 'Everyone passed twice, so you have to bid this time. 1 is the safest.';
      return view.highBid
        ? `Bid more than ${view.highBid} if you have lots of high cards. If not, pass.`
        : 'Bid if you have lots of high cards, like 2s and jokers. If not, pass.';
    }
    const last = view.lastPlay;
    if (!last) return 'You start, so play anything. It’s a good time to get rid of low cards.';
    if (!findBeatingPlays(view.hand, last.combo).length) return 'You can’t beat this one, so pass.';
    if (me !== view.landlord && last.by !== view.landlord)
      return 'Your teammate played this. It’s often best to pass and let them keep going.';
    return `Beat this or pass: ${describeCombo(last.combo)}. Hint shows a play that works.`;
  },
};
