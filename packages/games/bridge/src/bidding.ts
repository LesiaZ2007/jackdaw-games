import { rank, suit, type Code, type Suit } from '@jackdaw/cards';
import { isMinor, strains, type Strain } from './score';

/** 'pass', 'x', 'xx', or a level and a strain: '1c' to '7n'. */
export type Call = 'pass' | 'x' | 'xx' | `${number}${Strain}`;
export interface Made {
  /** Seat, 0 to 3 clockwise. */
  seat: number;
  call: Call;
}
export const bids = [1, 2, 3, 4, 5, 6, 7].flatMap((l) => strains.map((s) => `${l}${s}` as Call));
export const allCalls: Call[] = ['pass', 'x', 'xx', ...bids];
export const isBid = (c: Call) => c.length === 2 && c !== 'xx';
export const levelOf = (c: Call) => Number(c[0]);
export const strainOf = (c: Call) => c[1] as Strain;
const height = (c: Call) => bids.indexOf(c);
const same = (a: number, b: number) => (a + b) % 2 === 0;

/** The highest bid so far, and whether it's been doubled since. */
export function standing(calls: Made[]) {
  const bid = calls.filter((c) => isBid(c.call)).at(-1);
  const last = calls.filter((c) => c.call !== 'pass').at(-1);
  const times = last?.call === 'x' ? 2 : last?.call === 'xx' ? 4 : 1;
  return bid ? { ...bid, times: times as 1 | 2 | 4, by: last!.seat } : null;
}
export const closed = (calls: Made[]) =>
  calls.length > 3 && calls.slice(-3).every((c) => c.call === 'pass');

export function legalCalls(calls: Made[], seat: number): Call[] {
  const top = standing(calls);
  const list: Call[] = ['pass'];
  if (top && !same(top.seat, seat) && top.times === 1) list.push('x');
  if (top && same(top.seat, seat) && top.times === 2) list.push('xx');
  return [...list, ...bids.slice(top ? height(top.call) + 1 : 0)];
}
/** Who plays the hand: whoever of the winning side named the strain first. */
export function declarer(calls: Made[]) {
  const top = standing(calls)!;
  return calls.find(
    (c) => isBid(c.call) && strainOf(c.call) === strainOf(top.call) && same(c.seat, top.seat),
  )!.seat;
}

const four: Suit[] = ['c', 'd', 'h', 's'];
type Lengths = Record<Suit, number>;
export interface Shape {
  points: number;
  long: Lengths;
  balanced: boolean;
}
export function shape(hand: Code[]): Shape {
  const long = { c: 0, d: 0, h: 0, s: 0 };
  let points = 0;
  for (const c of hand) {
    long[suit(c)]++;
    points += Math.max(0, rank(c) - 10);
  }
  const by = Object.values(long).sort((a, b) => a - b);
  return { points, long, balanced: by[0]! >= 2 && by[1]! >= 3 };
}

/** What a seat has told the table so far. */
export interface Shown {
  low: number;
  high: number;
  long: Lengths;
}
export interface Meaning {
  /** Points promised; `high` past 21 means no upper limit was shown. */
  low?: number;
  high?: number;
  long?: Partial<Lengths>;
  text: string;
  /** Partner must not pass it. */
  forcing?: boolean;
}
const word: Record<Strain, string> = {
  c: 'clubs',
  d: 'diamonds',
  h: 'hearts',
  s: 'spades',
  n: 'notrump',
};
const pointsText = (low: number, high: number) =>
  high > 21
    ? `${low} or more points`
    : low <= 0
      ? `up to ${high} points`
      : `${low} to ${high} points`;
/** Points two hands need between them for so many tricks. */
const need = (level: number, s: Strain) =>
  isMinor(s) ? [0, 18, 20, 23, 25, 28, 32, 36][level]! : [0, 18, 21, 23, 25, 28, 32, 36][level]!;
const nothing = (): Shown => ({ low: 0, high: 40, long: { c: 0, d: 0, h: 0, s: 0 } });

