import type { GameHelper } from '@jackdaw/ui';
import type { uno } from '../rules';
import { playable } from '../rules';
type View = ReturnType<typeof uno.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Empty your hand first to win the round and score toward the target in a longer game.',
  steps: [
    {
      text: 'Match the current color, number or symbol. A Wild card lets you choose the next color.',
      at: '.uno-hand__cards',
    },
    { text: 'If nothing fits, draw. When the drawn card fits, you can play it or keep it.' },
    {
      text: 'Draw cards make the next player take extra cards. Use Wild Draw Four only when you have no card of the current color.',
    },
    {
      text: 'Say UNO as you play down to one card. If someone catches you forgetting, you draw two.',
    },
  ],
  now(v: View, me: string) {
    if (v.phase !== 'play' || !v.players.includes(me)) return null;
    if (v.uncalled === me) return 'Call UNO before someone catches you with one card.';
    if (v.uncalled)
      return 'You can catch the player who forgot to say UNO. Act before play moves on.';
    if (v.toAct !== me) return null;
    const canPlay = playable(v).length > 0;
    if (v.pending) {
      if (v.pending.wild4)
        return 'Take the cards or challenge if you think the player held the previous color.';
      return canPlay
        ? 'Play a draw card to pass the penalty on, or take the cards yourself.'
        : 'Take the extra cards. You miss this turn, so look for matches for next time.';
    }
    if (v.drawn !== null)
      return 'Play the card you drew or keep it. Check the current color before you decide.';
    if (!canPlay) return 'Draw because nothing fits. Check whether you can play the new card.';
    return v.hand.length === 2
      ? 'Say UNO as you play down to your last card.'
      : 'Match the color, number or symbol, or play a Wild. Save flexible cards if you can.';
  },
};
