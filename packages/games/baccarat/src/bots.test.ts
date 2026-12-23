import { createRng, type GameModule } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { baccarat } from './rules';

const game = baccarat as unknown as GameModule<unknown, unknown, unknown, unknown, unknown>;

describe('baccarat played by bots', () => {
  it.each([1, 2, 5, 10])('%i of them finish every game with whole chips', (n) => {
    for (let seed = 1; seed <= 12; seed++) {
      const rng = createRng(seed * 31 + n);
      const ids = Array.from({ length: n }, (_, i) => `b${i}`);
      const level = (['easy', 'normal', 'hard'] as const)[seed % 3]!;
      let now = 1000;
      let s = game.setup({ playerIds: ids, options: game.defaultOptions(n), rng, now });
      let steps = 0;
      while (!game.getResult(s)) {
        if (++steps > 6000) throw new Error('never ends');
        const id = game.waitingOn!(s)[0];
        const action =
          id &&
          game.bot!({
            view: game.getPlayerView(s, id),
            tableView: game.getTableView(s),
            playerId: id,
            playerIds: ids,
            level,
            rng,
            now,
          });
        if (id && action) s = game.applyAction(s, id, game.actionSchema.parse(action), rng, now);
        else {
          const t = game.nextTimer!(s)!;
          expect(t).toBeTruthy();
          now = Math.max(now, t.at);
          s = game.onTimer!(s, t.id, rng, now);
        }
        for (const c of Object.values(game.casino!.purse(s))) {
          expect(Number.isInteger(c)).toBe(true);
          expect(c).toBeGreaterThanOrEqual(0);
        }
      }
      const r = game.getResult(s)!;
      expect(r.standings).toHaveLength(n);
      expect(r.recap!.length).toBeGreaterThan(0);
    }
  });
});
