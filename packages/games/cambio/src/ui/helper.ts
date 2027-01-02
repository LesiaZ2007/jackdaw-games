import type { GameHelper } from '@jackdaw/ui';
import type { cambio } from '../rules';

type View = ReturnType<typeof cambio.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Finish with the lowest total score across all rounds.',
  steps: [
    {
      text: 'These four cards count toward your score. If you get a peek, remember where the low cards are.',
      at: '.cmb-mine',
    },
    {
      text: 'Draw from the face-down pile or take the top face-up card. A face-up card must replace one of yours.',
    },
    {
      text: 'You can keep a card you drew or throw it away. Some cards let you look at or swap cards when you throw them away.',
    },
    {
      text: 'If you have the same number or face card as the top of the pile, tap it and throw it, even when it isn’t your turn. That leaves you one card fewer.',
    },
    {
      text: 'Call Cambio when you think your cards add up to the least. Everyone else gets one more turn.',
    },
  ],
  now(v: View, me: string) {
    if (v.phase === 'peek')
      return v.ready.includes(me)
        ? null
        : 'Remember the cards you can see and their positions, then mark yourself ready.';
    if (v.phase !== 'play' || v.toAct !== me) return null;
    if (v.step === 'king' && v.look?.mySlot === null)
      return 'This is their card. Tap one of yours to swap if theirs is lower, or don’t swap.';
    if (v.step === 'king')
      return 'Compare the two cards. Swap if it lowers your total, or leave them in place.';
    if (v.step === 'power') {
      switch (v.power?.kind) {
        case 'peek':
          return 'Look at one of your cards. Pick a spot you are unsure about.';
        case 'spy':
          return 'Look at another player’s card. Remember its position for a later swap.';
        case 'king':
          return 'Pick one of yours and one of theirs. You can look at both before deciding to swap.';
        case 'swap':
          if (v.house.lookFirst)
            return 'Look at another player’s card. Then you can swap it with one of yours.';
          return 'Trade one of your cards for one of theirs without looking. Try to give away a high one.';
        default:
          return 'Trade one of your cards for one of theirs without looking. Try to give away a high one.';
      }
    }
    if (v.step === 'held')
      return v.holding?.from === 'discard'
        ? 'Replace one of your cards. Choose a high one if you remember where it is.'
        : 'Replace a higher card if you can, or throw away your draw.';
    return !v.caller && v.turns > 0
      ? 'Take a card or call Cambio. Call only if you think your total is lowest.'
      : 'Take a card. Look for a low value to replace a high one.';
  },
};
