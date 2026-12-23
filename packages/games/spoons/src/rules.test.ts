import { createRng, GameError } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { hasFourOfAKind, MIN_REACTION_MS, spoons, type SpoonsState } from './rules';
import { helper } from './ui/helper';

describe('Spoons rules', () => {
  const ids = ['wren', 'rook', 'magpie', 'finch'];

  it('never leaks other players hands, draw deck, discard pile, or pass picks', () => {
    const rng = createRng(17);
    let s = spoons.setup({
      playerIds: ids,
      options: { beatSec: '8', letters: '5' },
      rng,
      now: 1000,
    });

    // Wren chooses a card to pass during beat 1.
    const wrenCard = s.hands.wren![0]!;
    s = spoons.applyAction(
      s,
      'wren',
      { type: 'pass', round: 1, beat: 1, card: wrenCard },
      rng,
      1500,
    );

    const tv = spoons.getTableView(s);
    const rookView = spoons.getPlayerView(s, 'rook');
    const wrenView = spoons.getPlayerView(s, 'wren');

    expect('hands' in tv).toBe(false);
    expect('passPicks' in tv).toBe(false);
    expect('drawDeck' in tv).toBe(false);
    expect('discardPile' in tv).toBe(false);
    expect(tv.passedIds).toEqual(['wren']);
    expect(JSON.stringify(tv)).not.toContain(wrenCard);
    expect(JSON.stringify(rookView)).not.toContain(wrenCard);
    expect(rookView.myPass).toBeNull();
    expect(wrenView.myPass).toBe(wrenCard);
  });

  it('penalizes a false grab with one letter and keeps play going', () => {
    const rng = createRng(5);
    let s = spoons.setup({
      playerIds: ids,
      options: { beatSec: '8', letters: '3' },
      rng,
      now: 1000,
    });
    // Force a non-quad hand for wren.
    s = {
      ...s,
      hands: { ...s.hands, wren: ['2c', '3d', '4h', '5s'] },
    } as SpoonsState;
    expect(hasFourOfAKind(s.hands.wren!)).toBe(false);

    s = spoons.applyAction(
      s,
      'wren',
      { type: 'grab', round: 1, beat: 1, spoonIndex: 0 },
      rng,
      1500,
    );
    expect(s.phase).toBe('beat');
    expect(s.letters.wren).toBe(1);
    expect(s.falseGrabs.wren).toBe(1);
  });

  it('clamps client-reported reaction times strictly to [120ms, elapsed]', () => {
    const rng = createRng(9);
    let s = spoons.setup({
      playerIds: ['wren', 'rook', 'magpie'],
      options: { beatSec: '8', letters: '3' },
      rng,
      now: 1000,
    });
    s = {
      ...s,
      hands: { ...s.hands, wren: ['7c', '7d', '7h', '7s'] },
    } as SpoonsState;

    // Wren starts grab at t=2000.
    s = spoons.applyAction(
      s,
      'wren',
      { type: 'grab', round: 1, beat: 1, spoonIndex: 0 },
      rng,
      2000,
    );
    expect(s.phase).toBe('grab');

    // Rook claims 10 ms (too low -> clamped to 120 ms).
    s = spoons.applyAction(
      s,
      'rook',
      { type: 'grab', round: 1, beat: 1, reactionMs: 10 },
      rng,
      2500,
    );
    expect(s.grabs.find((g) => g.playerId === 'rook')!.reactionMs).toBe(MIN_REACTION_MS);

    // Magpie claims 9999 ms when only 600 ms elapsed -> clamped to 600 ms.
    s = spoons.applyAction(
      s,
      'magpie',
      { type: 'grab', round: 1, beat: 1, reactionMs: 9999 },
      rng,
      2600,
    );
    expect(s.phase).toBe('roundEnd');
    expect(s.lastOutcome!.order.find((o) => o.playerId === 'magpie')!.reactionMs).toBe(600);
    expect(s.lastOutcome!.losers).toEqual(['magpie']);
  });

  it('refuses stale pass actions and plays a complete all-bot game', () => {
    const rng = createRng(101);
    let s = spoons.setup({
      playerIds: ids,
      options: { beatSec: '8', letters: '3' },
      rng,
      now: 1000,
    });

    expect(() =>
      spoons.applyAction(
        s,
        'wren',
        { type: 'pass', round: 1, beat: 9, card: s.hands.wren![0]! },
        rng,
        1100,
      ),
    ).toThrow(GameError);

    const hint = helper.now!(spoons.getPlayerView(s, 'wren'), 'wren', spoons.getTableView(s));
    expect(hint).toBeTruthy();

    let guard = 0;
    let now = 1000;
    while (s.phase !== 'over' && guard++ < 4000) {
      now += 700;
      if (s.phase === 'roundEnd') {
        const timer = spoons.nextTimer!(s)!;
        expect(spoons.onTimer!(s, timer.id, rng, timer.at - 1)).toBe(s);
        now = timer.at;
        s = spoons.onTimer!(s, timer.id, rng, now);
        continue;
      }
      const wait = spoons.waitingOn!(s);
      expect(wait.length).toBeGreaterThan(0);
      const pid = wait[0]!;
      const move = spoons.bot!({
        playerId: pid,
        playerIds: ids,
        view: spoons.getPlayerView(s, pid),
        tableView: spoons.getTableView(s),
        rng,
        now,
        level: 'normal',
      });
      expect(move).not.toBeNull();
      s = spoons.applyAction(s, pid, move!, rng, now);
    }

    expect(s.phase).toBe('over');
    const res = spoons.getResult(s);
    expect(res).not.toBeNull();
    expect(res!.winners.length).toBe(1);
  });
});
