import { createRng } from '@jackdaw/engine';
import { expect, it } from 'vitest';
import { risk as game } from './rules';
import { helper } from './ui/helper';
import { legalMoves } from './rules';
it('guides each active player and stays quiet for the others', () => {
  const playerIds = ['a', 'b', 'c'];
  const rng = createRng(7);
  let s = game.setup({
    playerIds,
    rng,
    now: 1000,
    options: { ...game.defaultOptions(playerIds.length), setup: 'Draft' },
  });
  function check(active: string[] = game.waitingOn!(s)) {
    for (const id of playerIds) {
      const line = helper.now!(game.getPlayerView(s, id), id, game.getTableView(s));
      if (active.includes(id)) {
        expect(line).toMatch(/^.{1,100}$/);
      } else expect(line).toBeNull();
    }
  }
  const phases = new Set<string>();
  for (let i = 0; i < 70 && s.phase !== 'over'; i++) {
    check();
    phases.add(s.phase);
    const id = game.waitingOn!(s)[0]!;
    const moves = legalMoves(s, id);
    const action = moves.find((m) => m.type === 'attack' && m.mode === 'blitz') ?? moves[0]!;
    s = game.applyAction(s, id, action, rng, 1500 + i);
    if (phases.size === 5) break;
  }
  for (const phase of ['draft', 'reinforce', 'attack', 'occupy', 'fortify'])
    expect(phases.has(phase), phase).toBe(true);
});
