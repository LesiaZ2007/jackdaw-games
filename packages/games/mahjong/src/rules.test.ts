import { createRng, GameError } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import {
  analyzeDiscards,
  evaluateClaim,
  groupHandForDisplay,
  isWinningHand,
  shanten,
  usefulTiles,
} from './coach';
import { mahjong, type MahjongState } from './rules';
import { computePayout, MAX_POINTS, scoreWinningHand } from './scoring';
import {
  countsFromKinds,
  countsFromTiles,
  suitKind,
  tileKind,
  wildKind,
  TOTAL_TILES,
  type MeldData,
  type TileId,
  type TileKind,
} from './tiles';
import { coachLine } from './ui/coach-text';

const IDS = ['p0', 'p1', 'p2', 'p3'];

/** Convert a list of tile kinds into unique physical TileIds (using copies 0..3). */
function tilesFromKinds(kinds: readonly TileKind[], offset = 0): TileId[] {
  const used = new Map<number, number>();
  return kinds.map((k) => {
    const n = (used.get(k) ?? 0) + offset;
    used.set(k, n - offset + 1);
    return k * 4 + (n % 4);
  });
}

function makeBaseState(overrides: Partial<MahjongState> = {}): MahjongState {
  const rng = createRng(42);
  const s = mahjong.setup({
    playerIds: IDS,
    options: mahjong.defaultOptions(4),
    rng,
    now: 1000,
  });
  return { ...s, ...overrides };
}

describe('Mahjong rules & setup', () => {
  it('deals 136 unique tiles: 14 to East, 13 to others, 83 in wall', () => {
    const rng = createRng(1234);
    const s = mahjong.setup({
      playerIds: IDS,
      options: mahjong.defaultOptions(4),
      rng,
      now: 0,
    });
    expect(s.hands.p0).toHaveLength(14);
    expect(s.hands.p1).toHaveLength(13);
    expect(s.hands.p2).toHaveLength(13);
    expect(s.hands.p3).toHaveLength(13);
    const all = [
      ...s.hands.p0!,
      ...s.hands.p1!,
      ...s.hands.p2!,
      ...s.hands.p3!,
      ...s.wall.slice(s.drawIndex),
    ];
    expect(all).toHaveLength(TOTAL_TILES);
    expect(new Set(all).size).toBe(TOTAL_TILES);
    expect(mahjong.getTableView(s).wallLeft).toBe(83);
  });

  it('requires exactly 4 players', () => {
    expect(() =>
      mahjong.setup({
        playerIds: ['a', 'b', 'c'],
        options: mahjong.defaultOptions(3),
        rng: createRng(1),
        now: 0,
      }),
    ).toThrow(GameError);
  });
});

