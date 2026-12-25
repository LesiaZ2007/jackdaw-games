import { names } from '@jackdaw/cards';
import type { GameHelper } from '@jackdaw/ui';
import { choose, meaning, shape, type Call } from '../bidding';
import { callText, dummyOf, seatOf, type Table, type View } from '../rules';

const count = (n: number) => `${n} point${n === 1 ? '' : 's'}`;

export const helper: GameHelper = {
  goal: 'You and the player across from you are partners. Bid for how many tricks you’ll take together, then take them.',
  steps: [
    { text: 'Count your points: ace 4, king 3, queen 2, jack 1. The pack holds 40.' },
    {
      text: 'A bid is a number and a suit. 2♠ says “we’ll take 8 tricks with spades as trumps”: 6, plus the number. NT means no trumps.',
    },
    {
      text: 'Each bid must be higher than the last. The auction ends after three passes in a row.',
    },
    {
      text: 'Then you play for tricks. Follow the suit that was led if you can. The highest card wins, or the highest trump.',
    },
    {
      text: 'The winning bidder plays two hands: their own, and their partner’s, laid face up for everyone.',
    },
  ],
  now(view: View, me: string, t: Table) {
    if (t.done || t.collecting) return null;
    if (view.calls.length) {
      const seat = seatOf(t, me);
      const call: Call = choose(view.hand, t.calls, seat);
      return `You have ${count(shape(view.hand).points)}. A good call here is ${callText(call)}: ${meaning(t.calls, seat, call).text.toLowerCase()}.`;
    }
    if (!t.contract) return null;
    const need = 6 + t.contract.level;
    const ours = seatOf(t, t.contract.by) % 2 === seatOf(t, me) % 2;
    if (!view.legal.length)
      return dummyOf(t) === me && t.player !== me
        ? 'Your cards are on the table and your partner plays them. Sit back and watch.'
        : null;
    const led = t.trick[0]?.card;
    const from = t.turn === me ? 'your own hand' : 'the hand at the top';
    if (led) {
      const suit = led[1] as keyof typeof names;
      return view.legal.every((c) => c[1] === suit)
        ? `Play one of the ${names[suit]}${t.player === me ? ` from ${from}` : ''}.`
        : `No ${names[suit]} there, so play anything${t.contract.strain === 'n' ? '' : '. A trump can win it'}.`;
    }
    return ours
      ? `Lead from ${from}. You need ${need} tricks in all.`
      : `You lead. Stop them: they need ${need} tricks.`;
  },
};
export const lastBid = (t: Table) => {
  for (let i = t.calls.length - 1; i >= 0; i--) if (t.calls[i]!.call !== 'pass') return i;
  return -1;
};
