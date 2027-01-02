import { createRng, type BotLevel } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { actionSchema, billiards, shooterOf, type BilliardsOptions } from './rules';

describe('bots', () => {
  const run = (
    mode: BilliardsOptions['mode'],
    n: number,
    level: BotLevel,
    seed: number,
    racks: BilliardsOptions['racks'] = '1',
  ) => {
    const ids = ['wren', 'rook', 'finch', 'heron', 'robin', 'magpie'].slice(0, n);
    const rng = createRng(seed);
    let now = 1000;
    let slow = 0;
    let s = billiards.setup({
      playerIds: ids,
      options: { mode, racks, guide: 'Medium', clock: 'Off' },
      rng,
      now,
    });
    for (let i = 0; i < 1200; i++) {
      const r = billiards.getResult(s);
      if (r) {
        const p = Object.values(s.stats);
        const sum = (k: 'shots' | 'pots' | 'fouls') => p.reduce((a, x) => a + x[k], 0);
        return { r, s, slow, rate: sum('pots') / sum('shots'), fouls: sum('fouls') / sum('shots') };
      }
      const t = billiards.nextTimer!(s);
      if (t) {
        now = t.at;
        s = billiards.onTimer!(s, t.id, rng, now);
        continue;
      }
      const id = shooterOf(s);
      const t0 = performance.now();
      const a = billiards.bot!({
        playerId: id,
        playerIds: ids,
        view: billiards.getPlayerView(s, id),
        tableView: billiards.getTableView(s),
        rng,
        now,
        level,
      });
      slow = Math.max(slow, performance.now() - t0);
      s = billiards.applyAction(s, id, actionSchema.parse(a), rng, (now += 9000));
    }
    throw new Error(`${mode} with ${n} at ${level} never finished`);
  };

  it.each([
    ['Eight-ball', 2],
    ['Eight-ball', 5],
    ['Nine-ball', 4],
    ['Cutthroat', 3],
  ] as const)(
    'finish a match of %s with %i players at every level',
    (mode, n) => {
      for (const level of ['easy', 'normal', 'hard'] as const) {
        const { r, s, slow, rate, fouls } = run(mode, n, level, 11, level === 'hard' ? '2' : '1');
        expect(Math.max(...s.wins)).toBe(level === 'hard' ? 2 : 1);
        expect(r.winners.length).toBeGreaterThan(0);
        expect(r.standings).toHaveLength(n);
        console.info(mode, level, {
          shots: s.shot,
          rate: rate.toFixed(2),
          fouls: fouls.toFixed(2),
          slowestMs: Math.round(slow),
          kb: (JSON.stringify(s).length / 1024).toFixed(1),
        });
      }
    },
    30_000,
  );

  it.each(['Eight-ball', 'Nine-ball'] as const)(
    'clears a solo %s table from the break through results',
    (mode) => {
      const { s, r } = run(mode, 1, 'normal', 12, '3');
      const stats = s.stats[s.ids[0]!]!;
      expect(s.racks).toBe(1);
      expect(s.balls.slice(1).every((p) => p === null)).toBe(true);
      expect(stats.shots).toBe(s.shot);
      expect(stats.pots).toBe(mode === 'Nine-ball' ? 9 : 15);
      expect(r.summary).toContain(`${s.shot} shots, ${stats.fouls} foul`);
      expect(r.stats?.rows[0]?.values).toEqual([s.shot, stats.fouls, stats.pots, stats.best]);
      expect(r.winners).toEqual(s.ids);
      expect(billiards.waitingOn!(s)).toEqual([]);
    },
  );

  it('get better with their level', () => {
    const rate = (level: BotLevel) =>
      [1, 2, 3, 4].reduce((a, seed) => a + run('Eight-ball', 2, level, seed).rate, 0) / 4;
    const [easy, hard] = [rate('easy'), rate('hard')];
    expect(hard).toBeGreaterThan(easy + 0.1);
  }, 30_000);
});