function opening(call: Call): Meaning {
  const l = levelOf(call);
  const s = strainOf(call);
  if (s === 'n')
    return l === 1
      ? {
          low: 15,
          high: 17,
          long: { c: 2, d: 2, h: 2, s: 2 },
          text: 'An even hand, 15 to 17 points',
        }
      : l === 2
        ? {
            low: 20,
            high: 21,
            long: { c: 2, d: 2, h: 2, s: 2 },
            text: 'An even hand, 20 or 21 points',
          }
        : { low: 25, high: 40, text: 'Enough for game alone' };
  if (call === '2c')
    return { low: 22, high: 40, forcing: true, text: 'A very strong hand, any suits. Don’t pass' };
  if (l === 1) {
    const n = isMinor(s) ? 3 : 5;
    return {
      low: 12,
      high: 21,
      long: { [s]: n },
      text: `12 or more points and at least ${n} ${word[s]}`,
    };
  }
  const n = Math.min(8, l + 4);
  return { low: 5, high: 11, long: { [s]: n }, text: `A weak hand with ${n} or more ${word[s]}` };
}

/** What a call says, given everything called before it. Used for the hints and by the bots. */
export function meaning(calls: Made[], seat: number, call: Call, shown = read(calls)): Meaning {
  const mine = shown[seat]!;
  const partner = shown[(seat + 2) % 4]!;
  const top = standing(calls);
  const said = (who: number) => calls.filter((c) => c.seat === who && c.call !== 'pass');
  const ours = said(seat);
  const theirs = said((seat + 2) % 4);
  const open = calls.find((c) => isBid(c.call));
  const opened = !!open;
  const pLast = theirs.at(-1)?.call;
  const foes = calls.filter((c) => !same(c.seat, seat) && isBid(c.call));

  if (call === 'pass') {
    if (!opened) return { high: 11, text: 'Too few points to open' };
    if (ours.length || theirs.length)
      return ours.length
        ? { text: 'Nothing more to say' }
        : top && same(top.seat, seat)
          ? { high: Math.min(mine.high, 7), text: 'Happy to stop here' }
          : { high: Math.min(mine.high, 11), text: 'Not enough to bid' };
    return { high: 15, text: 'Nothing worth bidding yet' };
  }
  if (call === 'xx') return { low: 10, text: 'Sure of making it, and ready for the doubled score' };
  if (call === 'x') {
    const first =
      !ours.length && !theirs.length && levelOf(top!.call) <= 3 && strainOf(top!.call) !== 'n';
    if (!first) return { low: Math.max(mine.low, 8), text: 'Double: they won’t make it' };
    const s = strainOf(top!.call) as Suit;
    const long = Object.fromEntries(four.filter((x) => x !== s).map((x) => [x, 3]));
    return {
      low: 12,
      high: 40,
      long,
      forcing: true,
      text: `12 or more points, short in ${word[s]}. Asks partner to pick a suit`,
    };
  }

  const l = levelOf(call);
  const s = strainOf(call);
  const cheapest = legalCalls(calls, seat).find((c) => isBid(c) && strainOf(c) === s) === call;
  if (!opened) return opening(call);

  // Coming in over the other side's opening.
  if (!ours.length && !theirs.length && !same(open.seat, seat)) {
    if (s === 'n')
      return l === 1
        ? {
            low: 15,
            high: 18,
            long: { c: 2, d: 2, h: 2, s: 2 },
            text: 'An even hand, 15 to 18 points',
          }
        : { low: 19, high: 40, text: 'A strong, even hand' };
    if (!cheapest)
      return { low: 5, high: 10, long: { [s]: 6 }, text: `A weak hand with 6 or more ${word[s]}` };
    const low = l === 1 ? 8 : 11;
    return {
      low,
      high: 16,
      long: { [s]: 5 },
      text: `${pointsText(low, 16)} and at least 5 ${word[s]}`,
    };
  }

  // Answers to partner's one or two notrump: Stayman, and the answers to it.
  const oneNt = pLast === '1n' || pLast === '2n';
  if (theirs.length === 1 && oneNt && !ours.length && same(open.seat, seat) && foes.length === 0) {
    const up = pLast === '1n' ? 0 : 5;
    if (s === 'c' && cheapest)
      return {
        low: 8 - up,
        high: 40,
        forcing: true,
        text: 'Asks for a suit of 4 hearts or 4 spades',
      };
    if (l === 2 && s !== 'n')
      return {
        low: 0,
        high: 7,
        long: { [s]: 5 },
        text: `A weak hand with 5 or more ${word[s]}. Please pass`,
      };
    if (call === '2n') return { low: 8, high: 9, text: '8 or 9 points. Bid game with a full 17' };
    if (l === 3 && s !== 'n')
      return {
        low: 10 - up,
        high: 40,
        long: { [s]: 5 },
        forcing: true,
        text: `At least 5 ${word[s]} and enough for game`,
      };
  }
  const asked =
    ours.length === 1 &&
    (ours[0]!.call === '1n' || ours[0]!.call === '2n') &&
    ours[0] === open &&
    pLast === `${levelOf(ours[0]!.call) + 1}c` &&
    foes.length === 0;
  if (asked && l === levelOf(pLast!)) {
    if (s === 'd') return { long: {}, text: 'No suit of 4 hearts or 4 spades' };
    if (s === 'h' || s === 's') return { long: { [s]: 4 }, text: `Yes, 4 ${word[s]}` };
  }
  if (theirs[0]?.call === '2c' && theirs[0] === open && !ours.length)
    return s === 'd' && cheapest
      ? { low: 0, high: 7, text: 'Under 8 points. Says nothing about diamonds' }
      : {
          low: 8,
          high: 40,
          long: s === 'n' ? {} : { [s]: 5 },
          forcing: true,
          text: s === 'n' ? '8 or more points, an even hand' : `8 or more points and 5 ${word[s]}`,
        };

  // After that, bids mean what they sound like: a level needs points between the two hands.
  const about =
    partner.low + (partner.high > 24 ? 2 : Math.min(2, (partner.high - partner.low) / 2));
  const asks = theirs.length === 1 && pLast === 'x' && !ours.length;
  const fit = s !== 'n' && partner.long[s] >= 3 && !asks;
  const low = Math.max(mine.low, Math.round(need(l, s) - about - (fit ? 1 : 0)), 0);
  const game = (s === 'n' && l === 3) || (!isMinor(s) && l === 4) || (isMinor(s) && l === 5);
  const invites = (s === 'n' && l === 2) || (!isMinor(s) && s !== 'n' && l === 3);
  if (l > 5) return { low, text: `Tries for ${l === 7 ? 'all 13' : '12'} tricks` };
  if (fit) {
    const own = Math.max(mine.long[s], 8 - partner.long[s], partner.long[s] >= 6 ? 2 : 3);
    return game
      ? { low, long: { [s]: own }, text: `Bids game in partner’s ${word[s]}` }
      : {
          low: ours.length ? low : Math.max(low, 6),
          high: Math.max(low + (invites ? 2 : 4), 6),
          long: { [s]: own },
          text: invites
            ? `Likes ${word[s]}. Invites partner to bid game`
            : `Likes partner’s ${word[s]}`,
        };
  }
  if (s === 'n')
    return game
      ? { low, text: 'Enough between you for game' }
      : l > 3
        ? { low, text: 'Tries for more in notrump' }
        : {
            low: ours.length ? low : Math.max(low, 6),
            high: ours.length ? Math.max(low + 3, mine.low + 2) : invites ? 12 : 10,
            text: invites ? 'Invites game in notrump' : 'No better suit to bid',
          };
  if (mine.long[s] >= 4) {
    const n = Math.max(6, mine.long[s] + 1);
    return {
      low,
      long: { [s]: n },
      text: game ? `Bids game with long ${word[s]}` : `At least ${n} ${word[s]}`,
    };
  }
  if (asks)
    return cheapest
      ? { low: 0, high: 9, long: { [s]: 3 }, text: `Longest suit is ${word[s]}` }
      : { low: 9, high: l >= 4 ? 40 : 12, long: { [s]: 4 }, text: `A good hand with ${word[s]}` };
  const answer = !ours.length;
  const from = answer ? Math.max(low, l === 1 ? 6 : 10) : low;
  const n = answer && l > 1 && !isMinor(s) ? 5 : l > 3 ? 6 : 4;
  return {
    low: from,
    high: 40,
    long: { [s]: n },
    forcing: answer && same(open.seat, seat) && l < 4,
    text: `${answer ? pointsText(from, 40) + ' and at least' : 'At least'} ${n} ${word[s]}`,
  };
}

