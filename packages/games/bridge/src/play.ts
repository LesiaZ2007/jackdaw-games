import type { Rng } from '@jackdaw/engine';
import { deck, rank, suits, suit, type Code, type Play } from '@jackdaw/cards';
import type { Strain } from './score';

/** Cards as numbers, thirteen to a suit, so a hand can be played out thousands of times a move. */
const num = (c: Code) => suits.indexOf(suit(c)) * 13 + rank(c) - 2;
const codes = Object.fromEntries(deck().map((c) => [num(c), c])) as Record<number, Code>;
const suitOf = (c: number) => (c / 13) | 0;

export interface Known {
  /** The seat to play, and the cards it may play. */
  seat: number;
  legal: Code[];
  /** The hands this player can see, by seat: their own, and dummy's or their partner's. */
  hands: (Code[] | null)[];
  /** How many cards each seat still holds. */
  counts: number[];
  /** Every finished trick, and the one on the table, by seat. */
  tricks: Play[][];
  trick: Play[];
  seatOf: (id: string) => number;
  strain: Strain;
}

/** What a sensible player does without thinking long: used to play the rest of a deal out. */
function quick(
  hands: number[][],
  seat: number,
  trick: number[],
  leader: number,
  trump: number,
  rng: Rng,
) {
  const hand = hands[seat]!;
  if (hand.length === 1) return hand[0]!;
  if (!trick.length) {
    // A card nobody can beat, else something low.
    for (const c of hand) {
      const s = suitOf(c);
      let top = true;
      for (const other of hands) for (const x of other) if (suitOf(x) === s && x > c) top = false;
      if (top && (s === trump || trump < 0 || rng.next() < 0.7)) return c;
    }
    const pick = suitOf(hand[rng.int(hand.length)]!);
    let low = 99;
    for (const c of hand) if (suitOf(c) === pick && c < low) low = c;
    return low;
  }
  const led = suitOf(trick[0]!);
  let best = trick[0]!;
  let by = 0;
  for (let i = 1; i < trick.length; i++) {
    const c = trick[i]!;
    if (suitOf(c) === suitOf(best) ? c > best : suitOf(c) === trump) {
      best = c;
      by = i;
    }
  }
  const ours = (leader + by - seat) % 2 === 0;
  const last = trick.length === 3;
  let low = -1;
  let win = -1;
  let high = -1;
  for (const c of hand) {
    if (suitOf(c) !== led) continue;
    if (low < 0 || c < low) low = c;
    if (c > high) high = c;
    if (suitOf(best) === led && c > best && (win < 0 || c < win)) win = c;
  }
  if (low >= 0) {
    if (win < 0 || (ours && (last || best % 13 > 8))) return low;
    if (last) return win;
    return trick.length === 1 && high % 13 < 11 ? low : high;
  }
  if (trump >= 0 && !ours) {
    let ruff = -1;
    for (const c of hand)
      if (suitOf(c) === trump && (suitOf(best) !== trump || c > best) && (ruff < 0 || c < ruff))
        ruff = c;
    if (ruff >= 0) return ruff;
  }
  let away = -1;
  for (const c of hand) if (suitOf(c) !== trump && (away < 0 || c % 13 < away % 13)) away = c;
  return away < 0 ? hand[0]! : away;
}

/** Plays a deal to its end and counts the tricks this seat's side takes. */
function finish(
  hands: number[][],
  seat: number,
  card: number,
  trick: number[],
  leader: number,
  trump: number,
  rng: Rng,
) {
  let taken = 0;
  let turn = seat;
  let next: number | null = card;
  const table = [...trick];
  for (;;) {
    const c: number = next ?? quick(hands, turn, table, leader, trump, rng);
    next = null;
    const hand = hands[turn]!;
    hand.splice(hand.indexOf(c), 1);
    table.push(c);
    turn = (turn + 1) % 4;
    if (table.length < 4) continue;
    let best = table[0]!;
    let by = 0;
    for (let i = 1; i < 4; i++) {
      const x = table[i]!;
      if (suitOf(x) === suitOf(best) ? x > best : suitOf(x) === trump) {
        best = x;
        by = i;
      }
    }
    leader = turn = (leader + by) % 4;
    if ((leader - seat) % 2 === 0) taken++;
    table.length = 0;
    if (!hands[turn]!.length) return taken;
  }
}

/** Deals the unseen cards out as they could lie: right numbers, and nobody holding a suit they've shown out of. */
function layOut(k: Known, hidden: number[], out: boolean[][], rng: Rng) {
  const cards = rng.shuffle(hidden);
  const blind = [0, 1, 2, 3].filter((s) => !k.hands[s]);
  const hands = k.hands.map((h) => (h ? h.map(num) : []));
  // Whatever only one of them can hold goes first.
  cards.sort(
    (a, b) =>
      blind.filter((s) => out[s]![suitOf(b)]).length -
      blind.filter((s) => out[s]![suitOf(a)]).length,
  );
  for (const c of cards) {
    const room = blind.filter((s) => hands[s]!.length < k.counts[s]!);
    const may = room.filter((s) => !out[s]![suitOf(c)]);
    const from = may.length ? may : room;
    // The emptier hand is likelier to hold it.
    const gaps = from.map((s) => k.counts[s]! - hands[s]!.length);
    let at = rng.int(gaps.reduce((a, b) => a + b, 0));
    const who = from[gaps.findIndex((g) => (at -= g) < 0)]!;
    hands[who]!.push(c);
  }
  return hands;
}

/** The card that takes the most tricks over many ways the hidden cards could lie. */
export function think(k: Known, rng: Rng, deals: number): Code {
  if (k.legal.length === 1) return k.legal[0]!;
  const trump = k.strain === 'n' ? -1 : suits.indexOf(k.strain);
  const seen = new Set<Code>([...k.tricks.flat(), ...k.trick].map((p) => p.card));
  for (const h of k.hands) h?.forEach((c) => seen.add(c));
  const hidden = deck()
    .filter((c) => !seen.has(c))
    .map(num);
  const out = [0, 1, 2, 3].map(() => [false, false, false, false]);
  for (const t of [...k.tricks, k.trick])
    for (const p of t)
      if (suit(p.card) !== suit(t[0]!.card))
        out[k.seatOf(p.by)]![suits.indexOf(suit(t[0]!.card))] = true;
  const legal = k.legal.map(num);
  // Neighbors in one hand take the same tricks, so only the lowest of them is tried.
  const tries = legal.filter((c) => !legal.includes(c - 1) || c % 13 === 0);
  const trick = k.trick.map((p) => num(p.card));
  const leader = k.trick.length ? k.seatOf(k.trick[0]!.by) : k.seat;
  const score = tries.map(() => 0);
  for (let i = 0; i < deals; i++) {
    const hands = layOut(k, hidden, out, rng);
    tries.forEach((c, j) => {
      score[j]! += finish(
        hands.map((h) => [...h]),
        k.seat,
        c,
        trick,
        leader,
        trump,
        rng,
      );
    });
  }
  // Of cards that do as well, the cheapest.
  let best = 0;
  tries.forEach((c, j) => {
    const gain = score[j]! - score[best]!;
    if (
      gain > deals * 0.02 ||
      (gain > -deals * 0.02 && c % 13 < tries[best]! % 13 && suitOf(c) !== trump)
    )
      best = j;
  });
  return codes[tries[best]!]!;
}
