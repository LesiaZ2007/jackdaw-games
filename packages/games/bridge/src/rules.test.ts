import { createRng } from '@jackdaw/engine';
import { deck, sort, suits, type Code } from '@jackdaw/cards';
import { describe, expect, it } from 'vitest';
import {
  choose,
  closed,
  declarer,
  legalCalls,
  meaning,
  standing,
  shape,
  type Call,
  type Made,
} from './bidding';
import { bridge, moves, type Options, type State } from './rules';
import { dealScore, extras, penalty, type Contract } from './score';

const birds = ['Wren', 'Rook', 'Robin', 'Finch'];
const fresh = (seed = 1, options: Options = bridge.defaultOptions(4)) =>
  bridge.setup({ playerIds: birds, options, rng: createRng(seed), now: 0 });
const auction = (text: string, from = 0): Made[] =>
  text.split(' ').map((call, i) => ({ seat: (from + i) % 4, call: call as Call }));
const bid = (s: State, text: string, bots: string[] = []) =>
  text
    .split(' ')
    .reduce(
      (st, call) =>
        bridge.applyAction(
          st,
          st.turn,
          { type: 'call', call: call as Call, bot: bots.includes(st.turn) },
          createRng(1),
          0,
        ),
      s,
    );
/** "AKQ2 K3 …" by spades, hearts, diamonds, clubs. */
const hand = (text: string) =>
  sort(
    text
      .split(' ')
      .flatMap((r, i) =>
        r === '-' ? [] : [...r].map((c) => (c + ['s', 'h', 'd', 'c'][i]) as Code),
      ),
  );
const plain = (
  level: number,
  strain: Contract['strain'],
  times: Contract['times'] = 1,
): Contract => ({ level, strain, times });

describe('scoring', () => {
  it('matches the score table', () => {
    expect(dealScore(plain(2, 's'), 8, false)).toBe(110);
    expect(dealScore(plain(2, 's'), 9, true)).toBe(140);
    expect(dealScore(plain(3, 'n'), 9, false)).toBe(400);
    expect(dealScore(plain(3, 'n'), 10, true)).toBe(630);
    expect(dealScore(plain(4, 'h'), 10, true)).toBe(620);
    expect(dealScore(plain(5, 'c'), 11, false)).toBe(400);
    expect(dealScore(plain(6, 'n'), 12, true)).toBe(1440);
    expect(dealScore(plain(7, 's'), 13, false)).toBe(1510);
    expect(dealScore(plain(2, 'h', 2), 8, false)).toBe(470);
    expect(dealScore(plain(1, 'n', 4), 8, true)).toBe(1160);
    expect(dealScore(plain(2, 'd', 2), 9, true)).toBe(380);
  });
  it('charges for going down', () => {
    expect([1, 2, 3, 4].map((n) => penalty(n, 1, false))).toEqual([50, 100, 150, 200]);
    expect([1, 2, 3, 4].map((n) => penalty(n, 2, false))).toEqual([100, 300, 500, 800]);
    expect([1, 2, 3].map((n) => penalty(n, 2, true))).toEqual([200, 500, 800]);
    expect(penalty(2, 4, true)).toBe(1000);
    expect(extras(plain(4, 's', 2), 11, false)).toBe(150);
  });
});

