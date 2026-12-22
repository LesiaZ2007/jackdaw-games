import { createRng } from '@jackdaw/engine';
import { assert, expect, it } from 'vitest';
import { gameUis } from './catalog';
import { games } from './registry';

it('provides a short first-time tour and opening hints for each supported game', () => {
  for (const [id, game] of Object.entries(games)) {
    if (game.linked) continue;
    const helper = gameUis[id]?.helper;
    assert(helper, id);
    assert(helper.now, id);
    expect(helper.steps.length, id).toBeGreaterThanOrEqual(3);
    expect(helper.steps.length, id).toBeLessThanOrEqual(5);
    const check = (line: string, limit: number) => {
      expect(line.trim(), id).not.toBe('');
      expect(line.length, id).toBeLessThanOrEqual(limit);
      expect(line, id).not.toMatch(/[;—!]/);
    };
    check(helper.goal, 140);
    for (const step of helper.steps) check(step.text, 140);

    const playerIds = Array.from({ length: game.meta.minPlayers }, (_, i) => String(i));
    const state = game.setup({
      playerIds,
      options: game.defaultOptions(playerIds.length),
      rng: createRng(7),
      now: 1000,
    });
    const table = game.getTableView(state);
    for (const me of playerIds) {
      const line = helper.now(game.getPlayerView(state, me), me, table);
      if (line !== null) check(line, 100);
    }
  }
});
