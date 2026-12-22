import type { GameMeta } from '@jackdaw/engine';

export const meta: GameMeta = {
  id: 'inkling',
  name: 'Inkling',
  tagline: 'Plays like Wordle: find the word in six guesses.',
  minPlayers: 1,
  maxPlayers: 15,
  category: 'word',
  minutes: [2, 20],
  complexity: 1,
};
