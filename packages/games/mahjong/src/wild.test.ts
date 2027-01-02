import { createRng } from '@jackdaw/engine';
import { expect, it } from 'vitest';
import { isWinningHand, shanten, suggestDiscardTile, usefulTiles, visibleToPlayer } from './coach';
import { mahjong, optionsSchema, type MahjongState } from './rules';
import { scoreWinningHand } from './scoring';
import { countsFromKinds, nextWild, tileKind, wildKind, TERMINAL_AND_HONOR_KINDS } from './tiles';
import { coachLine } from './ui/coach-text';

const ids = ['a', 'b', 'c', 'd'];
const deal = () =>
  mahjong.setup({
    playerIds: ids,
    options: { ...mahjong.defaultOptions(4), wildTile: 'on' },
    rng: createRng(19),
    now: 0,
  });
function tiles(kinds: number[]) {
  const used = countsFromKinds([]);
  return kinds.map((k) => 4 * k + used[k]!++);
}

it('cycles only within each suit, the winds and the dragons', () => {
  expect(Array.from({ length: 34 }, (_, k) => nextWild(k))).toEqual([
    1, 2, 3, 4, 5, 6, 7, 8, 0, 10, 11, 12, 13, 14, 15, 16, 17, 9, 19, 20, 21, 22, 23, 24, 25, 26,
    18, 28, 29, 30, 27, 32, 33, 31,
  ]);
  expect(() => nextWild(34)).toThrow();
  expect(wildKind(0)).toBe(1);
});

it('defaults old options to off and reserves only the public indicator when enabled', () => {
  const options = { ...mahjong.defaultOptions(4) };
  expect(options.wildTile).toBe('off');
  delete options.wildTile;
  expect(optionsSchema.parse(options).wildTile).toBe('off');
  expect(optionsSchema.safeParse({ ...options, wildTile: 'yes' }).success).toBe(false);
  const old = mahjong.setup({ playerIds: ids, options, rng: createRng(19), now: 0 });
  expect(mahjong.getTableView(old).wallLeft).toBe(83);
  expect(old.indicator).toBeUndefined();
  const s = deal();
  expect(s.hands).toEqual(old.hands);
  expect(s.indicator).toBe(s.wall.at(-1));
  expect(mahjong.getTableView(s)).toMatchObject({ indicator: s.indicator, wallLeft: 82 });
  const live = s.wall.slice(s.drawIndex, s.tailIndex + 1);
  expect(new Set([...live, ...Object.values(s.hands).flat(), s.indicator]).size).toBe(136);
  const changed = {
    ...s,
    hands: { ...s.hands, b: live.slice(0, 13) },
    wall: [...s.wall].reverse(),
  };
  expect(mahjong.getTableView(changed)).toEqual(mahjong.getTableView(s));
  expect(mahjong.getPlayerView(changed, 'a')).toEqual(mahjong.getPlayerView(s, 'a'));
});

// Try every multiset of replacement faces against the unmodified natural-hand rules.
function brute(kinds: number[], melds: number) {
  const c = countsFromKinds(kinds);
  const free = c[33]!;
  c[33] = 0;
  function tryFaces(start: number, left: number): boolean {
    if (!left) return isWinningHand(c, melds);
    for (let k = start; k < 34; k++) {
      c[k]!++;
      const win = tryFaces(k, left - 1);
      c[k]!--;
      if (win) return true;
    }
    return false;
  }
  return tryFaces(0, free);
}

it.each([1, 2, 3, 4])('agrees with exhaustive substitution for %i wilds', (n) => {
  const rng = createRng(110 + n);
  const deck = Array.from({ length: 132 }, (_, i) => tileKind(i));
  for (const [sample, melds] of [
    [[6, 7, 8, 9, 10, 11, 18, 19, 20, 27, 27, 27, 31, 31], 0],
    [[0, 0, 4, 4, 13, 13, 22, 22, 28, 28, 30, 30, 31, 31], 0],
    [[7, 8, 12, 13, 14, 27, 27, 27, 30, 30, 30], 1],
    [[0, 2, 2, 3, 4, 6, 7, 8], 2],
    [[0, 3, 6, 9, 12, 15, 18, 21, 24, 27, 28, 29, 30, 31], 0],
    ...Array.from(
      { length: 6 },
      (_, i) => [rng.shuffle(deck).slice(0, 14 - 3 * (i % 3)), i % 3] as const,
    ),
  ] as const) {
    const hand = [...sample.slice(n), ...Array<number>(n).fill(33)];
    const c = countsFromKinds(hand);
    const expected = brute(hand, melds);
    expect(isWinningHand(c, melds, 33), hand.join(',')).toBe(expected);
    expect(shanten(c, melds, 33) === -1).toBe(expected);
    expect(c).toEqual(countsFromKinds(hand));
  }
});

function score(kinds: number[]) {
  return scoreWinningHand({
    concealedTiles: tiles(kinds),
    exposedMelds: [],
    wild: 33,
    seatWind: 0,
    roundWind: 0,
    selfDrawn: false,
    lastTile: false,
  });
}
it('scores the best represented faces, including free sets, pairs and special hands', () => {
  const pure = score([0, 1, 2, 3, 4, 5, 6, 7, 8, 1, 2, 3, 33, 33]);
  expect(pure.lines.some((l) => l.label === 'All one suit')).toBe(true);
  const east = score([0, 0, 0, 10, 10, 10, 20, 20, 20, 31, 31, 33, 33, 33]);
  expect(east.rawPoints).toBe(6);
  expect(east.decomposition.sets.some((s) => s.kinds[0] === 27)).toBe(true);
  expect(score([0, 0, 2, 2, 4, 4, 6, 6, 8, 8, 33, 33, 33, 33]).rawPoints).toBe(11);
  expect(score([...TERMINAL_AND_HONOR_KINDS, 33]).decomposition.form).toBe('thirteen-orphans');
  expect(isWinningHand(countsFromKinds([33, 33]), 4, 33)).toBe(true);
  expect(isWinningHand(countsFromKinds([33]), 4, 33)).toBe(false);
});

