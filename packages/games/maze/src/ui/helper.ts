import type { GameHelper } from '@jackdaw/ui';
import type { maze } from '../rules';

type View = ReturnType<typeof maze.getPlayerView>;
type Table = ReturnType<typeof maze.getTableView>;
export const helper: GameHelper = {
  goal: 'Clear every maze before losing your lives alone, or earn the highest score with other players.',
  steps: [
    {
      text: 'Swipe to steer, or use the arrow keys. Choose a turn just before you reach the opening.',
    },
    {
      text: 'Follow the dots to eat them for points. Look for a way out before entering a narrow passage.',
    },
    { text: 'Watch the ghosts. Turn away early so you have room to escape.' },
  ],
  now(v: View, me: string, table: Table) {
    const player = table.players.find((p) => p.id === me);
    if (table.phase !== 'play' || !player || player.done) return null;
    if (table.mode === 'Solo')
      return v.lives === 1
        ? 'Last life. Take a route with an escape turn when a ghost approaches.'
        : 'Eat the dots to clear the maze. Check both ways before turning.';
    return table.mode === 'Race'
      ? 'Follow the dots. Finishing first earns a bonus, so try to avoid doubling back.'
      : 'Steer toward dots for points. Plan your next turn before the crossing.';
  },
};