describe('Coach pure functions', () => {
  it('recognizes standard winning hand, seven pairs, and thirteen orphans', () => {
    // 1-2-3m, 4-5-6p, 7-8-9s, EEE, 22m
    const std = [
      suitKind(0, 1),
      suitKind(0, 2),
      suitKind(0, 3),
      suitKind(1, 4),
      suitKind(1, 5),
      suitKind(1, 6),
      suitKind(2, 7),
      suitKind(2, 8),
      suitKind(2, 9),
      27,
      27,
      27,
      suitKind(0, 2),
      suitKind(0, 2),
    ];
    expect(isWinningHand(countsFromKinds(std), 0)).toBe(true);
    expect(shanten(countsFromKinds(std), 0)).toBe(-1);

    // Seven pairs
    const sp = [0, 0, 2, 2, 9, 9, 12, 12, 18, 18, 27, 27, 31, 31];
    expect(isWinningHand(countsFromKinds(sp), 0)).toBe(true);
    expect(shanten(countsFromKinds(sp), 0)).toBe(-1);

    // Thirteen orphans (duplicate East = 27)
    const to = [0, 8, 9, 17, 18, 26, 27, 27, 28, 29, 30, 31, 32, 33];
    expect(isWinningHand(countsFromKinds(to), 0)).toBe(true);
    expect(shanten(countsFromKinds(to), 0)).toBe(-1);
  });

  it('computes shanten and useful tiles for a ready hand', () => {
    // Waiting on 2m or 5m: 1-2-3p, 4-5-6s, 7-8-9s, RRR, 3m-4m
    const ready = [
      suitKind(1, 1),
      suitKind(1, 2),
      suitKind(1, 3),
      suitKind(2, 4),
      suitKind(2, 5),
      suitKind(2, 6),
      suitKind(2, 7),
      suitKind(2, 8),
      suitKind(2, 9),
      31,
      31,
      31,
      suitKind(0, 3),
      suitKind(0, 4),
    ];
    // That's 14 tiles -> wait, drop one for 13-tile ready check:
    const ready13 = ready.slice(0, 13);
    // Replace with proper 13-tile tenpai waiting on 2m / 5m:
    const tenpai13 = [
      suitKind(1, 1),
      suitKind(1, 2),
      suitKind(1, 3),
      suitKind(2, 4),
      suitKind(2, 5),
      suitKind(2, 6),
      suitKind(2, 7),
      suitKind(2, 8),
      suitKind(2, 9),
      31,
      31,
      suitKind(0, 3),
      suitKind(0, 4),
    ];
    // Pair of Red dragons + 3m4m waiting needs one more tile in a set (already 3 sets + pair + partial = 13!).
    expect(shanten(countsFromKinds(tenpai13), 0)).toBe(0);
    const useful = usefulTiles(countsFromKinds(tenpai13), 0);
    const kinds = useful.map((u) => u.kind);
    expect(kinds).toContain(suitKind(0, 2));
    expect(kinds).toContain(suitKind(0, 5));
    // Verify subtracting visible copies reduces remaining count
    const vis = new Array<number>(34).fill(0);
    vis[suitKind(0, 2)] = 4;
    const usefulVis = usefulTiles(countsFromKinds(tenpai13), 0, vis);
    expect(usefulVis.map((u) => u.kind)).not.toContain(suitKind(0, 2));
    expect(usefulVis.map((u) => u.kind)).toContain(suitKind(0, 5));
    void ready13;
  });

  it('suggests dropping an isolated 9 of dots with a plain reason', () => {
    const hand = [
      suitKind(1, 1),
      suitKind(1, 2),
      suitKind(1, 3),
      suitKind(2, 4),
      suitKind(2, 5),
      suitKind(2, 6),
      suitKind(2, 7),
      suitKind(2, 8),
      suitKind(2, 9),
      31,
      31,
      suitKind(0, 3),
      suitKind(0, 4),
      suitKind(1, 9), // isolated 9 of dots
    ];
    const opts = analyzeDiscards(hand, 0);
    expect(opts[0]!.kind).toBe(suitKind(1, 9));
    expect(opts[0]!.shantenAfter).toBe(0);
    expect(opts[0]!.reason.length).toBeGreaterThan(5);
  });

  it('describes claim options and groups hand without losing tiles', () => {
    const hand = tilesFromKinds([
      suitKind(2, 4),
      suitKind(2, 5), // partial run for 6 bamboo
      suitKind(0, 1),
      suitKind(0, 2),
      suitKind(0, 3),
      31,
      31,
      31,
      suitKind(1, 7),
      suitKind(1, 8),
      27,
      29,
      30,
    ]);
    const advice = evaluateClaim(hand.map(tileKind), 0, {
      kind: 'chow',
      tileKind: suitKind(2, 6),
      chowKinds: [suitKind(2, 4), suitKind(2, 5), suitKind(2, 6)],
    });
    expect(advice.label).toContain('4-5-6 of bamboo');
    expect(advice.label).toContain('Chow');

    const grouped = groupHandForDisplay(hand);
    const flat = grouped.flatMap((g) => g.tiles).sort((a, b) => a - b);
    expect(flat).toEqual([...hand].sort((a, b) => a - b));
    expect(grouped.some((g) => g.kind === 'sets')).toBe(true);
    expect(grouped.some((g) => g.kind === 'loose')).toBe(true);
  });

  it('coachLine generates beginner-friendly guidance on own turn', () => {
    const s = makeBaseState();
    const v = mahjong.getPlayerView(s, 'p0');
    const line = coachLine(v, 'p0');
    expect(line).toBeTruthy();
    expect(typeof line).toBe('string');
  });
});

