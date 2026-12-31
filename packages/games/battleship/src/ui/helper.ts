import type { GameHelper } from '@jackdaw/ui';
import type { battleship } from '../rules';

type View = ReturnType<typeof battleship.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Sink all five enemy ships before you lose your own.',
  steps: [
    {
      text: 'Tap or drag to set your ships on your sea, across or down. Unless the host lets ships touch, leave water between them, even at the corners.',
      at: '.bs-ships',
    },
    {
      text: 'Confirm your layout. When both sides are ready, one player gets picked to fire first.',
    },
    {
      text: 'Choose unmarked squares on the enemy board. After a hit, try the squares just above, below or beside it.',
    },
    { text: 'Hit every square of a ship to sink it.' },
  ],
  now(v: View, me: string) {
    if (v.phase === 'place' && !v.ready)
      return v.touching
        ? 'Place all five ships and confirm. They can lie side by side.'
        : 'Place all five ships and confirm. Check that no corners touch.';
    if (v.phase !== 'fire' || v.toAct !== me) return null;
    return v.salvo > 1
      ? `Choose ${v.salvo} targets. Try nearby squares to finish a damaged ship.`
      : 'Fire at an unmarked square. Spread shots out until you find a ship.';
  },
};
