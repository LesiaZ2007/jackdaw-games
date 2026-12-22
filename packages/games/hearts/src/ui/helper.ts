import type { GameHelper } from '@jackdaw/ui';
import type { Table, View } from '../rules';

const SUITS: Record<string, string> = { c: 'clubs', d: 'diamonds', h: 'hearts', s: 'spades' };

export const helper: GameHelper = {
  goal: 'Finish with the fewest points. Every heart is 1 point, and the queen of spades is 13.',
  steps: [
    { text: 'These are your cards. Most deals start with everyone passing three of theirs on.' },
    {
      text: 'Each turn, everyone plays one card. If you have the suit that was led, you must play it.',
    },
    { text: 'The highest card in that suit takes all the cards, and any points in them.' },
    { text: 'No card in that suit? Play anything. It’s a good time to get rid of hearts.' },
  ],
  now(view: View, me: string, table: Table) {
    if (table.done || table.collecting) return null;
    if (!table.turn)
      return table.waiting.includes(me)
        ? `Pick three cards to pass ${table.direction}. High cards and the queen of spades are good to lose.`
        : 'Your three cards are chosen. Waiting for the others.';
    if (table.turn !== me) return null;
    const led = table.trick[0]?.card;
    if (!led)
      return view.legal.length === 1 && view.legal[0] === '2c'
        ? 'You start the game with the 2 of clubs.'
        : table.broken
          ? 'You lead. A low card is safest.'
          : 'You lead. Play a low card. Hearts can’t be led yet.';
    const suit = led.at(-1)!;
    return view.hand.some((c) => c.at(-1) === suit)
      ? `Play one of your ${SUITS[suit]}. The highest one takes the cards.`
      : `You have no ${SUITS[suit]}, so play anything. Get rid of points if you can.`;
  },
};
