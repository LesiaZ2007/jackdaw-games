import type { BotLevel, Rng } from '@jackdaw/engine';
import { BIG_JOKER, cardRank, MAX_STRAIGHT_RANK, RANK_TWO, SMALL_JOKER } from './cards';
import type { CardCode } from './cards';
import { classify, findBeatingPlays, groupByRank, type Combo } from './combos';
import type { LandlordAction, LandlordPlayerView } from './rules';

export interface HandGroup {
  combo: Combo;
  cards: CardCode[];
}

/**
 * Break a hand into coherent play groups (rocket, bombs, airplanes, straights,
 * pair straights, triples with wings, pairs, singles).
 * Used by normal and hard bots so they avoid shredding straights or bombs.
 */
export function decomposeHand(hand: readonly CardCode[]): HandGroup[] {
  const pool = new Set<CardCode>(hand);
  const groups: HandGroup[] = [];

  const takeCards = (cards: CardCode[]) => {
    for (const c of cards) pool.delete(c);
  };
  const remaining = () => [...pool];

  // 1. Rocket
  if (pool.has(SMALL_JOKER) && pool.has(BIG_JOKER)) {
    const cards: CardCode[] = [SMALL_JOKER, BIG_JOKER];
    groups.push({ combo: classify(cards)!, cards });
    takeCards(cards);
  }

  // 2. Bombs (4 of a kind)
  for (const g of groupByRank(remaining())) {
    if (g.cards.length === 4) {
      groups.push({ combo: classify(g.cards)!, cards: g.cards });
      takeCards(g.cards);
    }
  }

  // 3. Longest pure straights (5+) using only ranks with count <= 2 (avoid breaking triples).
  while (true) {
    const remGroups = groupByRank(remaining());
    const byRank = new Map(remGroups.map((g) => [g.rank, g.cards]));
    let bestRun: number[] = [];
    let cur: number[] = [];
    for (let r = 3; r <= MAX_STRAIGHT_RANK; r++) {
      const b = byRank.get(r);
      if (b && b.length >= 1 && b.length <= 2) {
        cur.push(r);
        if (cur.length > bestRun.length) bestRun = [...cur];
      } else {
        cur = [];
      }
    }
    if (bestRun.length < 5) break;
    // Trim trailing pair-ends only if the straight stays >= 5 and keeps pairs intact.
    while (bestRun.length > 5 && (byRank.get(bestRun[0]!)?.length ?? 0) === 2) {
      bestRun.shift();
    }
    while (bestRun.length > 5 && (byRank.get(bestRun[bestRun.length - 1]!)?.length ?? 0) === 2) {
      bestRun.pop();
    }
    const cards = bestRun.map((r) => byRank.get(r)![0]!);
    const combo = classify(cards);
    if (!combo) break;
    groups.push({ combo, cards });
    takeCards(cards);
  }

  // 4. Pair straights (3+ consecutive pairs)
  while (true) {
    const remGroups = groupByRank(remaining());
    const byRank = new Map(remGroups.map((g) => [g.rank, g.cards]));
    let bestRun: number[] = [];
    let cur: number[] = [];
    for (let r = 3; r <= MAX_STRAIGHT_RANK; r++) {
      const b = byRank.get(r);
      if (b && b.length === 2) {
        cur.push(r);
        if (cur.length > bestRun.length) bestRun = [...cur];
      } else {
        cur = [];
      }
    }
    if (bestRun.length < 3) break;
    const cards = bestRun.flatMap((r) => byRank.get(r)!.slice(0, 2));
    const combo = classify(cards);
    if (!combo) break;
    groups.push({ combo, cards });
    takeCards(cards);
  }

  // 5. Airplanes (2+ consecutive triples)
  while (true) {
    const remGroups = groupByRank(remaining());
    const byRank = new Map(remGroups.map((g) => [g.rank, g.cards]));
    let bestRun: number[] = [];
    let cur: number[] = [];
    for (let r = 3; r <= MAX_STRAIGHT_RANK; r++) {
      const b = byRank.get(r);
      if (b && b.length === 3) {
        cur.push(r);
        if (cur.length > bestRun.length) bestRun = [...cur];
      } else {
        cur = [];
      }
    }
    if (bestRun.length < 2) break;
    const cards = bestRun.flatMap((r) => byRank.get(r)!.slice(0, 3));
    const combo = classify(cards);
    if (!combo) break;
    groups.push({ combo, cards });
    takeCards(cards);
  }

  // 6. Remaining triples, pairs, singles
  const triples: CardCode[][] = [];
  const pairs: CardCode[][] = [];
  const singles: CardCode[][] = [];

  for (const g of groupByRank(remaining())) {
    if (g.cards.length === 3) triples.push(g.cards);
    else if (g.cards.length === 2) pairs.push(g.cards);
    else for (const c of g.cards) singles.push([c]);
  }

  // Attach low singles or low pairs to triples (and airplanes).
  const lowSingles = singles.filter((c) => cardRank(c[0]!) < RANK_TWO);
  const lowPairs = pairs.filter((c) => cardRank(c[0]!) < RANK_TWO);

  for (const t of triples) {
    if (lowSingles.length > 0 && lowSingles.length >= lowPairs.length) {
      const w = lowSingles.shift()!;
      const idx = singles.indexOf(w);
      if (idx >= 0) singles.splice(idx, 1);
      const cards = [...t, ...w];
      groups.push({ combo: classify(cards)!, cards });
    } else if (lowPairs.length > 0) {
      const w = lowPairs.shift()!;
      const idx = pairs.indexOf(w);
      if (idx >= 0) pairs.splice(idx, 1);
      const cards = [...t, ...w];
      groups.push({ combo: classify(cards)!, cards });
    } else {
      groups.push({ combo: classify(t)!, cards: t });
    }
  }

  for (const p of pairs) groups.push({ combo: classify(p)!, cards: p });
  for (const s of singles) groups.push({ combo: classify(s)!, cards: s });

  return groups;
}

