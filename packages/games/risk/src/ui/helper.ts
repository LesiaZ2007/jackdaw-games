import type { GameHelper } from '@jackdaw/ui';
import type { risk } from '../rules';

type View = ReturnType<typeof risk.getPlayerView>;
type Table = ReturnType<typeof risk.getTableView>;
export const helper: GameHelper = {
  goal: 'Complete your secret mission or take every territory, depending on the chosen goal.',
  steps: [
    {
      text: 'Check for a mission and read it privately. Your color marks the territories you control.',
      at: '.rk-tools',
    },
    {
      text: 'Place new armies on land you own. Trade matching sets of cards for more armies when available.',
    },
    {
      text: 'Attack a neighboring territory from one with spare armies. Dice decide each battle, and the defender wins ties.',
    },
    {
      text: 'Move armies into land you take. To finish, you can shift armies once between territories connected through your land.',
    },
  ],
  now(v: View, me: string, table: Table) {
    if (table.phase === 'over' || !table.seats.includes(me)) return null;
    if (table.phase === 'draft')
      return table.draftDone.includes(me)
        ? null
        : 'Place your starting armies and confirm. Focus on a few borders.';
    if (table.turn !== me) return null;
    switch (table.phase) {
      case 'reinforce':
        return v.hand.length >= 5
          ? 'Trade a set of cards for armies before placing them. Look for three alike or one of each.'
          : 'Place new armies on your land. Strengthen a border before attacking.';
      case 'attack':
        return 'Attack a neighbor if you have spare armies, or stop to protect what you hold.';
      case 'occupy':
        return 'Choose how many armies to move in. Check both borders before you confirm.';
      case 'fortify':
        return 'Move spare armies along connected land if needed, or end your turn.';
    }
  },
};
