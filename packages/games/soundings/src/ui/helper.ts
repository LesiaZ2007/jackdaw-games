import type { GameHelper } from '@jackdaw/ui';
import type { soundings } from '../rules';

type View = ReturnType<typeof soundings.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Open every safe square and score as many points as possible by avoiding mines.',
  steps: [
    {
      text: 'Start at the open area. A number counts all mines touching that square, even at the corners.',
    },
    {
      text: 'Tap to open a square. Hold or right-click to flag a suspected mine without opening it.',
    },
    {
      text: 'When the flags around a number match it, tap the number to open the rest. Check the flags first.',
    },
    { text: 'Each mine you hit costs a life. The third hit ends the board.', at: '.snd-lives' },
  ],
  now(v: View, me: string) {
    if (v.run.over || !v.chart || !v.run.players.includes(me)) return null;
    return v.chart.hits.length === 2
      ? 'Last life. Check the flags against nearby numbers before opening more squares.'
      : 'Compare two nearby numbers before opening a square. Count diagonal neighbors too.';
  },
};
