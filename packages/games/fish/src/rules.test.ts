import { createRng, type BotLevel } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { deduce, Recall, type BotSight } from './bot';
import { CARDS, SETS, setOf, type FishCard } from './cards';
import {
  ASK_MS,
  fish,
  SET_MS,
  won,
  type FishMove,
  type FishOptions,
  type FishState,
} from './rules';
import { TEAMS, type Team } from './teams';

const birds = ['wren', 'rook', 'magpie', 'robin', 'finch', 'heron', 'jay', 'dove'];
const rng = createRng(4);
const deal = (n = 6, options: Partial<FishOptions> = {}, seed = 7) =>
  fish.setup({
    playerIds: birds.slice(0, n),
    options: { ...fish.defaultOptions(n), ...options },
    rng: createRng(seed),
    now: 0,
  });
/** Six players in seat order, octopus first, with these hands. */
function table(hands: FishCard[][], more: Partial<FishState> = {}): FishState {
  const s = deal();
  const ids = birds.slice(0, 6);
  return {
    ...s,
    ids,
    team: Object.fromEntries(ids.map((id, i) => [id, TEAMS[i % 2]!])),
    hands: Object.fromEntries(ids.map((id, i) => [id, hands[i] ?? []])),
    tally: Object.fromEntries(ids.map((id) => [id, { asks: 0, took: 0, run: 0, best: 0 }])),
    turn: 'wren',
    ...more,
  };
}
const act = (s: FishState, id: string, a: FishMove, now = 1e6) =>
  fish.applyAction(s, id, a, rng, now);
const request = (s: FishState, id: string, to: string, card: FishCard, now?: number) =>
  act(s, id, { type: 'ask', seq: s.seq, to, card }, now);
const give = (s: FishState, id: string, now?: number) =>
  act(s, id, { type: 'give', seq: s.seq }, now);
/** An ask, and the card handed over if they have it. */
const ask = (s: FishState, id: string, to: string, card: FishCard, now?: number) => {
  const n = request(s, id, to, card, now);
  return n.ask!.owed ? give(n, to, now) : n;
};
const lay = (s: FishState, id: string, set: number, who: string[], now?: number) =>
  act(
    s,
    id,
    {
      type: 'declare',
      set,
      held: Object.fromEntries(SETS[set]!.cards.map((c, i) => [c, who[i]!])),
    },
    now,
  );
const LOW_HEARTS = SETS.findIndex((x) => x.name === 'Low hearts');

describe('the cards', () => {
  it('are nine sets of six, all 54 different', () => {
    expect(SETS).toHaveLength(9);
    expect(SETS.every((s) => s.cards.length === 6)).toBe(true);
    expect(new Set(CARDS).size).toBe(54);
    expect(SETS[LOW_HEARTS]!.cards).toEqual(['2h', '3h', '4h', '5h', '6h', '7h']);
    expect(SETS[1]!.cards).toEqual(['9s', 'Ts', 'Js', 'Qs', 'Ks', 'As']);
  });
});

describe('the deal', () => {
  it.each([4, 6, 8])('gives %i players everything, the same to each team', (n) => {
    const s = deal(n);
    expect(new Set(Object.values(s.hands).flat()).size).toBe(54);
    const of = (t: Team) => s.ids.filter((id) => s.team[id] === t);
    for (const t of TEAMS) {
      expect(of(t)).toHaveLength(n / 2);
      expect(of(t).reduce((k, id) => k + s.hands[id]!.length, 0)).toBe(27);
    }
    s.ids.forEach((id, i) => expect(s.team[id]).not.toBe(s.team[s.ids[(i + 1) % n]!]));
  });
  it('keeps chosen teams and evens them out', () => {
    const sides = { wren: 'lobster', rook: 'lobster', magpie: 'lobster' } as const;
    const s = deal(6, { teams: 'Chosen', sides });
    expect([s.team.wren, s.team.rook, s.team.magpie]).toEqual(['lobster', 'lobster', 'lobster']);
    expect(s.team.heron).toBe('octopus');
    const all = Object.fromEntries(birds.map((b) => [b, 'octopus' as const]));
    const even = deal(8, { teams: 'Chosen', sides: all });
    expect(Object.values(even.team).filter((t) => t === 'octopus')).toHaveLength(4);
  });
  it('needs even teams', () => {
    expect(fish.validateOptions!(fish.defaultOptions(5), 5)).toMatch(/even teams/);
    expect(fish.validateOptions!(fish.defaultOptions(6), 6)).toBeNull();
  });
});