describe('Scoring (zero-sum, capped doubling)', () => {
  it('scores a plain hand (0 points) with no minimum required', () => {
    // 1-2-3m, 4-5-6p, 7-8-9s, 2-3-4s, 55m, with one exposed run so not all concealed.
    const exposed: MeldData[] = [
      {
        kind: 'chow',
        tiles: tilesFromKinds([suitKind(0, 1), suitKind(0, 2), suitKind(0, 3)]),
        kinds: [suitKind(0, 1), suitKind(0, 2), suitKind(0, 3)],
        concealed: false,
        from: 'p3',
      },
    ];
    const concealed = tilesFromKinds([
      suitKind(1, 4),
      suitKind(1, 5),
      suitKind(1, 6),
      suitKind(2, 7),
      suitKind(2, 8),
      suitKind(2, 9),
      suitKind(2, 2),
      suitKind(2, 3),
      suitKind(2, 4),
      suitKind(0, 5),
      suitKind(0, 5),
    ]);
    const scored = scoreWinningHand({
      concealedTiles: concealed,
      exposedMelds: exposed,
      seatWind: 1,
      roundWind: 0,
      selfDrawn: false,
      lastTile: false,
    });
    expect(scored.points).toBe(0);
    expect(scored.base).toBe(1);
    const deltas = computePayout(IDS, 'p0', 'p2', scored.base);
    expect(deltas.p2).toBe(-2);
    expect(deltas.p1).toBe(-1);
    expect(deltas.p3).toBe(-1);
    expect(deltas.p0).toBe(4);
    expect(Object.values(deltas).reduce((a, b) => a + b, 0)).toBe(0);
  });

  it('scores all one suit + self-drawn capped at MAX_POINTS with zero-sum self-draw payout', () => {
    const concealed = tilesFromKinds([
      suitKind(2, 1),
      suitKind(2, 1),
      suitKind(2, 1),
      suitKind(2, 2),
      suitKind(2, 3),
      suitKind(2, 4),
      suitKind(2, 5),
      suitKind(2, 6),
      suitKind(2, 7),
      suitKind(2, 8),
      suitKind(2, 8),
      suitKind(2, 8),
      suitKind(2, 9),
      suitKind(2, 9),
    ]);
    const scored = scoreWinningHand({
      concealedTiles: concealed,
      exposedMelds: [],
      seatWind: 0,
      roundWind: 0,
      selfDrawn: true,
      lastTile: true,
    });
    expect(scored.points).toBe(MAX_POINTS);
    expect(scored.capped).toBe(true);
    expect(scored.base).toBe(2 ** MAX_POINTS);
    const deltas = computePayout(IDS, 'p1', null, scored.base);
    expect(deltas.p0).toBe(-2 * scored.base);
    expect(deltas.p2).toBe(-2 * scored.base);
    expect(deltas.p3).toBe(-2 * scored.base);
    expect(deltas.p1).toBe(6 * scored.base);
    expect(Object.values(deltas).reduce((a, b) => a + b, 0)).toBe(0);
  });

  it('scores dragon three, own wind three, round wind three', () => {
    const concealed = tilesFromKinds([
      27,
      27,
      27, // East (own + round wind = +2)
      31,
      31,
      31, // Red dragon (+1)
      suitKind(0, 1),
      suitKind(0, 2),
      suitKind(0, 3),
      suitKind(1, 4),
      suitKind(1, 5),
      suitKind(1, 6),
      suitKind(2, 9),
      suitKind(2, 9),
    ]);
    const scored = scoreWinningHand({
      concealedTiles: concealed,
      exposedMelds: [],
      seatWind: 0,
      roundWind: 0,
      selfDrawn: false,
      lastTile: false,
    });
    const labels = scored.lines.map((l) => l.label);
    expect(labels).toContain('Own wind three (East)');
    expect(labels).toContain('Round wind three (East)');
    expect(labels).toContain('Dragon three (Red dragon)');
    expect(labels).toContain('All concealed');
  });
});

