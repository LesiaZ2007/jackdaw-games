import type { GameHelper } from '@jackdaw/ui';
import { SETS, setOf } from '../cards';
import { rivals, type FishPlayerView } from '../rules';

export const helper: GameHelper = {
  goal: 'Win five of the nine sets with your team. A set is six cards that belong together.',
  steps: [
    {
      text: 'Each row is a set you have a card from. Solid cards are yours. Dashed ones are somewhere else.',
      at: '.fsh-tray',
    },
    {
      text: 'On your turn, pick a dashed card, then someone on the other team to ask for it.',
      at: '.fsh-rivals',
    },
    {
      text: 'If they have it, they hand it over and you ask again. If not, it’s their turn.',
      at: '.fsh-said',
    },
    { text: 'Remember who asked for what. Each ask disappears when the next one comes.' },
    {
      text: 'When your team has a whole set, declare it and say who has each card. One mistake gives it to the other team.',
      at: '.fsh-act',
    },
  ],
  now(v: FishPlayerView, me: string) {
    if (v.over || !v.hand.length) return null;
    if (v.ask?.owed)
      return v.ask.to === me
        ? 'You were asked for a card you have. Tap Give to hand it over.'
        : null;
    const whole = SETS.find((s) => s.cards.every((c) => v.hand.includes(c)));
    if (whole && (v.anyTime || v.last || v.turn === me))
      return `You have all of ${whole.name.toLowerCase()}. Declare it!`;
    if (v.last) return 'The other team is out of cards. Declare the sets that are left.';
    if (v.turn !== me) return null;
    const count = (i: number) => v.hand.filter((c) => setOf(c) === i).length;
    const best = Math.max(...v.hand.map((c) => count(setOf(c))));
    if (!rivals(v, me).length) return null;
    return best > 3
      ? 'You’re close to a whole set. Ask for one of the cards you’re missing.'
      : 'Pick a dashed card, then someone to ask. Asking shows everyone you have a card from that set.';
  },
};
