import type { GameMeta } from '@jackdaw/engine';

export const meta: GameMeta = {
  id: 'stars',
  name: 'Chinese Checkers',
  tagline: 'Hop your ten stones across the inlaid star.',
  minPlayers: 2,
  maxPlayers: 6,
  category: 'board',
  minutes: [10, 20],
  complexity: 1,
};