describe('Claims, priority, hidden info leaks & refusal', () => {
  it('skips the claim window when nobody can claim a discard', () => {
    // Give p0 an isolated 9 of bamboo that no other hand has near it.
    const tile9s = suitKind(2, 9) * 4; // copy 0
    const s = makeBaseState({
      hands: {
        p0: [...tilesFromKinds([0, 0, 1, 1, 2, 2, 9, 9, 10, 10, 11, 11, 27]), tile9s],
        p1: tilesFromKinds([3, 3, 4, 4, 12, 12, 13, 13, 28, 28, 29, 29, 30]),
        p2: tilesFromKinds([5, 5, 6, 6, 14, 14, 15, 15, 18, 18, 19, 19, 31]),
        p3: tilesFromKinds([7, 7, 8, 8, 16, 16, 17, 17, 20, 20, 21, 21, 32]),
      },
      wall: Array.from({ length: TOTAL_TILES }, (_, i) => i),
      drawIndex: 53,
      tailIndex: 135,
    });
    const next = mahjong.applyAction(
      s,
      'p0',
      { type: 'discard', seq: s.seq, tile: tile9s },
      createRng(1),
      1000,
    );
    expect(next.phase).toBe('play');
    expect(next.claim).toBeNull();
    expect(next.turnSeat).toBe(1);
    expect(next.hands.p1).toHaveLength(14);
  });

  it.each(['off', 'on'] as const)('keeps claims and hidden tiles private, wild %s', (wildTile) => {
    // Construct a state where p0 discards 2 of bamboo:
    // p1 can CHOW (has 1,3 bamboo), p2 can PUNG (has two 2 bamboo), p3 CANNOT claim.
    const discardTile = suitKind(2, 2) * 4 + 0;
    const s = makeBaseState({
      options: { ...mahjong.defaultOptions(4), wildTile },
      ...(wildTile === 'on' ? { indicator: 4 * 4 + 3, tailIndex: 134 } : {}),
      hands: {
        p0: [...tilesFromKinds([0, 0, 1, 1, 3, 3, 4, 4, 9, 9, 10, 10, 27]), discardTile],
        p1: tilesFromKinds([
          suitKind(2, 1),
          suitKind(2, 3),
          5,
          5,
          6,
          6,
          12,
          12,
          13,
          13,
          28,
          28,
          29,
        ]),
        p2: [
          suitKind(2, 2) * 4 + 1,
          suitKind(2, 2) * 4 + 2,
          ...tilesFromKinds([7, 7, 8, 8, 14, 14, 15, 15, 30, 30, 31]),
        ],
        p3: tilesFromKinds([11, 11, 16, 16, 17, 17, 22, 22, 23, 23, 32, 32, 33]),
      },
      melds: {
        p0: [
          {
            kind: 'kong-concealed',
            tiles: [33 * 4, 33 * 4 + 1, 33 * 4 + 2, 33 * 4 + 3],
            kinds: [33, 33, 33, 33],
            concealed: true,
          },
        ],
        p1: [],
        p2: [],
        p3: [],
      },
    });

    const claimed = mahjong.applyAction(
      s,
      'p0',
      { type: 'discard', seq: s.seq, tile: discardTile },
      createRng(1),
      2000,
    );
    expect(claimed.phase).toBe('claim');

    // Public TableView leak checks
    const tv = mahjong.getTableView(claimed);
    const tvJson = JSON.stringify(tv);
    expect(tv.indicator).toBe(s.indicator);
    const changed = {
      ...claimed,
      wall: [...claimed.wall].reverse(),
      hands: { ...claimed.hands, p1: [...claimed.hands.p1!].reverse() },
    };
    expect(mahjong.getTableView(changed)).toEqual(tv);
    expect(mahjong.getPlayerView(changed, 'p3')).toEqual(mahjong.getPlayerView(claimed, 'p3'));
    expect(tv).not.toHaveProperty('wall');
    expect(tv).not.toHaveProperty('hands');
    expect(tvJson).not.toContain('eligible');
    expect(tvJson).not.toContain('answers');
    expect(tv.claim).toEqual({
      open: true,
      kind: 'discard',
      tile: discardTile,
      from: 'p0',
      deadline: 2000 + 15_000,
    });

    // Concealed kong hidden in TableView and opponent views, visible in owner's myMelds
    expect(tv.melds.p0![0]!.kinds).toEqual([]);
    expect(tv.melds.p0![0]!.tiles).toEqual([]);
    expect(mahjong.getPlayerView(claimed, 'p1').melds.p0![0]!.kinds).toEqual([]);
    expect(mahjong.getPlayerView(claimed, 'p0').myMelds[0]!.kinds).toEqual([33, 33, 33, 33]);

    // waitingOn names nobody, so it can't say who could claim
    expect(mahjong.waitingOn!(claimed)).toEqual([]);

    // p3 (cannot claim) is refused cleanly
    expect(() =>
      mahjong.applyAction(claimed, 'p3', { type: 'pass', seq: claimed.seq }, createRng(1), 2500),
    ).toThrow(GameError);

    // Late claim past deadline is refused cleanly
    expect(() =>
      mahjong.applyAction(
        claimed,
        'p2',
        { type: 'claim', seq: claimed.seq, claim: 'pung' },
        createRng(1),
        20_000,
      ),
    ).toThrow(GameError);

    // p1 answers chow first: seq must NOT bump, waitingOn must NOT change, TableView must NOT leak
    const afterP1 = mahjong.applyAction(
      claimed,
      'p1',
      {
        type: 'claim',
        seq: claimed.seq,
        claim: 'chow',
        chowKinds: [suitKind(2, 1), suitKind(2, 2), suitKind(2, 3)],
      },
      createRng(1),
      2500,
    );
    expect(afterP1.phase).toBe('claim');
    expect(afterP1.seq).toBe(claimed.seq);
    expect(mahjong.waitingOn!(afterP1)).toEqual([]);
    expect(JSON.stringify(mahjong.getTableView(afterP1))).toBe(tvJson);

    // Duplicate answer by p1 is refused cleanly
    expect(() =>
      mahjong.applyAction(afterP1, 'p1', { type: 'pass', seq: afterP1.seq }, createRng(1), 2600),
    ).toThrow(GameError);

    // p2 answers pung (higher priority than chow!) -> pung wins!
    const resolved = mahjong.applyAction(
      afterP1,
      'p2',
      { type: 'claim', seq: afterP1.seq, claim: 'pung' },
      createRng(1),
      2700,
    );
    expect(resolved.phase).toBe('play');
    expect(resolved.turnSeat).toBe(2);
    expect(resolved.melds.p2).toHaveLength(1);
    expect(resolved.melds.p2![0]!.kind).toBe('pung');
    // Stale seq rejected
    expect(() =>
      mahjong.applyAction(resolved, 'p2', { type: 'pass', seq: claimed.seq }, createRng(1), 2800),
    ).toThrow(GameError);
  });

  it('onTimer auto-resolves expired claim windows', () => {
    const discardTile = suitKind(2, 2) * 4 + 0;
    const s = makeBaseState({
      hands: {
        p0: [...tilesFromKinds([0, 0, 1, 1, 3, 3, 4, 4, 9, 9, 10, 10, 27]), discardTile],
        p1: tilesFromKinds([
          suitKind(2, 1),
          suitKind(2, 3),
          5,
          5,
          6,
          6,
          12,
          12,
          13,
          13,
          28,
          28,
          29,
        ]),
        p2: tilesFromKinds([7, 7, 8, 8, 14, 14, 15, 15, 30, 30, 31, 31, 32]),
        p3: tilesFromKinds([11, 11, 16, 16, 17, 17, 22, 22, 23, 23, 32, 33, 33]),
      },
    });
    const claimed = mahjong.applyAction(
      s,
      'p0',
      { type: 'discard', seq: s.seq, tile: discardTile },
      createRng(1),
      1000,
    );
    const timer = mahjong.nextTimer!(claimed);
    expect(timer).not.toBeNull();
    const after = mahjong.onTimer!(claimed, timer!.id, createRng(1), timer!.at);
    expect(after.phase).toBe('play');
    expect(after.turnSeat).toBe(1);
  });
});

