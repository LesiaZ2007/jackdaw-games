import type { GameHelper } from '@jackdaw/ui';
import type { fictionary } from '../rules';

type View = ReturnType<typeof fictionary.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Score the most points by spotting the truth and fooling others with made-up answers.',
  steps: [
    {
      text: 'When the game offers a choice, pick a topic for everyone. Read the sentence and find the blank.',
      at: '.fic-title',
    },
    {
      text: 'Write a believable wrong answer that fits the blank. Other players will see it mixed in with the truth.',
    },
    {
      text: 'Read the list and pick the answer you think is true. You score when someone picks your invention.',
    },
  ],
  now(v: View, me: string) {
    if (!v.players.includes(me)) return null;
    if (v.phase === 'choose' && v.play.chooser === me)
      return 'Pick a topic. Try one you know enough about to invent a convincing answer.';
    if (v.phase === 'write' && !v.myLie)
      return 'Fill the blank with a made-up answer. Read the whole sentence to check that it fits.';
    if (v.phase === 'pick' && !v.myPick)
      return 'Choose the true answer. Read each one in the sentence before picking.';
    return null;
  },
};
