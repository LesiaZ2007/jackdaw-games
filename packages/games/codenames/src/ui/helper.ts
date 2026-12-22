import type { GameHelper } from '@jackdaw/ui';
import type { codenames } from '../rules';

type View = ReturnType<typeof codenames.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Reveal every word in your team’s color first without picking the deadly word.',
  steps: [
    {
      text: 'Check whose turn it is. One player per team gives clues and can see the hidden colors.',
      at: '.cn-turn__line',
    },
    {
      text: 'Give one word that connects several of your team’s words, then say how many you mean.',
    },
    {
      text: 'As a guesser, tap a word to suggest it. A majority picks it for the team, or you can hold it down to choose it.',
    },
    {
      text: 'A wrong pick ends the turn. Picking the deadly word, called the assassin, loses the game.',
    },
  ],
  now(v: View, me: string) {
    if (v.myTeam !== v.turn) return null;
    if (v.phase === 'clue' && v.spymasters[v.turn] === me)
      return 'Give one word and a number. Check that your clue avoids the deadly word.';
    if (v.phase !== 'guess' || v.spymaster) return null;
    return v.clues.at(-1)?.guesses.length
      ? 'Suggest another word or pass if the remaining links feel weak.'
      : 'Tap a word to suggest it. Compare the clue with other words before committing.';
  },
};