describe('All-bot simulation', () => {
  it.each(['off', 'on'] as const)('finishes both lengths at zero sum, wild %s', (wildTile) => {
    for (const [seed, length, level] of [
      [1, 'one', 'easy'],
      [2, 'one', 'normal'],
      [3, 'one', 'hard'],
      [4, 'east', 'normal'],
    ] as const) {
      const rng = createRng(seed);
      let s = mahjong.setup({
        playerIds: IDS,
        options: { length, wildTile, claimSeconds: '15', westernNumbers: 'on' },
        rng,
        now: 0,
      });
      let steps = 0;
      let now = 1000;
      while (s.phase !== 'over' && steps < 4000) {
        steps++;
        now += 100;
        if (s.phase === 'handEnd') {
          s = mahjong.applyAction(s, 'p0', { type: 'nextHand', seq: s.seq }, rng, now);
          continue;
        }
        let acted = false;
        const tv = mahjong.getTableView(s);
        for (const id of IDS) {
          const pv = mahjong.getPlayerView(s, id);
          const action = mahjong.bot!({
            playerId: id,
            playerIds: IDS,
            view: pv,
            tableView: tv,
            rng,
            now,
            level,
          });
          if (action) {
            if (action.type === 'discard')
              expect(tileKind(action.tile)).not.toBe(wildKind(pv.indicator));
            expect(mahjong.actionSchema.safeParse(action).success).toBe(true);
            s = mahjong.applyAction(s, id, action, rng, now);
            acted = true;
            break;
          }
        }
        expect(acted, `seed=${seed} phase=${s.phase} step=${steps}`).toBe(true);
        const sum = Object.values(s.scores).reduce((a, b) => a + b, 0);
        expect(sum).toBe(0);
      }
      expect(s.phase).toBe('over');
      const result = mahjong.getResult(s);
      expect(result).not.toBeNull();
      expect(result!.winners.length).toBeGreaterThanOrEqual(1);
      expect(result!.recap.length).toBeGreaterThan(0);
      expect(result!.story).toBeDefined();
      if (wildTile === 'on') {
        expect(s.history.every((h) => h.indicator !== undefined)).toBe(true);
        expect(s.history.some((h) => h.winner)).toBe(true);
      }
    }
  });
});

