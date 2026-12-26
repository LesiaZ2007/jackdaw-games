import { describe, expect, it } from 'vitest';
import { CK_NAME, expansion, inMain } from '../../expkit';
import { legalMoves } from '../../bot';
import {
  catan,
  layoutOf,
  robberTiles,
  victimsAt,
  type CatanState,
  type CatanTableView,
  type CatanView,
} from '../../rules';
import { act, main, ready, seedFor, start, withDev } from '../../testkit';
import { countCards } from '../../types';
import { cardMoves, newLines, type CardMove } from './cards';

const table = (s: CatanState) => catan.getTableView(s) as CatanTableView;
const between = (a: CatanState, b: CatanState) => cardMoves(table(a), table(b));
const seatOf = (p: CardMove['from']) => ('seat' in p ? p.seat : null);

describe('cards on the move', () => {
  it('takes the dice’s cards from the lands that paid', () => {
    for (const total of [4, 5, 6, 8, 9, 10]) {
      const s = ready();
      const b = act(s, s.turn, { type: 'roll' }, seedFor(total));
      const moves = between(s, b);
      const made = Object.values(b.produced).reduce((n, c) => n + countCards(c), 0);
      expect(moves).toHaveLength(made);
      for (const m of moves) {
        const tile = 'tile' in m.from ? m.from.tile : -1;
        expect(b.board.tiles[tile]!.number).toBe(total);
        expect(
          layoutOf(b).tiles[tile]!.corners.some((c) => b.buildings[c]?.owner === seatOf(m.to)),
        ).toBe(true);
      }
    }
  });

  it('pays the bank for a development card, and draws it face down', () => {
    const s = main({
      a: { ore: 1, wool: 1, grain: 1 },
      b: { ore: 1, wool: 1, grain: 1 },
      c: { ore: 1, wool: 1, grain: 1 },
    });
    const moves = between(s, act(s, s.turn, { type: 'buy' }));
    expect(
      moves
        .filter((m) => 'bank' in m.to)
        .map((m) => m.card)
        .sort(),
    ).toEqual(['grain', 'ore', 'wool']);
    expect(moves.filter((m) => m.drawn)).toEqual([
      { card: null, drawn: true, from: { bank: true }, to: { seat: s.turn } },
    ]);
  });

  it('swaps both sides of a trade, with a player or the bank', () => {
    const s0 = main({ a: { ore: 4 }, b: { ore: 4 }, c: { ore: 4 } });
    const me = s0.turn;
    const other = s0.seats.find((p) => p !== me)!;
    const s = { ...s0, hands: { ...s0.hands, [other]: { ...s0.hands[other]!, wool: 1, ore: 0 } } };
    const offered = act(s, me, { type: 'offer', to: other, give: { ore: 2 }, want: { wool: 1 } });
    const done = act(offered, other, {
      type: 'answer',
      offer: offered.offers[0]!.id,
      reply: 'accept',
    });
    const sealed = done.offers.length
      ? act(done, me, { type: 'accept', offer: done.offers[0]!.id, with: other })
      : done;
    expect(between(offered, sealed)).toEqual([
      { card: 'ore', from: { seat: me }, to: { seat: other } },
      { card: 'ore', from: { seat: me }, to: { seat: other } },
      { card: 'wool', from: { seat: other }, to: { seat: me } },
    ]);
    const bank = act(s, me, { type: 'bank', give: 'ore', get: 'brick', n: 1 });
    const moves = between(s, bank);
    expect(moves.filter((m) => 'bank' in m.from)).toEqual([
      { card: 'brick', from: { bank: true }, to: { seat: me } },
    ]);
    expect(moves.every((m) => m.card === 'ore' || m.card === 'brick')).toBe(true);
  });

  it('never names a stolen card, except to the two it is about', () => {
    let s = main({ a: { ore: 3 }, b: { ore: 3 }, c: { ore: 3 } });
    s = { ...s, phase: 'robber', robberBy: s.turn };
    const thief = s.turn;
    const spots = robberTiles(s, thief);
    const tile = spots.find((i) => victimsAt(table(s), i, thief).length)!;
    const victim = victimsAt(table(s), tile, thief)[0]!;
    const b = act(s, thief, { type: 'robber', tile, victim });
    const taken = (pid: string | null) =>
      cardMoves(table(s), table(b), pid ? (catan.getPlayerView(b, pid) as CatanView).stolen : null);
    const watcher = s.seats.find((p) => p !== thief && p !== victim)!;
    for (const pid of [null, watcher])
      expect(taken(pid)).toEqual([
        { card: null, from: { seat: victim }, to: { seat: thief }, via: tile },
      ]);
    for (const pid of [thief, victim]) expect(taken(pid)[0]!.card).toBe('ore');
  });

  it('shows discards face down', () => {
    const s0 = main({ a: { ore: 8 }, b: { ore: 8 }, c: { ore: 8 } });
    const s: CatanState = { ...s0, phase: 'discard', discards: { a: 4 }, robberBy: s0.turn };
    const moves = between(s, act(s, 'a', { type: 'discard', cards: { ore: 4 } }));
    expect(moves).toHaveLength(4);
    expect(moves.every((m) => m.card === null && seatOf(m.from) === 'a')).toBe(true);
  });

  it('sends a monopoly’s cards to whoever played it', () => {
    const s = withDev(
      { ...main({ a: { ore: 2 }, b: { ore: 2 }, c: { ore: 2 } }), turnSeq: 5 },
      main().turn,
      ['monopoly'],
    );
    const b = act(s, s.turn, { type: 'play', card: 'monopoly', resource: 'ore' });
    const moves = between(s, b);
    expect(moves).toHaveLength(4);
    expect(moves.every((m) => m.card === 'ore' && seatOf(m.to) === s.turn)).toBe(true);
  });

  it('pays the second settlement from the lands beside it', () => {
    let s = start(['a', 'b', 'c']);
    let seen = 0;
    for (let k = 0; s.phase === 'setup'; k++) {
      const pid = s.setup!.order[s.setup!.step]!;
      const can = legalMoves(s, pid);
      const next = act(s, pid, can[(k * 7) % can.length]!);
      for (const m of between(s, next)) {
        seen++;
        expect('tile' in m.from).toBe(true);
      }
      s = next;
    }
    expect(seen).toBeGreaterThan(3);
  });

  it('keeps still for a refresh, a new game and a screen that was away', () => {
    const s = main({ a: { ore: 3 } });
    expect(between(s, s)).toEqual([]);
    expect(between({ ...s, turnSeq: 9 }, s)).toEqual([]);
    expect(between(s, { ...s, turnSeq: s.turnSeq + 3, hands: ready().hands })).toEqual([]);
  });

  it('sends commodities from the lands too', () => {
    const s0 = inMain(expansion(CK_NAME));
    const s: CatanState = { ...s0, phase: 'roll', dice: null };
    let paper = false;
    for (let seed = 1; seed < 60; seed++) {
      const b = act(s, s.turn, { type: 'roll' }, seed);
      const total = b.dice![0] + b.dice![1];
      for (const m of between(s, b)) {
        if (m.drawn || !('tile' in m.from)) continue;
        expect(b.board.tiles[m.from.tile]!.number).toBe(total);
        paper ||= m.card === 'paper' || m.card === 'cloth' || m.card === 'coin';
      }
    }
    expect(paper).toBe(true);
  });

  it('finds the new log lines, even two alike', () => {
    const e = (text: string) => ({ round: 1, text });
    const a = ['w', 'x', 'y'].map(e);
    expect(newLines(a, a)).toEqual([]);
    expect(newLines(a, ['x', 'y', 'y'].map(e)).map((l) => l.text)).toEqual(['y']);
    expect(newLines([], a)).toHaveLength(3);
  });
});
