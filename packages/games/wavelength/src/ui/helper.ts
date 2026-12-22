import type { GameHelper } from '@jackdaw/ui';
import type { wavelength } from '../rules';

type View = ReturnType<typeof wavelength.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Score points by placing the needle as close as possible to a hidden target.',
  steps: [
    {
      text: 'The clue giver sees the target and chooses a card with two opposite ideas, one at each end.',
      at: '.wl__head',
    },
    {
      text: 'Give an example that fits the target’s position between those ideas. Keep the position secret.',
    },
    {
      text: 'As a guesser, drag the needle to where you think the clue belongs and lock your guess.',
    },
    {
      text: 'In team play the other side may get a chance to say whether the target lies left or right of the needle.',
    },
  ],
  now(v: View, me: string) {
    const r = v.round;
    if (v.phase === 'clue' && r.psychic === me)
      return 'Choose a card and give a clue. Think how close your example is to each end.';
    if (v.phase === 'guess' && v.guessers.includes(me) && !r.locks.includes(me))
      return 'Move the needle and lock your guess. Compare the clue with both ends first.';
    if (v.phase === 'call' && v.callers.includes(me) && !r.calls[me])
      return 'Choose left or right. Would you place the clue farther toward one end than the needle is?';
    return null;
  },
};