describe('asking', () => {
  const s = table([['2h', '9s'], ['3h'], ['4h'], ['5h', '6h'], ['7h'], ['Ts']]);
  it('takes the card and goes again on a yes', () => {
    const n = ask(s, 'wren', 'rook', '3h');
    expect(n.hands.wren).toContain('3h');
    expect(n.hands.rook).toEqual([]);
    expect(n.turn).toBe('wren');
    expect(n.ask).toMatchObject({ by: 'wren', to: 'rook', card: '3h', hit: true });
  });
  it('waits for the player who has the card to hand it over', () => {
    const n = request(s, 'wren', 'rook', '3h');
    expect(n.hands).toEqual(s.hands);
    expect(n.ask).toMatchObject({ to: 'rook', hit: true, owed: true });
    expect(fish.waitingOn!(n)).toEqual(['rook']);
    expect(() => request(n, 'wren', 'robin', '5h', 9e6)).toThrow(/handed over/);
    expect(() => lay(n, 'rook', LOW_HEARTS, [], 9e6)).toThrow(/handed over/);
    expect(() => give(n, 'robin')).toThrow(/Nobody asked/);
    const done = give(n, 'rook', 2e6);
    expect(done.hands.wren).toContain('3h');
    expect(done.ask!.owed).toBeUndefined();
    expect(done.hold).toBe(2e6 + ASK_MS);
    expect(() => give(done, 'rook')).toThrow(/Nobody asked/);
    expect(request(s, 'wren', 'rook', '5h').ask!.owed).toBeUndefined();
  });
  it('passes the turn to whoever said no', () => {
    const n = ask(s, 'wren', 'rook', '5h');
    expect(n.turn).toBe('rook');
    expect(n.hands).toEqual(s.hands);
  });
  it.each([
    ['a teammate', 'wren', 'magpie', '4h', /other team/],
    ['a card you hold', 'wren', 'rook', '2h', /already hold/],
    ['a set you hold none of', 'wren', 'rook', '3d', /set you hold/],
    ['out of turn', 'rook', 'wren', '2h', /your turn/],
  ])('refuses %s', (_, by, to, card, why) => {
    expect(() => ask(s, by, to, card as FishCard)).toThrow(why);
  });
  it('refuses someone with no cards, a resent ask and an ask during the hold', () => {
    const n = ask(s, 'wren', 'rook', '3h');
    expect(() => ask(n, 'wren', 'rook', '5h', 2e6)).toThrow(/no cards/);
    expect(() => act(n, 'wren', { type: 'ask', seq: 0, to: 'robin', card: '5h' }, 2e6)).toThrow(
      /moved on/,
    );
    expect(() => ask(n, 'wren', 'robin', '5h', 1e6 + ASK_MS - 1)).toThrow(/moment/);
    expect(ask(n, 'wren', 'robin', '5h', 1e6 + ASK_MS).hands.wren).toContain('5h');
  });
});