/** Estimate hand strength for bidding (0..10+). */
export function evaluateBidStrength(hand: readonly CardCode[]): number {
  let score = 0;
  if (hand.includes(BIG_JOKER)) score += 3.5;
  if (hand.includes(SMALL_JOKER)) score += 2.5;
  if (hand.includes(BIG_JOKER) && hand.includes(SMALL_JOKER)) score += 1.5;
  for (const g of groupByRank(hand)) {
    if (g.cards.length === 4) score += 3.5;
    if (g.rank === RANK_TWO) score += g.cards.length * 1.5;
    if (g.rank === 14) score += g.cards.length * 0.6;
  }
  const plan = decomposeHand(hand);
  const turnsLeft = plan.length;
  if (turnsLeft <= 6) score += 2;
  else if (turnsLeft <= 7) score += 1;
  return score;
}

function chooseBid(v: LandlordPlayerView, level: BotLevel, rng: Rng): LandlordAction {
  const minBid = Math.max(1, v.highBid + 1);
  const mustBid = v.redeals >= 2 && v.ids[v.firstBidder] === v.me && v.highBid === 0;
  const strength = evaluateBidStrength(v.hand);

  let want = 0;
  if (strength >= 10.5) want = 3;
  else if (strength >= 7.5) want = 2;
  else if (strength >= 5.0) want = 1;

  if (level === 'easy' && rng.int(4) === 0) {
    want = rng.int(4); // occasionally bid randomly
  }

  if (want >= minBid && want <= 3) {
    return { type: 'bid', seq: v.seq, amount: want as 1 | 2 | 3 };
  }
  if (mustBid) {
    return { type: 'bid', seq: v.seq, amount: 1 };
  }
  return { type: 'bid', seq: v.seq, amount: 0 };
}

