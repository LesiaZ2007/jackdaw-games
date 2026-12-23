import type { GameHelper } from '@jackdaw/ui';
import type { SpoonsPlayerView } from '../rules';

export const helper: GameHelper = {
  goal: 'Avoid spelling S-P-O-O-N. Match four cards of the same rank and grab a wooden spoon.',
  steps: [
    {
      text: 'Each beat, everyone picks one card to pass left at the same time. Hands move together.',
      at: '.spn-hand',
    },
    {
      text: 'Collect four cards of the same rank, such as four 7s or four kings.',
    },
    {
      text: 'When you have four of a kind, tap a carved spoon in the ring to start the grab.',
      at: '.spn-table-wrap',
    },
    {
      text: 'As soon as anyone grabs a spoon, everyone else grabs too. The slowest player gets a letter.',
    },
    {
      text: 'Grabbing early without four of a kind gives you a letter right away. Last player in wins.',
    },
  ],
  now(view: SpoonsPlayerView, me: string) {
    if (view.phase === 'over') return null;
    if (!view.aliveIds.includes(me)) return null;
    if (view.phase === 'grab') {
      if (view.grabs.some((g) => g.playerId === me)) return null;
      return 'Someone grabbed a spoon. Tap any open spoon fast.';
    }
    if (view.phase === 'roundEnd') {
      return view.aliveIds[0] === me ? 'Tap Next round when ready.' : null;
    }
    if (view.canStartGrab) {
      return 'You have four of a kind. Tap a spoon to grab it.';
    }
    if (view.myPass !== null) return null;
    return 'Pick one card to pass left before the beat ends.';
  },
};
