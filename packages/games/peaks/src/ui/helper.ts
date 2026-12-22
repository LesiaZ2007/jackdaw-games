import type { GameHelper } from '@jackdaw/ui';
import type { peaks } from '../rules';

type View = ReturnType<typeof peaks.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Score as many points as possible by clearing the mountains before daylight runs out.',
  steps: [
    {
      text: 'Look at the card in the sun. Take an uncovered card one value higher or lower. An ace sits next to both a king and a two.',
      at: '.tpk-sun',
    },
    {
      text: 'Your pick becomes the new card in the sun. Keep taking cards without a break to earn more points per card.',
    },
    {
      text: 'If nothing fits, spend an hour to turn up a new card. That ends your scoring streak.',
      at: '.tpk-hours',
    },
  ],
  now(v: View, me: string) {
    if (v.run.over || !v.day || !v.run.players.includes(me)) return null;
    const hours = v.day.hours - 1 - v.day.moves.filter((m) => m === -1).length;
    return hours
      ? `${hours} ${hours === 1 ? 'hour' : 'hours'} left. Look for an uncovered card one higher or lower before spending an hour.`
      : 'Last light. Try to uncover more cards with each pick.';
  },
};