describe('declaring', () => {
  const s = table([['2h', '3h', '9s'], ['Ts'], ['4h', '5h'], ['Js'], ['6h', '7h'], ['Qs']]);
  const right = ['wren', 'wren', 'magpie', 'magpie', 'finch', 'finch'];
  it('wins the set when it’s right, any time, and the turn carries on', () => {
    const n = lay({ ...s, turn: 'rook' }, 'magpie', LOW_HEARTS, right);
    expect(n.sets[LOW_HEARTS]).toBe('octopus');
    expect(n.turn).toBe('rook');
    expect(
      Object.values(n.hands)
        .flat()
        .some((c) => setOf(c) === LOW_HEARTS),
    ).toBe(false);
  });
  it('gives the set away when any of it is wrong', () => {
    const n = lay(s, 'wren', LOW_HEARTS, ['wren', 'wren', 'finch', 'magpie', 'finch', 'finch']);
    expect(n.sets[LOW_HEARTS]).toBe('lobster');
    expect(n.declared).toMatchObject({ right: false, held: { '4h': 'magpie' } });
    expect(n.turn).toBe('wren');
  });
  it('gives it away when a rival had one of them', () => {
    const t = { ...s, hands: { ...s.hands, finch: ['6h'], heron: ['7h'] } } as FishState;
    expect(lay(t, 'wren', LOW_HEARTS, right).sets[LOW_HEARTS]).toBe('lobster');
  });
  it('can be kept to your own turn', () => {
    const own = { ...s, anyTime: false };
    expect(() => lay(own, 'magpie', LOW_HEARTS, right)).toThrow(/own turn/);
    expect(lay(own, 'wren', LOW_HEARTS, right).sets[LOW_HEARTS]).toBe('octopus');
  });
  it('refuses rivals, other people’s cards as yours, taken sets and empty hands', () => {
    expect(() => lay(s, 'wren', LOW_HEARTS, ['rook', ...right.slice(1)])).toThrow(/your team/);
    expect(() => lay(s, 'wren', LOW_HEARTS, ['magpie', ...right.slice(1)])).toThrow(/yours/);
    expect(() => lay(s, 'wren', LOW_HEARTS, Array(6).fill('wren'))).toThrow(/yours/);
    const n = lay(s, 'wren', LOW_HEARTS, right);
    expect(() => lay(n, 'wren', LOW_HEARTS, right, 9e6)).toThrow(/already on the table/);
    expect(() => lay(n, 'finch', 1, right, 9e6)).toThrow(/out of cards/);
  });
  it('lets the first of two at once win', () => {
    const n = lay(s, 'wren', LOW_HEARTS, right);
    expect(() => lay(n, 'rook', 1, ['rook'], 1e6 + SET_MS - 1)).toThrow(/just declared/);
  });
  it('hands the turn to a teammate when it empties the player, then to the other team', () => {
    const a = table([['2h', '3h'], ['Ts'], ['4h', '5h', '9s'], ['Js'], ['6h', '7h'], ['Qs']]);
    expect(lay(a, 'wren', LOW_HEARTS, right).turn).toBe('magpie');
    const b = table([['2h', '3h'], ['Ts'], ['4h', '5h'], ['Js'], ['6h', '7h'], ['Qs']], {
      anyTime: false,
    });
    const n = lay(b, 'wren', LOW_HEARTS, right);
    expect(n.turn).toBe('rook');
    expect(fish.getTableView(n).last).toBe(true);
    // Nobody left to ask, so anyone there may finish, whatever the setting.
    const spades: FishState = {
      ...n,
      hands: { ...n.hands, rook: ['9s', 'Ts'], robin: ['Js', 'Qs'], heron: ['Ks', 'As'] },
    };
    const end = lay(spades, 'heron', 1, ['rook', 'rook', 'robin', 'robin', 'heron', 'heron'], 9e6);
    expect(end.sets[1]).toBe('lobster');
  });
  it('ends at five sets', () => {
    const sets = SETS.map((_, i) => (i > 4 ? 'octopus' : null)) as FishState['sets'];
    const n = lay({ ...s, sets }, 'wren', LOW_HEARTS, right);
    expect(won(n.sets, 'octopus')).toBe(5);
    expect(fish.waitingOn!(n)).toEqual([]);
    const r = fish.getResult(n)!;
    expect(r.winners.sort()).toEqual(['finch', 'magpie', 'wren']);
    expect(() => ask(n, 'wren', 'rook', 'Ts', 9e6)).toThrow(/over/);
  });
});