/** Everything each seat has told the table by its calls. */
export function read(calls: Made[]): Shown[] {
  const shown = [0, 1, 2, 3].map(nothing);
  calls.forEach(({ seat, call }, i) => {
    const m = meaning(calls.slice(0, i), seat, call, shown);
    const s = shown[seat]!;
    s.low = Math.max(s.low, m.low ?? 0);
    s.high = Math.max(s.low, Math.min(s.high, m.high ?? 40));
    for (const x of four) s.long[x] = Math.max(s.long[x], m.long?.[x] ?? 0);
  });
  return shown;
}

const fits = (hand: Shape, m: Meaning, extra = 0) =>
  hand.points + extra >= (m.low ?? 0) &&
  hand.points <= (m.high ?? 40) &&
  four.every((s) => hand.long[s] >= (m.long?.[s] ?? 0));

/** The call a sound player makes with this hand. It uses nothing but the hand and the calls. */
export function choose(hand: Code[], calls: Made[], seat: number): Call {
  const h = shape(hand);
  const legal = legalCalls(calls, seat);
  const can = (c: Call | undefined): c is Call => !!c && legal.includes(c);
  const lowest = (s: Strain) => legal.find((c) => isBid(c) && strainOf(c) === s);
  const say = (c: Call) => meaning(calls, seat, c);
  const suited = [...four].sort(
    (a, b) => h.long[b] - h.long[a] || four.indexOf(b) - four.indexOf(a),
  );
  const open = calls.find((c) => isBid(c.call));
  const flat = h.balanced;

  if (!open) {
    if (h.points >= 22) return '2c';
    if (flat && h.points >= 20) return '2n';
    if (flat && h.points >= 15 && h.points <= 17) return '1n';
    const best = suited[0]!;
    if (h.points >= 12 || (h.points === 11 && h.long[best] >= 6)) {
      const major = (['s', 'h'] as Suit[])
        .filter((s) => h.long[s] >= 5)
        .sort((a, b) => h.long[b] - h.long[a])[0];
      if (major && h.long[major] >= h.long[best]) return `1${major}`;
      if (isMinor(best) && h.long[best] >= 4) return h.long.c === h.long.d ? '1d' : `1${best}`;
      return h.long.d > 3 || h.long.d > h.long.c ? '1d' : '1c';
    }
    if (h.points >= 5 && h.long[best] >= 6) {
      const n = Math.min(4, h.long[best] - 4);
      if (n > 2 || best !== 'c') return `${n}${best}`;
    }
    return 'pass';
  }

  const top = standing(calls)!;
  const shown = read(calls);
  const p = shown[(seat + 2) % 4]!;
  const said = (who: number) => calls.filter((c) => c.seat === who && c.call !== 'pass');
  const ours = said(seat);
  const theirs = said((seat + 2) % 4);
  const pLast = theirs.at(-1);
  const holding = same(top.seat, seat);
  const l = levelOf(top.call);

  // First to speak for our side, after they opened.
  if (!ours.length && !theirs.length) {
    const s = strainOf(top.call);
    const best = suited[0]!;
    if (s !== 'n' && flat && h.points >= 15 && h.points <= 18 && h.long[s] >= 3 && can('1n'))
      return '1n';
    const over = lowest(best);
    if (h.long[best] >= 5 && best !== s && can(over) && levelOf(over) <= 3 && h.points <= 16) {
      const n = levelOf(over);
      if (
        h.points >= (n === 1 ? 8 : n === 2 ? 11 : 13) &&
        (n === 1 || h.long[best] >= 6 || h.points >= 13)
      )
        return over;
      const jump = `${n + 1}${best}` as Call;
      if (h.long[best] >= 6 && h.points >= 5 && n < 3 && can(jump)) return jump;
    }
    if (
      s !== 'n' &&
      l <= 3 &&
      can('x') &&
      h.points >= 11 + l &&
      (h.points >= 17 || (h.long[s] <= 2 && four.every((x) => x === s || h.long[x] >= 3)))
    )
      return 'x';
    return 'pass';
  }

  // Set answers.
  if (!ours.length && theirs.length === 1 && holding && open === pLast) {
    if (pLast.call === '1n' || pLast.call === '2n') {
      const up = pLast.call === '1n' ? 0 : 5;
      const major = suited.find((s) => !isMinor(s) && h.long[s] >= 5);
      if (h.points + up >= 10 && major) {
        const c = `${h.long[major] >= 6 ? 4 : 3}${major}` as Call;
        if (can(c)) return c;
      }
      const ask = lowest('c');
      if (h.points + up >= 8 && (h.long.h === 4 || h.long.s === 4) && ask) return ask;
      if (h.points + up >= 18) return '6n';
      if (h.points + up >= 10) return '3n';
      if (h.points >= 8 && can('2n')) return '2n';
      const weak = suited.find((s) => s !== 'c' && h.long[s] >= 5);
      return !up && h.points < 8 && weak && can(`2${weak}`) ? `2${weak}` : 'pass';
    }
    if (pLast.call === '2c') {
      const best = suited[0]!;
      const c = lowest(best);
      if (h.points >= 8 && h.long[best] >= 5 && can(c) && c !== '2d') return c;
      return h.points >= 8 && can('2n') ? '2n' : '2d';
    }
  }
  const nt =
    ours.length === 1 && ours[0] === open && (ours[0]!.call === '1n' || ours[0]!.call === '2n');
  if (
    nt &&
    holding &&
    pLast?.call === `${levelOf(ours[0]!.call) + 1}c` &&
    l === levelOf(pLast.call)
  ) {
    if (h.long.h >= 4) return `${l}h`;
    if (h.long.s >= 4) return `${l}s`;
    return `${l}d`;
  }

  // From here: what do the two hands have between them, and in which strain?
  const span = p.high - p.low;
  const between = h.points + p.low + (p.high > 24 ? 2 : Math.min(2, span / 2));
  const known = (s: Suit) => h.long[s] + p.long[s];
  const shortest = Math.min(...four.map((s) => h.long[s]));
  const majors = (['s', 'h'] as Suit[]).filter((s) => known(s) >= 8 && h.long[s] >= 2);
  const fit =
    majors.sort((a, b) => known(b) - known(a))[0] ??
    (['d', 'c'] as Suit[])
      .filter((s) => known(s) >= 8 && h.long[s] >= 3)
      .sort((a, b) => known(b) - known(a))[0];
  const total =
    between +
    (fit && h.long[fit] >= 3 ? Math.max(0, 3 - shortest) * (h.long[fit] >= 4 ? 1.5 : 1) : 0);
  const asks = pLast?.call === 'x' && theirs.length === 1 && !ours.length && !holding;
  const pMeans = pLast
    ? meaning(calls.slice(0, calls.indexOf(pLast)), pLast.seat, pLast.call)
    : undefined;
  const forced =
    !!pMeans?.forcing && calls.indexOf(pLast!) >= calls.length - 2 && calls.at(-1)!.call === 'pass';

  const target = (s: Strain): number => {
    const t = s === 'n' ? between : total;
    if (t >= 36.5) return 7;
    if (t >= 32.5) return 6;
    if (isMinor(s)) return t >= 28 ? 5 : t >= 23 ? 3 : 2;
    return t >= 25
      ? s === 'n'
        ? 3
        : 4
      : t >= 23 && span > 2 && !invited(calls, seat)
        ? s === 'n'
          ? 2
          : 3
        : s === 'n'
          ? 1
          : 2;
  };

  if (asks) {
    const s = strainOf(top.call) as Suit;
    const best = suited
      .filter((x) => x !== s)
      .sort((a, b) => h.long[b] + (isMinor(b) ? 0 : 0.5) - h.long[a] - (isMinor(a) ? 0 : 0.5))[0]!;
    if (h.points >= 12) {
      const c = (!isMinor(best) && h.long[best] >= 4 ? `4${best}` : '3n') as Call;
      if (can(c)) return c;
    }
    const cheap = lowest(best);
    if (
      cheap &&
      h.points >= 9 &&
      can(`${levelOf(cheap) + 1}${best}`) &&
      levelOf(cheap) < 4 &&
      h.long[best] >= 4
    )
      return `${levelOf(cheap) + 1}${best}`;
    if (cheap && levelOf(cheap) <= 4) return cheap;
    return 'pass';
  }

  // Their high contract, and we have most of the points: make them pay.
  if (!holding && can('x') && l >= 4 && !fit && between >= 23) return 'x';
  if (!holding && can('x') && l >= 5 && between >= 26) return 'x';

  if (fit) {
    let want = target(fit);
    let strain: Strain = fit;
    if (isMinor(fit) && want < 6 && between >= 25 && (flat || h.long[fit] < 6)) {
      strain = 'n';
      want = 3;
    }
    const c = `${want}${strain}` as Call;
    if (holding && strainOf(top.call) === strain && l >= want) return 'pass';
    if (can(c)) return c;
    // They're in the way: go as high as our trumps are long, and no higher.
    const cheap = lowest(strain);
    if (!holding && cheap && levelOf(cheap) <= Math.min(4, known(fit) - 6)) return cheap;
    if (holding && !forced)
      return l >= want &&
        strainOf(top.call) !== strain &&
        p.long[strainOf(top.call) as Suit] < 5 &&
        cheap &&
        levelOf(cheap) <= Math.max(3, want) &&
        h.long[strainOf(top.call) as Suit] < 2
        ? cheap
        : 'pass';
    if (holding && cheap && levelOf(cheap) <= 5) return cheap;
    return 'pass';
  }

  // No fit yet. Show a suit if there's room and it could matter; otherwise notrump.
  const first = !ours.length;
  if (between >= 24.5 && (flat || !first)) {
    const major =
      first &&
      suited.find(
        (s) =>
          !isMinor(s) &&
          h.long[s] >= 4 &&
          p.long[s] === 0 &&
          lowest(s) &&
          levelOf(lowest(s)!) === 1,
      );
    if (!major) {
      const want = target('n');
      const c = `${want}n` as Call;
      if (can(c)) return c;
      if (holding && l >= 3 && !forced) return 'pass';
    }
  }
  const mineShown = shown[seat]!;
  const fresh = suited.filter(
    (s) =>
      mineShown.long[s] < 4 &&
      p.long[s] < 4 &&
      can(lowest(s)) &&
      fits(h, say(lowest(s)!), 1) &&
      (first || levelOf(lowest(s)!) <= (h.points >= 16 ? 3 : 2)),
  );
  const again = suited.find((s) => mineShown.long[s] >= 3 && h.long[s] >= 6);
  const cheapNt = lowest('n');
  if (first) {
    if (h.points < 6) return forced && cheapNt ? cheapNt : 'pass';
    // Four-card suits go up the line; the longest one first.
    const top4 = fresh.filter((s) => h.long[s] >= Math.max(5, h.long[fresh[0]!]));
    const pick =
      top4[0] ??
      [...fresh]
        .sort((a, b) => four.indexOf(a) - four.indexOf(b))
        .sort((a, b) => levelOf(lowest(a)!) - levelOf(lowest(b)!))[0];
    if (pick) return lowest(pick)!;
    if (cheapNt && levelOf(cheapNt) === 1 && h.points <= 11) return cheapNt;
    if (between >= 23 && can('2n')) return '2n';
    return forced && cheapNt ? cheapNt : 'pass';
  }
  const waitsForMe =
    forced ||
    (p.high > 21 &&
      holding &&
      calls.at(-1)!.call === 'pass' &&
      theirs.length === 1 &&
      pMeans?.forcing);
  const strong = h.points >= mineShown.low + 4;
  if (again) {
    const c = lowest(again)!;
    const jump = `${levelOf(c) + 1}${again}` as Call;
    if (strong && can(jump) && levelOf(jump) <= 3) return jump;
    if ((waitsForMe || strong) && levelOf(c) <= 3) return c;
  }
  if (waitsForMe || strong) {
    const c = fresh[0] && lowest(fresh[0]);
    if (c && (levelOf(c) === 1 || strong || !flat)) return c;
    if (waitsForMe && cheapNt && levelOf(cheapNt) <= 3) return strong && can('2n') ? '2n' : cheapNt;
  }
  return 'pass';
}

/** Whether our side has already invited game: it's asked once, not back and forth. */
function invited(calls: Made[], seat: number) {
  return calls.some(
    (c, i) =>
      c.seat === seat &&
      isBid(c.call) &&
      /invites|8 or 9/i.test(meaning(calls.slice(0, i), seat, c.call).text),
  );
}
