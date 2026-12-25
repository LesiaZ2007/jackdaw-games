import { createRng, GameError } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { betPayout, HOUSE_LOAN, pocketColor, roulette, START_CHIPS, WHEEL_ORDER } from './rules';
import { helper } from './ui/helper';

describe('Roulette rules', () => {
  it('uses authentic 37-pocket European single-zero order and colors', () => {
    expect(WHEEL_ORDER.length).toBe(37);
    expect(new Set(WHEEL_ORDER).size).toBe(37);
    expect(WHEEL_ORDER[0]).toBe(0);
    expect(pocketColor(0)).toBe('green');
    expect(WHEEL_ORDER.filter((n) => pocketColor(n) === 'red').length).toBe(18);
    expect(WHEEL_ORDER.filter((n) => pocketColor(n) === 'black').length).toBe(18);
  });

  it('pays straight (35:1), dozen/column (2:1), and even chances (1:1) properly', () => {
    expect(betPayout('n17', 5, 17)).toBe(180);
    expect(betPayout('n17', 5, 0)).toBe(0);
    expect(betPayout('d1', 10, 12)).toBe(30);
    expect(betPayout('d1', 10, 13)).toBe(0);
    expect(betPayout('c2', 10, 5)).toBe(30);
    expect(betPayout('c2', 10, 6)).toBe(0);
    expect(betPayout('red', 10, 32)).toBe(20);
    expect(betPayout('red', 10, 0)).toBe(0);
    expect(betPayout('black', 10, 15)).toBe(20);
    expect(betPayout('odd', 10, 7)).toBe(20);
    expect(betPayout('even', 10, 8)).toBe(20);
    expect(betPayout('low', 10, 18)).toBe(20);
    expect(betPayout('high', 10, 19)).toBe(20);
  });

  it('validates bet totals, shows placed bets to the table and never leaks the outcome before closing', () => {
    const rng = createRng(42);
    let s = roulette.setup({
      playerIds: ['wren', 'rook'],
      options: { spins: '5', betTime: 'off' },
      rng,
      now: 1000,
    });

    // Over-betting is rejected.
    expect(() =>
      roulette.applyAction(
        s,
        'wren',
        { type: 'bet', spin: 1, bets: [{ spot: 'red', chips: START_CHIPS + 1 }] },
        rng,
        1100,
      ),
    ).toThrow(GameError);

    // Wren places a valid bet while Rook has not bet yet.
    s = roulette.applyAction(
      s,
      'wren',
      { type: 'bet', spin: 1, bets: [{ spot: 'n7', chips: 25 }] },
      rng,
      1200,
    );
    expect(s.phase).toBe('bet');
    expect(s.lastOutcome).toBeNull();
    expect(s.wheelHistory.length).toBe(0);

    const tv = roulette.getTableView(s);
    const rookView = roulette.getPlayerView(s, 'rook');
    const wrenView = roulette.getPlayerView(s, 'wren');

    expect(tv.lastOutcome).toBeNull();
    expect('currentBets' in tv).toBe(false);
    // Chips on the table are there for everyone to see, but only once they're placed.
    expect(tv.placed).toEqual({ wren: [{ spot: 'n7', chips: 25 }] });
    expect(rookView.placed).toEqual(tv.placed);
    expect(rookView.myBets).toBeNull();
    expect(wrenView.myBets).toEqual([{ spot: 'n7', chips: 25 }]);
  });

  it('grants a one-time 10-chip house loan when busting, then marks watching', () => {
    const rng = createRng(3);
    let s = roulette.setup({
      playerIds: ['wren'],
      options: { spins: '5', betTime: 'off' },
      rng,
      now: 1000,
    });

    // Keep betting all chips on a single wrong number until busting twice.
    for (let spin = 1; spin <= 5 && s.phase !== 'over'; spin++) {
      const stake = s.chips.wren!;
      const pick = 'n0'; // pick zero; unlikely to hit repeatedly
      s = roulette.applyAction(
        s,
        'wren',
        { type: 'bet', spin, bets: [{ spot: pick, chips: stake }] },
        rng,
        1000 + spin * 100,
      );
      if (s.lastOutcome!.pocket !== 0 && !s.out.wren) {
        if (s.phase === 'result') {
          expect(s.loaned.wren).toBe(true);
          expect(s.chips.wren).toBe(HOUSE_LOAN);
          s = roulette.applyAction(s, 'wren', { type: 'next', spin }, rng, 2000 + spin * 100);
        }
      } else if (s.lastOutcome!.pocket !== 0 && s.out.wren) {
        expect(s.chips.wren).toBe(0);
        break;
      } else if (s.phase === 'result') {
        s = roulette.applyAction(s, 'wren', { type: 'next', spin }, rng, 2000 + spin * 100);
      }
    }
    expect(s.loaned.wren).toBe(true);
  });

  it('plays a complete all-bot 4-player game and validates helper lines', () => {
    const rng = createRng(99);
    const ids = ['wren', 'rook', 'magpie', 'finch'];
    let s = roulette.setup({
      playerIds: ids,
      options: { spins: '5', betTime: 'off' },
      rng,
      now: 1000,
    });

    const openHint = helper.now!(
      roulette.getPlayerView(s, 'wren'),
      'wren',
      roulette.getTableView(s),
    );
    expect(openHint).toBeTruthy();
    expect(openHint!.length).toBeLessThanOrEqual(100);

    let guard = 0;
    while (s.phase !== 'over' && guard++ < 200) {
      if (s.phase === 'result') {
        // Every result, the last one too, stays up until its timer clears it.
        const timer = roulette.nextTimer!(s)!;
        expect(roulette.onTimer!(s, timer.id, rng, timer.at - 1)).toBe(s);
        s = roulette.onTimer!(s, timer.id, rng, timer.at);
        continue;
      }
      const wait = roulette.waitingOn!(s);
      expect(wait.length).toBeGreaterThan(0);
      const pid = wait[0]!;
      const move = roulette.bot!({
        playerId: pid,
        playerIds: ids,
        view: roulette.getPlayerView(s, pid),
        tableView: roulette.getTableView(s),
        rng,
        now: 1000 + guard * 500,
        level: 'normal',
      });
      expect(move).not.toBeNull();
      s = roulette.applyAction(s, pid, move!, rng, 1000 + guard * 500);
    }

    expect(s.phase).toBe('over');
    expect(s.settledCount).toBe(5);
    const res = roulette.getResult(s);
    expect(res).not.toBeNull();
    expect(res!.winners.length).toBeGreaterThanOrEqual(1);
    expect(res!.story?.charts?.length).toBe(1);
  });
});
