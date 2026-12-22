import type { GameHelper } from '@jackdaw/ui';
import type { dominoes } from '../rules';
import { canPlay } from '../tiles';
type View = ReturnType<typeof dominoes.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Reach the target score first by playing tiles and leaving your opponents holding dots.',
  steps: [
    {
      text: 'Each half of a tile shows a number of dots. A blank counts as zero.',
      at: '.dmcrt-rack',
    },
    { text: 'After the first tile, put a matching number against either open end of the line.' },
    { text: 'If nothing fits, draw when allowed. Otherwise the game skips you.' },
    {
      text: 'Empty your hand to score from the dots left behind. If play stops, fewer dots are better.',
    },
  ],
  now(v: View, me: string) {
    if (v.turn !== me || v.pauseUntil || v.done) return null;
    if (!v.line.length)
      return 'Start the line with a tile. Try a number that appears on several of your tiles.';
    if (!canPlay(v.line, v.mine))
      return 'Draw from the pile. You need a tile that matches one of the two ends.';
    return v.options.rules === 'fives'
      ? 'Match an end. Try to make the open ends add up to a multiple of five for points.'
      : 'Match either end. Try to use a tile with lots of dots while you can.';
  },
};
