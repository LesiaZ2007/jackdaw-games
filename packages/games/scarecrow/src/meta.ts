import type { GameMeta } from '@jackdaw/engine';

export const meta: GameMeta = {
  id: 'scarecrow',
  name: 'Scarecrow',
  tagline: 'Plays like Hangman: a crow lands for every wrong letter.',
  minPlayers: 1,
  maxPlayers: 15,
  category: 'word',
  minutes: [2, 20],
  complexity: 1,
};
