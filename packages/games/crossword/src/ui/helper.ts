import type { GameHelper } from '@jackdaw/ui';
import type { crossword } from '../rules';

type View = ReturnType<typeof crossword.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Fill every open square correctly, working together or racing to finish first.',
  steps: [
    { text: 'Pick an open square and read the clue for the highlighted word.', at: '.cw-current' },
    { text: 'Tap the clue to switch between reading across and reading down.' },
    { text: 'Type your answer. Each letter also helps with the word that crosses it.' },
  ],
  now(v: View, me: string) {
    if (v.finishedAt !== null || !v.players.includes(me)) return null;
    const left = v.letters.filter((letter, i) => !v.blocks[i] && !letter).length;
    return left
      ? `You have ${left} empty ${left === 1 ? 'square' : 'squares'}. Try a short clue and use its letters in the crossing words.`
      : 'The grid is full. Read the crossing words again to find a letter that needs changing.';
  },
};
