import { createRng, GameError } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { balance, HAND_SIZE, ROUND_TIMER_MS } from './rules';

describe('On Balance rules', () => {
  const ids = ['wren', 'rook', 'magpie', 'finch'];

  it('keeps hands and card ownership hidden until after the pick, including log and order', () => {
    const rng = createRng(42);
    let s = balance.setup({
      playerIds: ids,
      options: { target: '3', mode: 'judge', timer: 'off' },
      rng,
      now: 1000,
    });

    // During play phase: player view exposes only their own hand, never others.
    const wrenView = balance.getPlayerView(s, 'wren');
    const tvPlay = balance.getTableView(s);
    expect(wrenView.hand.length).toBe(HAND_SIZE);
    expect('hands' in tvPlay).toBe(false);
    expect('submissions' in tvPlay).toBe(false);
    expect('pile' in tvPlay).toBe(false);

    // Every non-judge submits a card.
    const nonJudges = ids.filter((id) => id !== s.ids[s.judgeIdx]);
    for (const id of nonJudges) {
      const cardId = s.hands[id]![0]!;
      s = balance.applyAction(s, id, { type: 'play', round: 1, cardId }, rng, 2000);
    }
    expect(s.phase).toBe('pick');

    // During pick phase: revealed pile must contain NO `by` field on any slot.
    const tvPick = balance.getTableView(s);
    expect(tvPick.revealed.length).toBe(nonJudges.length);
    for (const r of tvPick.revealed) {
      expect(r.by).toBeUndefined();
      expect(r.votes).toBeUndefined();
    }
    // Check player views also strip `by` on every revealed slot.
    for (const id of ids) {
      const pv = balance.getPlayerView(s, id);
      for (const r of pv.revealed) {
        expect(r.by).toBeUndefined();
      }
      // Log has zero entries during pick phase so nothing leaks there.
      expect(s.recap.length).toBe(0);
    }

    // Verify shuffled card order varies across seeds (not fixed by seat order).
    const orders = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const rr = createRng(seed);
      let st = balance.setup({
        playerIds: ids,
        options: { target: '3', mode: 'judge', timer: 'off' },
        rng: rr,
        now: 1000,
      });
      for (const id of ids.slice(1)) {
        st = balance.applyAction(
          st,
          id,
          { type: 'play', round: 1, cardId: st.hands[id]![0]! },
          rr,
          1500,
        );
      }
      orders.add(st.pile.map((p) => p.by).join(','));
    }
    expect(orders.size).toBeGreaterThan(1);

    // Once judge picks, owners are revealed and recap logs the winner.
    const judge = s.ids[s.judgeIdx]!;
    const resolved = balance.applyAction(s, judge, { type: 'pick', round: 1, slot: 0 }, rng, 3000);
    expect(resolved.phase).toBe('reveal');
    const tvRev = balance.getTableView(resolved);
    expect(tvRev.revealed.every((r) => typeof r.by === 'string')).toBe(true);
    expect(resolved.recap.length).toBe(1);
  });

  it('supports vote mode, blocks self-voting, and shares ties', () => {
    const rng = createRng(7);
    let s = balance.setup({
      playerIds: ['a', 'b', 'c'],
      options: { target: '3', mode: 'vote', timer: 'off' },
      rng,
      now: 1000,
    });
    for (const id of ['a', 'b', 'c']) {
      s = balance.applyAction(
        s,
        id,
        { type: 'play', round: 1, cardId: s.hands[id]![0]! },
        rng,
        2000,
      );
    }
    expect(s.phase).toBe('pick');

    // Voting for own card is refused.
    const aSlot = s.pile.findIndex((p) => p.by === 'a');
    expect(() =>
      balance.applyAction(s, 'a', { type: 'pick', round: 1, slot: aSlot }, rng, 2500),
    ).toThrow(GameError);

    // Force a 3-way tie: each votes for the next player's slot cyclically.
    const bSlot = s.pile.findIndex((p) => p.by === 'b');
    const cSlot = s.pile.findIndex((p) => p.by === 'c');
    s = balance.applyAction(s, 'a', { type: 'pick', round: 1, slot: bSlot }, rng, 2500);
    // Who a vote went to would give away whose card is whose at a table of three.
    expect(balance.getPlayerView(s, 'c').consideringSlot).toBeNull();
    s = balance.applyAction(s, 'b', { type: 'pick', round: 1, slot: cSlot }, rng, 2600);
    s = balance.applyAction(s, 'c', { type: 'pick', round: 1, slot: aSlot }, rng, 2700);

    expect(s.phase).toBe('reveal');
    expect(s.scores).toEqual({ a: 1, b: 1, c: 1 });
  });

  it('plays random card on timer expiry when 60s timer is enabled', () => {
    const rng = createRng(19);
    const s = balance.setup({
      playerIds: ids,
      options: { target: '3', mode: 'judge', timer: '60' },
      rng,
      now: 1000,
    });
    expect(balance.nextTimer!(s)).toEqual({ id: 'play:1', at: 1000 + ROUND_TIMER_MS });
    const after = balance.onTimer!(s, 'play:1', rng, 1000 + ROUND_TIMER_MS);
    expect(after.phase).toBe('pick');
    expect(after.pile.length).toBe(ids.length - 1);
  });

  it('plays a complete all-bot 5-player game to target 3', () => {
    const rng = createRng(123);
    const five = ['wren', 'rook', 'magpie', 'finch', 'heron'];
    let s = balance.setup({
      playerIds: five,
      options: { target: '3', mode: 'judge', timer: 'off' },
      rng,
      now: 1000,
    });
    let guard = 0;
    while (s.phase !== 'over' && guard++ < 400) {
      if (s.phase === 'reveal') {
        const timer = balance.nextTimer!(s)!;
        s = balance.onTimer!(s, timer.id, rng, timer.at);
        continue;
      }
      const wait = balance.waitingOn!(s);
      expect(wait.length).toBeGreaterThan(0);
      const pid = wait[0]!;
      const move = balance.bot!({
        playerId: pid,
        playerIds: five,
        view: balance.getPlayerView(s, pid),
        tableView: balance.getTableView(s),
        rng,
        now: 1000 + guard * 500,
        level: 'normal',
      });
      expect(move).not.toBeNull();
      s = balance.applyAction(s, pid, move!, rng, 1000 + guard * 500);
    }
    expect(s.phase).toBe('over');
    const res = balance.getResult(s);
    expect(res).not.toBeNull();
    expect(res!.winners.length).toBeGreaterThanOrEqual(1);
    expect(res!.story?.charts?.length).toBe(1);
  });

  it('moves on without someone who has gone, and shows no clock nobody asked for', () => {
    const rng = createRng(19);
    let s = balance.setup({
      playerIds: ids,
      options: { target: '3', mode: 'judge', timer: 'off' },
      rng,
      now: 1000,
    });
    expect(balance.getTableView(s).deadline).toBeNull();
    for (const phase of ['pick', 'reveal', 'play']) {
      const timer = balance.nextTimer!(s)!;
      s = balance.onTimer!(s, timer.id, rng, timer.at);
      expect(s.phase).toBe(phase);
    }
    expect(s.round).toBe(2);
  });

  it('never deals a card that somebody is already holding', () => {
    const rng = createRng(4);
    const ten = Array.from({ length: 10 }, (_, i) => `p${i}`);
    let s = balance.setup({
      playerIds: ten,
      options: { target: '7', mode: 'vote', timer: 'off' },
      rng,
      now: 1000,
    });
    for (let round = 0; round < 120; round++) {
      for (const _ of ['play', 'pick', 'reveal']) {
        const timer = balance.nextTimer!(s)!;
        s = balance.onTimer!(s, timer.id, rng, timer.at);
      }
      s = { ...s, scores: Object.fromEntries(ten.map((id) => [id, 0])) };
      const held = Object.values(s.hands).flat();
      expect(new Set(held).size).toBe(held.length);
    }
  });
});
