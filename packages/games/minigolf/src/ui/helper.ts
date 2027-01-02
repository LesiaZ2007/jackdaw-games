import type { GameHelper } from '@jackdaw/ui';
import { HOLES, strokeLimit } from '../courses';
import type { MiniGolfView } from '../rules';
export const helper: GameHelper = {
  goal: 'Sink the ball at each flag. The fewest strokes wins.',
  steps: [
    {
      text: 'Drag back anywhere to aim and set power. The faint line shows the first bounce. Let go to putt or slide back to cancel.',
      at: '.mgolf-board',
    },
    {
      text: 'Or tap the arrows, set power and press Putt. Arrow keys and Space work too.',
      at: '.mgolf-controls',
    },
    {
      text: 'Flowers slow you down. Ice slides farther. Gold arrows give a boost. Time the gates and paddles.',
    },
    {
      text: 'Aim for the arrow inside a pipe to take a shortcut. Water adds a stroke and returns you to your last spot.',
    },
    {
      text: 'The limit is seven strokes, or eight on par 5. After a person finishes, others have 60 seconds.',
    },
  ],
  now(view: MiniGolfView, me: string) {
    const ball = view.balls[me];
    if (view.over || !ball || ball.done) return null;
    const h = HOLES[view.holeOrder[view.hole] ?? 0]!;
    if (!ball.strokes) return 'Drag back to aim. Release to putt or slide back to cancel.';
    return `Stroke ${ball.strokes + 1} of ${strokeLimit(h)}. Aim for the flag.`;
  },
};
