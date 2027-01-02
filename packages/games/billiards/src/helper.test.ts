import { createRng } from '@jackdaw/engine';
import { expect, it } from 'vitest';
import { billiards as game, shooterOf, type BilliardsOptions } from './rules';
import { helper } from './ui/helper';

it('guides the shooter through every game and stays quiet for the others', () => {
  for (const mode of ['Eight-ball', 'Nine-ball', 'Cutthroat'] as BilliardsOptions['mode'][]) {
    const playerIds = ['a', 'b', 'c'];
    const rng = createRng(7);
    const options = { ...game.defaultOptions(3), mode };
    let now = 1000;
    let s = game.setup({ playerIds, rng, now, options });
    for (let i = 0; i < 12 && s.phase === 'play'; i++) {
      const up = shooterOf(s);
      for (const id of playerIds) {
        const line = helper.now!(s, id, s);
        if (id === up) {
          expect(line).toMatch(/^.{1,140}$/);
          expect(line).not.toMatch(/[;—!]/);
        } else expect(line).toBeNull();
      }
      now += 30_000;
      const move = game.bot!({
        view: s,
        tableView: s,
        playerId: up,
        level: 'normal',
        rng,
        now,
      } as never);
      s = game.applyAction(s, up, game.actionSchema.parse(move) as never, rng, now);
    }
  }
});

it('allows any ball during practice', () => {
  const s = game.setup({
    playerIds: ['a'],
    options: game.defaultOptions(1),
    rng: createRng(7),
    now: 0,
  });
  expect(helper.now!({ ...s, hand: 'none', rackShot: 1 }, 'a', s)).toMatch(/any ball/);
});
