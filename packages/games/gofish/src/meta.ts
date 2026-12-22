import type { GameMeta } from '@jackdaw/engine';

export const meta: GameMeta = {
  id: 'gofish',
  name: 'Go Fish',
  tagline: 'Ask a neighbor for a match, or cast into the pond.',
  minPlayers: 2,
  maxPlayers: 6,
  category: 'card',
  minutes: [5, 15],
  complexity: 1,
};
