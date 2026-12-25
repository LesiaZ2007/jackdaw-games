import type { GameHelper } from '@jackdaw/ui';
import type { scarecrow } from '../rules';

type View = ReturnType<typeof scarecrow.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Score the most points by finding hidden phrases before seven wrong guesses.',
  steps: [
    {
      text: 'If it is your turn to write a phrase, choose something the others have a chance of guessing.',
    },
    {
      text: 'Pick a letter. Every copy in the phrase appears at once, so use the spaces to spot word patterns.',
      at: '.scw-keys',
    },
    {
      text: 'A wrong guess brings a crow. Find the phrase before the seventh crow to earn a point for each empty spot on the fence.',
    },
  ],
  now(v: View, me: string) {
    if (v.run.over || !v.run.players.includes(me)) return null;
    if (v.setting?.stage === 'write')
      return v.setting.setter === me
        ? 'Choose a phrase. Give a clue about its topic without giving the words away.'
        : null;
    if (v.swap?.stage === 'write')
      return v.swap.ready.includes(me)
        ? null
        : 'Write a phrase they could find with a crow or two. You score a point for each crow.';
    if (
      !v.phrase ||
      v.phrase.answer !== undefined ||
      v.setting?.setter === me ||
      v.setting?.out[me]
    )
      return null;
    const left = 7 - v.phrase.misses.length;
    return `${left} ${left === 1 ? 'miss' : 'misses'} left. Pick an unused letter and look at the lengths of the words.`;
  },
};
