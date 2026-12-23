import type { GameHelper } from '@jackdaw/ui';
import type { MiniGolfView } from '../rules';

export const helper: GameHelper = {
  goal: 'Sink your ball in as few strokes as you can. The lowest total after the last hole wins.',
  steps: [
    {
      text: 'Drag back from anywhere on the carpet to aim and set power, then let go to putt.',
      at: '.mgolf-carpet',
    },
    {
      text: 'Use the nudge arrows and the Putt button if you prefer tapping or a keyboard.',
      at: '.mgolf-controls',
    },
    { text: 'Other players putt at the same time. Balls never bump, so play at your own pace.' },
    { text: 'Gates and paddles never stop moving, and they knock the ball. Wait for your moment.' },
    { text: 'Water adds one penalty stroke and sends your ball back to where you putted from.' },
    { text: 'Each hole ends at 7 strokes, when everyone sinks, or 60 seconds after the first.' },
  ],
  now(view: MiniGolfView, me: string) {
    if (view.over) return null;
    const ball = view.balls[me];
    if (!ball || ball.done) return null;
    if (ball.strokes === 0) return 'Drag back to aim at the star cup, then let go to putt.';
    return `Stroke ${ball.strokes + 1} of 7. Aim toward the star cup and tap or release to putt.`;
  },
};
