import type { GameMeta } from '@jackdaw/engine';

export const meta: GameMeta = {
  id: 'sudoku',
  name: 'Sudoku',
  tagline: 'The same grid for everyone. First across the bridge wins.',
  minPlayers: 1,
  maxPlayers: 10,
  category: 'mini',
  minutes: [3, 20],
  complexity: 2,
};
