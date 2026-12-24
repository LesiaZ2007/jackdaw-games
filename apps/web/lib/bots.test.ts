import { createRng } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { games } from './registry';

/** Races where each bot keeps its own, slower clock inside `bot`, so it is only asked often. */
const OWN_CLOCK = ['fandango', 'kings', 'zap', 'solitaire'];

describe('Bots take a moment before they move', () => {
  const turns = Object.values(games).filter(
    (g) => g.bot && !g.realTime && !OWN_CLOCK.includes(g.meta.id),
  );
  it.each(turns.map((g) => [g.meta.id, g] as const))('%s', (_, g) => {
    const n = g.meta.minPlayers;
    const options = g.defaultOptions(n);
    const playerIds = ['wren', 'rook', 'magpie', 'robin', 'finch', 'heron'].slice(0, n);
    const state = g.setup({ playerIds, options, rng: createRng(7), now: 1000 });
    const pace = typeof g.botDelayMs === 'function' ? g.botDelayMs(state) : g.botDelayMs;
    // A move takes at least 0.8 of this. Undefined means the platform's two seconds.
    expect(pace ?? 2000).toBeGreaterThanOrEqual(1200);
  });
});
