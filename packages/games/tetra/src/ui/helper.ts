import type { GameHelper } from '@jackdaw/ui';
import type { TetraPlayerView } from '../rules';

export const helper: GameHelper = {
  goal: 'Fill whole rows with the falling glass to clear them, and never let it reach the top.',
  steps: [
    {
      text: 'Drag on the window to slide the glass, tap a side to turn it, and flick down to drop it. The buttons and a keyboard work too.',
      at: '.ttr-mine',
    },
    {
      text: 'These come next, in this order. Everyone gets the same glass.',
      at: '.ttr-next',
    },
    {
      text: 'Hold keeps one piece back for later. Swap it in once per piece.',
      at: '.ttr-hold',
    },
    {
      text: 'In Versus, clearing two rows or more throws rubble at someone else. Red blocks beside your window are rubble coming to you: clear rows to stop it.',
    },
  ],
  now(v: TetraPlayerView, me: string) {
    const mine = v.boards.find((b) => b.id === me);
    if (!mine || v.phase !== 'play') return null;
    if (mine.done) return null;
    if (mine.owing > 0)
      return `${mine.owing} ${mine.owing === 1 ? 'row' : 'rows'} of rubble coming. Clear rows now to stop it.`;
    if (v.mode === 'sprint') return 'Clear forty rows as fast as you can.';
    if (v.mode === 'blitz') return 'Score all you can before the clock runs out.';
    return 'Clear two rows or more at once to throw rubble.';
  },
};
