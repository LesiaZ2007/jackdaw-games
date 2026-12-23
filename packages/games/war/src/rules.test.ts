import { createRng, GameError } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import {
  FULL_MAX_CLASHES,
  MARCH_MS,
  QUICK_MAX_CLASHES,
  TOTAL_CARDS,
  war,
  type WarState,
} from './rules';
import { helper } from './ui/helper';

describe('War rules', () => {
  it('deals evenly and never exposes deck order in any view', () => {
    const rng = createRng(13);
    const s = war.setup({
      playerIds: ['wren', 'rook', 'magpie'],
      options: { length: 'quick' },
      rng,
      now: 1000,
    });
    const tv = war.getTableView(s);
    const pv = war.getPlayerView(s, 'wren');

    expect(tv.counts.wren! + tv.counts.rook! + tv.counts.magpie!).toBe(TOTAL_CARDS);
    expect(
      Math.max(...Object.values(tv.counts)) - Math.min(...Object.values(tv.counts)),
    ).toBeLessThanOrEqual(1);
    expect('decks' in tv).toBe(false);
    expect('decks' in pv).toBe(false);
    expect(JSON.stringify(pv)).not.toContain(s.decks.wren![0]!);
  });

  it('escalates ties into war with three face-down stakes and one deciding card', () => {
    const rng = createRng(21);
    let s = war.setup({
      playerIds: ['wren', 'rook'],
      options: { length: 'quick' },
      rng,
      now: 1000,
    });
    // Set deterministic war: both flip 9s, then 3 face-down each, then Ace vs King.
    s = {
      ...s,
      decks: {
        wren: ['9c', '2c', '3c', '4c', 'As', '5c'],
        rook: ['9d', '2d', '3d', '4d', 'Kh', '5d'],
      },
    } as WarState;

    s = war.applyAction(s, 'wren', { type: 'march', clash: 0, count: 1 }, rng, 1100);
    s = war.applyAction(s, 'rook', { type: 'march', clash: 0, count: 1 }, rng, 1200);

    expect(s.clash).toBe(1);
    expect(s.lastClash!.warDepth).toBe(1);
    expect(s.lastClash!.potSize).toBe(10); // 2 initial + 6 face-down + 2 deciding
    expect(s.lastClash!.winnerId).toBe('wren');
    expect(s.decks.wren!.length).toBe(11);
    expect(s.decks.rook!.length).toBe(1);
  });

  it('ends Quick mode after 26 clashes and respects March 5', () => {
    const rng = createRng(77);
    let s = war.setup({
      playerIds: ['wren', 'rook'],
      options: { length: 'quick' },
      rng,
      now: 1000,
    });

    const hint = helper.now!(war.getPlayerView(s, 'wren'), 'wren', war.getTableView(s));
    expect(hint).toBeTruthy();

    let guard = 0;
    while (s.phase !== 'over' && guard++ < 60) {
      const w = war.waitingOn!(s);
      const pid = w[0]!;
      s = war.applyAction(
        s,
        pid,
        { type: 'march', clash: s.clash, count: 5 },
        rng,
        1000 + guard * 200,
      );
    }
    expect(s.phase).toBe('over');
    expect(s.clash).toBeLessThanOrEqual(QUICK_MAX_CLASHES);
    const res = war.getResult(s);
    expect(res).not.toBeNull();
    expect(res!.story?.charts?.length).toBe(1);
  });

  it('caps Full mode at 300 clashes and refuses actions after game over', () => {
    const rng = createRng(88);
    let s = war.setup({
      playerIds: ['wren', 'rook', 'magpie', 'finch'],
      options: { length: 'full' },
      rng,
      now: 1000,
    });
    let guard = 0;
    while (s.phase !== 'over' && guard++ < 1500) {
      const wait = war.waitingOn!(s);
      const pid = wait[0]!;
      const move = war.bot!({
        playerId: pid,
        playerIds: s.ids,
        view: war.getPlayerView(s, pid),
        tableView: war.getTableView(s),
        rng,
        now: 1000 + guard * 100,
        level: 'normal',
      });
      s = war.applyAction(s, pid, move!, rng, 1000 + guard * 100);
    }
    expect(s.phase).toBe('over');
    expect(s.clash).toBeLessThanOrEqual(FULL_MAX_CLASHES);
    expect(() =>
      war.applyAction(s, 'wren', { type: 'march', clash: s.clash, count: 1 }, rng, 99999),
    ).toThrow(GameError);
  });

  const start = (playerIds: string[], decks: Record<string, string[]>) => {
    const rng = createRng(3);
    const s = war.setup({ playerIds, options: { length: 'quick' }, rng, now: 1000 });
    return { rng, s: { ...s, decks } as WarState };
  };

  it('marches for an army that has gone quiet, but never before someone marches', () => {
    const { rng, s: fresh } = start(['wren', 'rook'], {
      wren: ['9c', '8c', '7c'],
      rook: ['2d', '3d', '4d'],
    });
    expect(war.nextTimer!(fresh)).toBeNull();
    let s = war.applyAction(fresh, 'wren', { type: 'march', clash: 0, count: 1 }, rng, 2000);
    const timer = war.nextTimer!(s)!;
    expect(timer.at).toBe(2000 + MARCH_MS);
    expect(war.onTimer!(s, timer.id, rng, timer.at - 1)).toBe(s);
    s = war.onTimer!(s, timer.id, rng, timer.at);
    expect(s.clash).toBe(1);
    expect(war.nextTimer!(s)).toBeNull();
  });

  it('marks who was still in it when a tie broke', () => {
    const { rng, s: fresh } = start(['wren', 'rook', 'magpie'], {
      wren: ['As', '2c', '3c', '4c', '5c', '7c'],
      rook: ['Ad', '2d', '3d', '4d', '6d', '7d'],
      magpie: ['Kh', '2h', '3h'],
    });
    let s = fresh;
    for (const id of fresh.ids)
      s = war.applyAction(s, id, { type: 'march', clash: 0, count: 1 }, rng, 1100);
    expect(s.lastClash!.winnerId).toBe('rook');
    expect(s.lastClash!.deciders).toEqual(['wren', 'rook']);
  });

  it('calls it a draw, with no winners, when everyone holds the same', () => {
    const { s } = start(['wren', 'rook'], { wren: ['9c'], rook: ['2d'] });
    const result = war.getResult({ ...s, clash: 26, phase: 'over' })!;
    expect(result.winners).toEqual([]);
    expect(result.standings!.every((x) => x.outcome === 'draw')).toBe(true);
  });
});
