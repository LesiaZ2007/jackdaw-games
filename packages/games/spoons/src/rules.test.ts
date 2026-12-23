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
      // In a race a bot first waits out a person's reaction time.
      if (!move && s.phase === 'grab' && now - s.grabStartedAt! < 1300) continue;
      expect(move).not.toBeNull();
      s = spoons.applyAction(s, pid, move!, rng, now);
    }

    expect(s.phase).toBe('over');
    const res = spoons.getResult(s);
    expect(res).not.toBeNull();
    expect(res!.winners.length).toBe(1);
  });

  const quads = (letters: '3' | '5' = '3') => {
    const rng = createRng(5);
    const s = spoons.setup({
      playerIds: ['wren', 'rook', 'magpie'],
      options: { beatSec: '8', letters },
      rng,
      now: 1000,
    });
    const hands = {
      wren: ['9c', '9d', '9h', '9s'],
      rook: ['2c', '3d', '4h', '5s'],
      magpie: ['2d', '3c', '4s', '5h'],
    };
    return { rng, s: { ...s, hands } as SpoonsState };
  };
  const grab = { type: 'grab', round: 1, beat: 1, spoonIndex: 0 } as const;

  it('charges one letter for a false grab, however often the tap is sent', () => {
    const { rng, s } = quads();
    const once = spoons.applyAction(s, 'rook', grab, rng, 1500);
    expect(() => spoons.applyAction(once, 'rook', grab, rng, 1501)).toThrow(GameError);
    expect(once.letters.rook).toBe(1);
  });

  it('gives no lucky win to a tap from before the race was seen', () => {
    const { rng, s } = quads();
    const race = spoons.applyAction(s, 'wren', grab, rng, 1500);
    expect(() => spoons.applyAction(race, 'rook', grab, rng, 1510)).toThrow(GameError);
    const seen = spoons.applyAction(race, 'rook', { ...grab, reactionMs: 400 }, rng, 2500);
    expect(seen.grabs.at(-1)).toMatchObject({ playerId: 'rook', reactionMs: 400 });
  });

  it('saves nothing until a round or a false grab has counted', () => {
    const { rng, s } = quads();
    const race = spoons.applyAction(s, 'wren', grab, rng, 1500);
    expect(spoons.partialResult!(race)).toBeNull();
    expect(spoons.partialResult!(spoons.applyAction(s, 'rook', grab, rng, 1500))).not.toBeNull();
  });

  it('never credits a fast hand that came away without a spoon', () => {
    const { rng, s } = quads();
    let r = spoons.applyAction(s, 'wren', grab, rng, 1500);
    r = spoons.applyAction(r, 'rook', { ...grab, reactionMs: 300 }, rng, 2500);
    r = spoons.applyAction(r, 'magpie', { ...grab, reactionMs: 500 }, rng, 2600);
    expect(r.fastestGrab).toEqual({ rook: 300 });
  });

  it('gives bots a reaction time a person could have', () => {
    const { rng, s } = quads();
    const race = spoons.applyAction(s, 'wren', grab, rng, 1500);
    const ask = (level: 'easy' | 'normal' | 'hard', now: number) =>
      spoons.bot!({
        playerId: 'rook',
        playerIds: race.ids,
        view: spoons.getPlayerView(race, 'rook'),
        tableView: spoons.getTableView(race),
        rng,
        now,
        level,
      });
    expect(ask('hard', 1700)).toBeNull();
    for (const [level, fastest] of [
      ['hard', 260],
      ['normal', 480],
      ['easy', 900],
    ] as const) {
      const move = ask(level, 3800)!;
      const after = spoons.applyAction(race, 'rook', move, rng, 3800);
      expect(after.grabs.at(-1)!.reactionMs).toBeGreaterThanOrEqual(fastest);
    }
  });
});