describe('the auction', () => {
  it('takes only higher bids, and doubles only the other side', () => {
    expect(legalCalls(auction('1h'), 1)).toContain('x');
    expect(legalCalls(auction('1h'), 1)).not.toContain('1d');
    expect(legalCalls(auction('1h pass'), 2)).not.toContain('x');
    expect(legalCalls(auction('1h x'), 2)).toContain('xx');
    expect(legalCalls(auction('1h x xx'), 3)).not.toContain('x');
  });
  it('ends after three passes, or four at the start', () => {
    expect(closed(auction('pass pass pass'))).toBe(false);
    expect(closed(auction('pass pass pass pass'))).toBe(true);
    expect(closed(auction('1c pass pass pass'))).toBe(true);
  });
  it('gives the hand to whoever named the strain first', () => {
    expect(declarer(auction('1h pass 2h pass 4h pass pass pass'))).toBe(0);
    expect(declarer(auction('1c 1s 2c 2s 3c 3s pass pass pass'))).toBe(1);
  });
  it('deals again when everyone passes, and nobody scores', () => {
    const s = bid(fresh(), 'pass pass pass pass');
    expect(s.contract).toBeNull();
    const again = bridge.onTimer!(s, 'next', createRng(9), s.until!);
    expect(again.calls).toEqual([]);
    expect(again.dealer).toBe(0);
    expect(again.history).toEqual([]);
  });
  it('opens and answers as players expect', () => {
    const call = (h: string, calls = '', seat = 0) =>
      choose(hand(h), calls ? auction(calls) : [], seat);
    expect(call('AQJ84 K93 A2 864')).toBe('1s');
    expect(call('KJ4 AQ3 K952 QJ3')).toBe('1n');
    expect(call('KQJ984 72 963 J4')).toBe('2s');
    expect(call('AKQ5 AKQ AKJ4 32')).toBe('2c');
    expect(call('8432 J93 Q52 J64')).toBe('pass');
    expect(call('K843 Q72 KJ5 Q63', '1s pass', 2)).toBe('4s');
    expect(call('K843 972 QJ5 763', '1s pass', 2)).toBe('2s');
    expect(call('KQ84 72 AJ52 Q63', '1n pass', 2)).toBe('2c');
    expect(call('Q9843 72 J52 963', '1n pass', 2)).toBe('2s');
    expect(call('72 AKJ94 K52 963', '1c', 1)).toBe('1h');
    expect(call('KQ94 AJ85 K962 4', '1c', 1)).toBe('x');
  });
});

describe('the play', () => {
  it('lets a person play the hand their bot partner won', () => {
    const s = bid(fresh(), '1s pass 4s pass pass pass', ['Wren', 'Rook', 'Finch']);
    expect(s.contract?.by).toBe('Wren');
    expect(s.player).toBe('Robin');
    expect(s.turn).toBe('Rook');
    expect(bridge.getPlayerView(s, 'Robin').partner).toBeNull();
    const led = bridge.applyAction(
      s,
      'Rook',
      { type: 'play', card: s.hands.Rook![0]! },
      createRng(1),
      0,
    );
    expect(bridge.getPlayerView(led, 'Robin').partner).toEqual(led.hands.Wren);
    expect(moves(led, 'Robin').length).toBeGreaterThan(0);
    expect(moves(led, 'Wren')).toEqual([]);
  });
  it('keeps a deal’s vulnerability until the next is dealt', () => {
    const s = { ...fresh(), dealer: 0, history: [{}] as State['history'], scored: true };
    expect(bridge.getTableView(s).vulnerable).toEqual([false, false]);
    expect(bridge.getTableView({ ...s, dealer: 1, scored: false }).vulnerable).toEqual([
      false,
      true,
    ]);
  });
  it('never shows a hand that should be hidden', () => {
    const s = bid(fresh(4), '1n pass pass pass');
    const hidden = (view: unknown, cards: Code[]) =>
      cards.every((c) => !JSON.stringify(view).includes(`"${c}"`));
    for (const id of birds) {
      const others = birds.filter((b) => b !== id).flatMap((b) => s.hands[b]!);
      expect(hidden([bridge.getPlayerView(s, id), bridge.getTableView(s)], others)).toBe(true);
    }
    const led = bridge.applyAction(
      s,
      'Rook',
      { type: 'play', card: s.hands.Rook![0]! },
      createRng(1),
      0,
    );
    expect(bridge.getTableView(led).dummy?.id).toBe('Robin');
    for (const id of birds) {
      const others = birds.filter((b) => b !== id && b !== 'Robin').flatMap((b) => led.hands[b]!);
      expect(hidden([bridge.getPlayerView(led, id), bridge.getTableView(led)], others)).toBe(true);
    }
  });
});