function chooseLead(v: LandlordPlayerView, me: string, level: BotLevel): CardCode[] {
  // If we can win in one play, always play the whole hand.
  const whole = classify(v.hand);
  if (whole) return [...v.hand];

  if (level === 'easy') {
    const groups = groupByRank(v.hand);
    return groups[0]!.cards;
  }

  const isFarmer = v.landlord !== null && me !== v.landlord;
  const mate = isFarmer ? v.ids.find((id) => id !== me && id !== v.landlord)! : null;
  const mateCount = mate ? (v.counts[mate] ?? 99) : 99;
  const landlordCount = v.landlord ? (v.counts[v.landlord] ?? 99) : 99;

  // Cooperate: if our farmer teammate is down to 1 card, feed them our lowest single!
  if (isFarmer && mateCount === 1) {
    const sorted = [...v.hand].sort((a, b) => cardRank(a) - cardRank(b));
    return [sorted[0]!];
  }
  // If our farmer teammate is down to 2 cards and we have a low pair, feed it.
  if (isFarmer && mateCount === 2) {
    const pair = groupByRank(v.hand).find((g) => g.cards.length === 2 && g.rank < RANK_TWO);
    if (pair) return pair.cards;
  }

  const plan = decomposeHand(v.hand);
  // Separate bombs/rocket so we save them for late game.
  const regular = plan.filter((g) => g.combo.kind !== 'bomb' && g.combo.kind !== 'rocket');
  const pool = regular.length > 0 ? regular : plan;

  // Hard bot: if the opponent is down to 1 card, prefer leading a multi-card group instead of a low single.
  if (level === 'hard' && !isFarmer) {
    const oppMin = Math.min(...v.ids.filter((id) => id !== me).map((id) => v.counts[id] ?? 99));
    if (oppMin === 1) {
      const multi = pool.filter((g) => g.cards.length >= 2);
      if (multi.length > 0) {
        multi.sort((a, b) => a.combo.mainRank - b.combo.mainRank);
        return multi[0]!.cards;
      }
      // Lead highest single to block.
      const singles = [...pool].sort((a, b) => b.combo.mainRank - a.combo.mainRank);
      return singles[0]!.cards;
    }
  }
  if (level === 'hard' && isFarmer && landlordCount === 1) {
    const multi = pool.filter((g) => g.cards.length >= 2);
    if (multi.length > 0) {
      multi.sort((a, b) => a.combo.mainRank - b.combo.mainRank);
      return multi[0]!.cards;
    }
  }

  // Prefer shedding long/awkward low combos (straights, pair straights, airplanes, triples), then low pairs, then low singles.
  const kindOrder = (k: Combo['kind']) => {
    if (k === 'airplane-pairs' || k === 'airplane-singles' || k === 'airplane') return 0;
    if (k === 'straight' || k === 'pair-straight') return 1;
    if (k === 'triple-pair' || k === 'triple-single' || k === 'triple') return 2;
    if (k === 'pair') return 3;
    if (k === 'single') return 4;
    return 5;
  };
  pool.sort(
    (a, b) =>
      kindOrder(a.combo.kind) - kindOrder(b.combo.kind) || a.combo.mainRank - b.combo.mainRank,
  );
  return pool[0]!.cards;
}