function fixture(): MahjongState {
  return {
    ...deal(),
    indicator: 7,
    hands: {
      a: [0, 9, ...tiles([3, 3, 5, 6, 8, 10, 14, 16, 18, 20, 23, 25])],
      b: tiles([1, 2, 9, 10, 11, 18, 19, 20, 27, 27, 27, 31, 31]),
      c: tiles([4, 4, 6, 8, 9, 10, 13, 15, 17, 22, 23, 24, 26]),
      d: tiles([7, 7, 8, 9, 11, 12, 14, 15, 17, 21, 23, 26, 28]),
    },
  };
}

it('discards a wild without a claim window, even when another player could win', () => {
  const s = fixture();
  const next = mahjong.applyAction(
    s,
    'a',
    { type: 'discard', seq: s.seq, tile: 9 },
    createRng(1),
    10,
  );
  expect(next.claim).toBeNull();
  expect(next.discards.a).toEqual([9]);
  expect(next.turnSeat).toBe(1);
});

it('refuses a claimed run containing a wild but allows a winning claim', () => {
  const s = fixture();
  const next = mahjong.applyAction(
    s,
    'a',
    { type: 'discard', seq: s.seq, tile: 0 },
    createRng(1),
    10,
  );
  const view = mahjong.getPlayerView(next, 'b');
  expect(view.myClaims).toEqual([{ kind: 'win' }]);
  expect(() =>
    mahjong.applyAction(
      next,
      'b',
      { type: 'claim', claim: 'chow', chowKinds: [0, 1, 2], seq: next.seq },
      createRng(1),
      11,
    ),
  ).toThrow();
});

it('allows a held wild to complete a win when robbing a natural added kong', () => {
  const s = fixture();
  s.hands.b = tiles([6, 2, 9, 10, 11, 18, 19, 20, 27, 27, 27, 31, 31]);
  s.melds.a = [{ kind: 'pung', tiles: [29, 30, 31], kinds: [7, 7, 7], concealed: false }];
  s.hands.a = [28, ...s.hands.a!.slice(2, 12)];
  const open = mahjong.applyAction(
    s,
    'a',
    { type: 'addedKong', kind: 7, seq: s.seq },
    createRng(1),
    10,
  );
  expect(open.claim?.kind).toBe('rob');
  const won = mahjong.applyAction(
    open,
    'b',
    { type: 'claim', claim: 'win', seq: open.seq },
    createRng(1),
    11,
  );
  expect(won.history[0]).toMatchObject({ robbedKong: true, winner: 'b', indicator: 7 });
});

it('draws a natural kong replacement before the reserved tile', () => {
  const s = fixture();
  s.hands.a = tiles([3, 3, 3, 3, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17]);
  const next = mahjong.applyAction(
    s,
    'a',
    { type: 'concealedKong', kind: 3, seq: s.seq },
    createRng(1),
    10,
  );
  expect(next.justDrawn).toBe(s.wall[134]);
  expect(next.tailIndex).toBe(133);
  expect(mahjong.getTableView(next).wallLeft).toBe(81);
});

it('keeps four wilds concealed and accepts a self-drawn win', () => {
  const s = fixture();
  s.hands.a = tiles([2, 2, 2, 2, 7, 8, 9, 10, 11, 18, 19, 20, 31, 31]);
  s.justDrawn = 8;
  const view = mahjong.getPlayerView(s, 'a');
  expect(view.canConcealedKongs).toEqual([]);
  expect(() =>
    mahjong.applyAction(s, 'a', { type: 'concealedKong', kind: 2, seq: s.seq }, createRng(1), 10),
  ).toThrow();
  expect(view.canSelfWin).toBe(true);
  expect(coachLine(view, 'a')).toMatch(/won/);
  const won = mahjong.applyAction(s, 'a', { type: 'selfWin', seq: s.seq }, createRng(1), 10);
  expect(won.history[0]?.winner).toBe('a');
});

it('keeps wilds, counts the indicator and recommends only real winning draws', () => {
  const s = fixture();
  s.hands.a = tiles([2, 7, 8, 9, 10, 11, 18, 19, 20, 27, 27, 31, 31, 32]);
  const view = mahjong.getPlayerView(s, 'a');
  const visible = visibleToPlayer(view);
  expect(visible[1]).toBe(1);
  const best = suggestDiscardTile(view.hand, 0, visible, 2)!;
  expect(best.kind).toBe(32);
  expect(best.shantenAfter).toBe(0);
  expect(best.useful.map((t) => t.kind)).toEqual([2, 6, 27, 31]);
  const c = countsFromKinds(view.hand.slice(0, -1).map(tileKind));
  for (const { kind } of usefulTiles(c, 0, visible, 2)) {
    c[kind]!++;
    expect(isWinningHand(c, 0, 2)).toBe(true);
    c[kind]!--;
  }
});