/** Four bots through a whole match. */
function sim(seed: number, match: Options['match'], level: 'easy' | 'normal' | 'hard' = 'normal') {
  const rng = createRng(seed);
  let s = fresh(seed, { match, hints: false });
  let now = 0;
  for (let i = 0; i < 6000; i++) {
    if (bridge.getResult(s)) return s;
    const timer = bridge.nextTimer!(s);
    if (timer) {
      now = timer.at;
      s = bridge.onTimer!(s, timer.id, rng, now);
      continue;
    }
    const id = bridge.waitingOn!(s)[0]!;
    const a = bridge.bot!({
      view: bridge.getPlayerView(s, id),
      tableView: bridge.getTableView(s),
      playerId: id,
      now,
      level,
      rng,
    } as never);
    if (!a) throw new Error('no move');
    s = bridge.applyAction(s, id, a, rng, ++now);
  }
  throw new Error('never ended');
}

describe('bots', () => {
  it.runIf(process.env.SHOW)(
    'show how they do',
    () => {
      const start = Date.now();
      let made = 0;
      let n = 0;
      let off = 0;
      for (let seed = 1; seed <= 12; seed++)
        for (const d of sim(seed, 'Eight deals').deals) {
          n++;
          made += Number(d.tricks >= 6 + d.contract!.level);
          off += d.tricks - 6 - d.contract!.level;
        }
      console.log({ n, made: made / n, off: off / n, ms: (Date.now() - start) / n / 60 });
    },
    60000,
  );
  it('play whole matches, and a rubber', () => {
    for (const seed of [1, 2]) {
      const s = sim(seed, 'Four deals', 'easy');
      expect(s.deals).toHaveLength(4);
      expect(s.scores.Wren).toBe(s.scores.Robin);
      expect(bridge.getResult(s)!.standings).toHaveLength(4);
    }
    const r = sim(3, 'Rubber', 'easy');
    expect(Math.max(...r.rubber.games)).toBe(2);
  });
  it('bid contracts their cards can bear, and say what they hold', () => {
    const rng = createRng(77);
    let honest = 0;
    let said = 0;
    const count: Record<number, number> = {};
    for (let n = 0; n < 400; n++) {
      const cards = rng.shuffle(deck());
      const hands = [0, 1, 2, 3].map((i) => cards.slice(i * 13, i * 13 + 13));
      const calls: Made[] = [];
      for (let seat = 0; !closed(calls); seat = (seat + 1) % 4) {
        const call = choose(hands[seat]!, calls, seat);
        expect(legalCalls(calls, seat)).toContain(call);
        const m = meaning(calls, seat, call);
        const h = shape(hands[seat]!);
        if (call !== 'pass') {
          said++;
          if (h.points + 2 >= (m.low ?? 0) && suits.every((x) => h.long[x] >= (m.long?.[x] ?? 0)))
            honest++;
        }
        calls.push({ seat, call });
        expect(calls.length).toBeLessThan(40);
      }
      const top = standing(calls);
      if (!top) continue;
      const level = Number(top.call[0]);
      count[level] = (count[level] ?? 0) + 1;
      if (process.env.SHOW && n < 25)
        console.log(
          hands
            .map(
              (h) =>
                shape(h).points +
                '/' +
                ['s', 'h', 'd', 'c'].map((x) => shape(h).long[x as 's']).join(''),
            )
            .join('  '),
          '|',
          calls.map((c) => c.call).join(' '),
        );
    }
    if (process.env.SHOW) console.log(count, honest / said);
    expect(honest / said).toBeGreaterThan(0.85);
    expect((count[6] ?? 0) + (count[7] ?? 0)).toBeLessThan(40);
  });
});
