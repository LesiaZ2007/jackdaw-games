import type { GameMeta } from '@jackdaw/engine';

export const meta: GameMeta = {
  id: 'fours',
  name: 'Four of a Kind',
  tagline: 'Plays like Connections: sort sixteen words into four groups.',
  minPlayers: 1,
  maxPlayers: 15,
  category: 'word',
  minutes: [3, 20],
  complexity: 1,
};