function chooseFollow(
  v: LandlordPlayerView,
  me: string,
  lead: Combo,
  level: BotLevel,
): CardCode[] | null {
  const candidates = findBeatingPlays(v.hand, lead);
  if (candidates.length === 0) return null;

  // Always finish if one play empties the hand.
  const finish = candidates.find((c) => c.length === v.hand.length);
  if (finish) return finish;

  const isFarmer = v.landlord !== null && me !== v.landlord;
  const lastBy = v.lastPlay?.by ?? null;
  const matePlayed = isFarmer && lastBy !== null && lastBy !== v.landlord && lastBy !== me;
  const lastByCount = lastBy ? (v.counts[lastBy] ?? 99) : 99;

  if (level === 'easy') {
    return candidates[0]!;
  }

  // Farmer cooperation: usually let your teammate hold the trick when they play strongly or are almost out.
  if (matePlayed) {
    if (lastByCount <= 2) return null;
    if (lead.kind === 'bomb' || lead.kind === 'rocket') return null;
    if (lead.mainRank >= 12) return null; // Queen or higher holds safely
    if (lead.kind !== 'single' && lead.kind !== 'pair') return null;
  }

  const plan = decomposeHand(v.hand);
  const nonBomb = candidates.filter((c) => {
    const k = classify(c)?.kind;
    return k !== 'bomb' && k !== 'rocket';
  });

  // Check if a non-bomb candidate matches one of our planned groups cleanly (doesn't break groups).
  const keyOf = (cards: CardCode[]) => [...cards].sort().join(',');
  const plannedKeys = new Set(plan.map((g) => keyOf(g.cards)));
  const clean = nonBomb.filter((c) => plannedKeys.has(keyOf(c)));

  const landlordCount = v.landlord ? (v.counts[v.landlord] ?? 99) : 99;
  const urgent = isFarmer
    ? lastBy === v.landlord && landlordCount <= 4
    : v.ids.some((id) => id !== me && (v.counts[id] ?? 99) <= 3);

  if (clean.length > 0) {
    // Among clean group plays, take the weakest that beats the lead.
    return clean[0]!;
  }

  if (nonBomb.length > 0) {
    // Avoid wasting 2 or jokers on a teammate's low lead.
    if (matePlayed) {
      const modest = nonBomb.filter((c) => (classify(c)?.mainRank ?? 99) <= 13);
      return modest[0] ?? null;
    }
    // Hard bot: preserve bombs/jokers/2s unless urgent or near endgame.
    if (level === 'hard' && !urgent && v.hand.length > 6) {
      const c0 = classify(nonBomb[0]!);
      if (c0 && c0.mainRank >= 16 && lead.mainRank < 14) return null;
    }
    return nonBomb[0]!;
  }

  // Only bombs/rocket left: use them if urgent, opponent is low, or we have <= 2 groups left.
  if (urgent || plan.length <= 2 || (!matePlayed && v.hand.length <= 6)) {
    return candidates[0]!;
  }
  return null;
}

/** Suggest a sensible legal play for the Hint button. */
export function hintPlay(v: LandlordPlayerView): CardCode[] | null {
  if (v.phase !== 'play' || v.turn !== v.me) return null;
  if (!v.lastPlay) {
    // Return a quick winning play or lowest decomposed group.
    return chooseLead(v, v.me, 'normal');
  }
  const candidates = findBeatingPlays(v.hand, v.lastPlay.combo);
  if (candidates.length === 0) return null;
  const finish = candidates.find((c) => c.length === v.hand.length);
  if (finish) return finish;
  const plan = decomposeHand(v.hand);
  const keyOf = (cards: CardCode[]) => [...cards].sort().join(',');
  const plannedKeys = new Set(plan.map((g) => keyOf(g.cards)));
  const clean = candidates.filter((c) => plannedKeys.has(keyOf(c)));
  return clean[0] ?? candidates[0]!;
}

export function chooseMove(
  v: LandlordPlayerView,
  playerId: string,
  level: BotLevel,
  rng: Rng,
): LandlordAction | null {
  if (v.phase === 'over' || v.turn !== playerId) return null;
  if (v.phase === 'bid') return chooseBid(v, level, rng);
  if (!v.lastPlay) {
    return { type: 'play', seq: v.seq, cards: chooseLead(v, playerId, level) };
  }
  const cards = chooseFollow(v, playerId, v.lastPlay.combo, level);
  if (!cards) return { type: 'pass', seq: v.seq };
  return { type: 'play', seq: v.seq, cards };
}
