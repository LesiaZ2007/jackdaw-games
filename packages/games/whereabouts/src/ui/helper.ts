import type { GameHelper } from '@jackdaw/ui';
import type { whereabouts } from '../rules';

type View = ReturnType<typeof whereabouts.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Score the most points by placing your pins close to the places named on the map.',
  steps: [
    {
      text: 'Read the place name and think about which part of the world it belongs in.',
      at: '.wha-ask',
    },
    {
      text: 'Drag the map to move around and pinch to zoom. Tap to place your pin and tap again to adjust it.',
    },
    { text: 'Press Pin it here to confirm. If time runs out, the game uses the pin you placed.' },
  ],
  now(v: View, me: string) {
    if (v.phase !== 'ask' || !v.players.includes(me) || v.pinned.includes(me)) return null;
    return 'Place a pin before time runs out. Start with the region, then zoom in to refine your guess.';
  },
};
