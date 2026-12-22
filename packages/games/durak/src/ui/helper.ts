import type { GameHelper } from '@jackdaw/ui';
import type { durak } from '../rules';

type View = ReturnType<typeof durak.getPlayerView>;
type Table = ReturnType<typeof durak.getTableView>;
export const helper: GameHelper = {
  goal: 'Get rid of your cards so you are not the last player holding any.',
  steps: [
    {
      text: 'The face-up card sets trump, the symbol that beats all other symbols.',
      at: '.dpet-trump',
    },
    {
      text: 'Start an attack with one card. To defend, cover it with a higher card of the same symbol or use trump against a different symbol.',
    },
    {
      text: 'If you cannot beat the attack, take the cards. Other players can add cards matching a number or letter already on the table.',
    },
    {
      text: 'Players refill to six while cards remain in the pile. Once it runs out, aim to empty your hand.',
    },
  ],
  now(v: View, me: string, table: Table) {
    if (!table.waiting.includes(me)) return null;
    if (table.defending) {
      if (v.moves.some((m) => m.type === 'transfer'))
        return 'You can pass the attack to the next player with a matching number or letter.';
      return v.moves.some((m) => m.type === 'cover')
        ? 'Cover an attack with a card that beats it. Save trump if you can.'
        : 'Take the cards. You have no way to beat the remaining attack.';
    }
    if (!table.pairs.length)
      return 'Choose a card to attack. Start low so you can save stronger cards for defense.';
    return v.moves.some((m) => m.type === 'play')
      ? 'Add a matching number or letter, or pass to save your cards.'
      : 'Pass. None of your cards match a number or letter on the table.';
  },
};