describe('what leaves the server', () => {
  it('is never an older ask, or anyone else’s cards', () => {
    let s = table([['2h', '9s'], ['3h', '2d'], ['4h'], ['5h', '6h'], ['7h'], ['Ts']]);
    s = ask(s, 'wren', 'rook', '3h');
    s = ask(s, 'wren', 'robin', '6h', 2e6);
    for (const id of s.ids) {
      const v = fish.getPlayerView(s, id);
      const text = JSON.stringify(v);
      expect(v.ask).toMatchObject({ card: '6h' });
      for (const c of CARDS)
        if (c !== '6h' && !s.hands[id]!.includes(c)) expect(text).not.toContain(`"${c}"`);
      for (const k of ['asked', 'tally', 'dry', 'laid', 'hands']) expect(v).not.toHaveProperty(k);
    }
    const tv = JSON.stringify(fish.getTableView(s));
    for (const c of CARDS) if (c !== '6h') expect(tv).not.toContain(`"${c}"`);
    expect(fish.announce).toBeUndefined();
  });
  it('keeps the asks out of the result too', () => {
    const s = play(6, 'hard', 3);
    const r = JSON.stringify(fish.getResult(s));
    expect(r).not.toContain('"hit"');
    expect(fish.getResult(s)!.recap).toHaveLength(s.laid.length);
  });
  it('can’t be told to play from memory by a phone', () => {
    expect(fish.actionSchema.safeParse({ seq: 0, level: 'hard' }).success).toBe(false);
    expect(fish.actionSchema.safeParse(new Recall(0, 'hard')).success).toBe(true);
  });
});

function play(n: number, level: BotLevel, seed: number, options: Partial<FishOptions> = {}) {
  let s = deal(n, options, seed);
  const r = createRng(seed * 31 + 1);
  let now = 0;
  for (let i = 0; !fish.getResult(s); i++) {
    if (i > 2500) throw new Error('stuck');
    now += 7000;
    const [id] = fish.waitingOn!(s);
    const view = fish.getPlayerView(s, id!);
    const tableView = fish.getTableView(s);
    const a = fish.bot!({ playerId: id!, playerIds: s.ids, view, tableView, rng: r, now, level });
    s = fish.applyAction(s, id!, a!, r, now);
    const held = Object.values(s.hands).flat();
    expect(held.length + 6 * s.sets.filter(Boolean).length).toBe(54);
  }
  return s;
}

describe('bots', () => {
  for (const level of ['easy', 'normal', 'hard'] as const)
    it.each([4, 6, 8])(`finish %i-player games on ${level}`, (n) => {
      const games = Array.from({ length: 12 }, (_, seed) =>
        play(n, level, seed + 1, seed % 2 ? { declare: 'On your turn' } : {}),
      );
      const asks = games.map((s) => Object.values(s.tally).reduce((k, t) => k + t.asks, 0));
      expect(Math.max(...asks)).toBeLessThan(700);
    });

  it('never rule out where a card really is', () => {
    for (let seed = 1; seed < 9; seed++) {
      let s = deal(6, {}, seed);
      const r = createRng(seed);
      for (let now = 7000; !fish.getResult(s); now += 7000) {
        for (const me of s.ids) {
          const sight: BotSight = {
            me,
            ids: s.ids,
            team: s.team,
            hand: s.hands[me]!,
            counts: fish.getTableView(s).counts,
            open: s.sets.flatMap((t, i) => (t ? [] : [i])),
            asked: s.asked,
            dry: s.dry,
          };
          for (const memory of [5, 400])
            for (const [c, who] of deduce(sight, memory)) {
              const holder = s.ids.find((id) => s.hands[id]!.includes(c))!;
              if (!who.has(holder)) throw new Error(`${me} ruled out ${holder} for ${c}`);
            }
        }
        s = s.ask?.owed
          ? give(s, s.ask.to, now)
          : fish.applyAction(s, s.turn, new Recall(s.seq, 'normal'), r, now);
      }
    }
  });
});