// Sanity helper check for countsFromTiles export
it('countsFromTiles matches expected length', () => {
  const c = countsFromTiles([0, 1, 2, 3, 135]);
  expect(c).toHaveLength(34);
  expect(c[0]).toBe(4);
  expect(c[33]).toBe(1);
});

describe('claims that settle early', () => {
  // p1 waits on the 2 of bamboo to win, p2 holds a pair of it.
  const two = suitKind(2, 2);
  const tile = two * 4;
  const hands = {
    p0: [...tilesFromKinds([0, 0, 1, 1, 3, 3, 4, 4, 9, 9, 10, 10, 27]), tile],
    p1: tilesFromKinds([suitKind(2, 1), suitKind(2, 3), 5, 5, 5, 12, 12, 12, 13, 13, 13, 28, 28]),
    p2: [two * 4 + 1, two * 4 + 2, ...tilesFromKinds([7, 7, 8, 8, 14, 14, 15, 15, 30, 30, 31])],
    p3: tilesFromKinds([11, 11, 16, 16, 17, 17, 22, 22, 23, 23, 32, 33, 33]),
  };
  const thrown = () => {
    const s = makeBaseState({ hands });
    return mahjong.applyAction(s, 'p0', { type: 'discard', seq: s.seq, tile }, createRng(1), 1000);
  };

  it('ends at once when nobody left could beat the claim', () => {
    const open = thrown();
    const won = mahjong.applyAction(
      open,
      'p1',
      { type: 'claim', seq: open.seq, claim: 'win' },
      createRng(1),
      2000,
    );
    expect(won.phase).not.toBe('claim');
    expect(won.scores.p1).toBeGreaterThan(0);
  });

  it('still waits for someone who could beat it', () => {
    const open = thrown();
    const pung = mahjong.applyAction(
      open,
      'p2',
      { type: 'claim', seq: open.seq, claim: 'pung' },
      createRng(1),
      2000,
    );
    expect(pung.phase).toBe('claim');
  });

  it('shows a robbed tile only in the winner\u2019s hand', () => {
    const s = makeBaseState({
      hands: { ...hands, p0: [...tilesFromKinds([0, 0, 1, 1, 3, 3, 4, 4, 9, 9]), tile] },
      melds: {
        p0: [
          {
            kind: 'pung',
            tiles: [tile + 1, tile + 2, tile + 3],
            kinds: [two, two, two],
            concealed: false,
          },
        ],
        p1: [],
        p2: [],
        p3: [],
      },
    });
    const open = mahjong.applyAction(
      s,
      'p0',
      { type: 'addedKong', seq: s.seq, kind: two },
      createRng(1),
      1000,
    );
    const won = mahjong.applyAction(
      open,
      'p1',
      { type: 'claim', seq: open.seq, claim: 'win' },
      createRng(1),
      2000,
    );
    const shown = mahjong.getTableView(won).lastHand!.hands;
    expect(shown.p1).toContain(tile);
    expect(shown.p0).not.toContain(tile);
  });

  it('counts four of a kind as two pairs when aiming for seven pairs', () => {
    expect(shanten(countsFromKinds([27, 27, 27, 27, 28, 28, 29, 29, 30, 30, 31, 31, 32]), 0)).toBe(
      0,
    );
  });
});
