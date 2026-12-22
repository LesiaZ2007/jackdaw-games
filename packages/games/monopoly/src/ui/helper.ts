import type { GameHelper } from '@jackdaw/ui';
import type { monopoly } from '../rules';

type View = ReturnType<typeof monopoly.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Stay in business longer than everyone else or have the most wealth at the round limit.',
  steps: [
    {
      text: 'Roll the dice to move. Check your cash before buying an unowned property.',
      at: '.mnp-bar__status',
    },
    {
      text: 'Other players normally pay you rent when they land on your property. Keep cash for rent you might owe.',
    },
    {
      text: 'Collect every street in a color group. Build houses evenly across the group to charge more rent.',
    },
    {
      text: 'If cash runs short, a mortgage lets you borrow against a property but stops its rent.',
    },
  ],
  now(v: View, me: string) {
    const seat = v.seats[me];
    if (!seat || seat.out || v.phase === 'show' || v.phase === 'over') return null;
    if (v.phase === 'debt' && v.debts[0]?.from === me)
      return 'Raise cash to pay what you owe. Check buildings you can sell and property you can mortgage.';
    if (v.phase === 'auction' && v.auction && v.auction.by !== me && !v.auction.out.includes(me))
      return v.auction.high >= seat.cash
        ? 'Pass on this property. The next price is more than your cash.'
        : 'Offer a higher price or pass. Leave some cash for rent.';
    if (v.offers.some((o) => o.to === me))
      return 'Review the trade. Check whether it would complete a color group for either player.';
    if (v.turn !== me) return null;
    if (v.phase === 'roll')
      return seat.jailed
        ? 'Roll for matching dice or check your ways out of jail before rolling.'
        : 'Roll to move. Check your cash before spending on buildings.';
    if (v.phase === 'buy')
      return 'Decide whether to buy the property. Compare the price with your remaining cash.';
    return v.phase === 'done'
      ? 'End your turn when ready. First check whether you have a full color group.'
      : null;
  },
};
