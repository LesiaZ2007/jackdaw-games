import type { GameMeta } from '@jackdaw/engine';

export const meta: GameMeta = {
  id: 'blackjack',
  name: 'Blackjack',
  tagline: 'Get closer to 21 than the dealer without going over.',
  minPlayers: 1,
  maxPlayers: 7,
  category: 'card',
  minutes: [5, 20],
  complexity: 1,
};
