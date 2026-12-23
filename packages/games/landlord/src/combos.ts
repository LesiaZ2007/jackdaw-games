import {
  BIG_JOKER,
  cardRank,
  MAX_STRAIGHT_RANK,
  rankLabel,
  SMALL_JOKER,
  type CardCode,
} from './cards';

export type ComboKind =
  | 'single'
  | 'pair'
  | 'triple'
  | 'triple-single'
  | 'triple-pair'
  | 'straight'
  | 'pair-straight'
  | 'airplane'
  | 'airplane-singles'
  | 'airplane-pairs'
  | 'four-two-singles'
  | 'four-two-pairs'
  | 'bomb'
  | 'rocket';

export interface Combo {
  kind: ComboKind;
  /** Primary comparison rank (highest rank for straights/airplanes, or core rank for others). */
  mainRank: number;
  /** Lowest rank of a sequence (straights, pair straights, airplanes). */
  lowRank?: number;
  /** Sequence length (number of singles/pairs/triples in the core run). */
  length: number;
  /** Total cards in the combination. */
  cardCount: number;
}

export function countRanks(cards: readonly CardCode[]): Map<number, number> {
  const m = new Map<number, number>();
  for (const c of cards) {
    const r = cardRank(c);
    m.set(r, (m.get(r) ?? 0) + 1);
  }
  return m;
}

function isConsecutive(sortedRanks: number[]): boolean {
  if (sortedRanks.length === 0) return false;
  if (sortedRanks[sortedRanks.length - 1]! > MAX_STRAIGHT_RANK) return false;
  for (let i = 1; i < sortedRanks.length; i++) {
    if (sortedRanks[i]! !== sortedRanks[i - 1]! + 1) return false;
  }
  return true;
}

function isRocket(cards: readonly CardCode[]): boolean {
  return (
    cards.length === 2 &&
    ((cards[0] === SMALL_JOKER && cards[1] === BIG_JOKER) ||
      (cards[0] === BIG_JOKER && cards[1] === SMALL_JOKER))
  );
}

/**
 * Find the highest-rank airplane core of exact length `k` inside `counts`
 * where the remaining cards match `wingMode` ('none' | 'singles' | 'pairs').
 * Note: For wingMode 'singles' or 'pairs', wings may use any cards outside the core.
 */
function findAirplane(
  counts: Map<number, number>,
  totalCards: number,
  wingMode: 'none' | 'singles' | 'pairs',
  requiredLength?: number,
): Combo | null {
  const perUnit = wingMode === 'none' ? 3 : wingMode === 'singles' ? 4 : 5;
  if (totalCards % perUnit !== 0) return null;
  const k = totalCards / perUnit;
  if (k < 2) return null;
  if (requiredLength !== undefined && k !== requiredLength) return null;

  const tripleCandidates: number[] = [];
  for (const [r, cnt] of counts) {
    if (cnt >= 3 && r <= MAX_STRAIGHT_RANK) tripleCandidates.push(r);
  }
  tripleCandidates.sort((a, b) => a - b);

  let best: Combo | null = null;
  for (let start = 0; start <= tripleCandidates.length - k; start++) {
    const slice = tripleCandidates.slice(start, start + k);
    if (!isConsecutive(slice)) continue;

    // Check remaining cards after taking 3 of each rank in slice.
    let ok: boolean;
    const rem = new Map(counts);
    for (const r of slice) {
      const left = rem.get(r)! - 3;
      if (left === 0) rem.delete(r);
      else rem.set(r, left);
    }

    if (wingMode === 'none') {
      ok = rem.size === 0;
    } else if (wingMode === 'singles') {
      // Loose cards may not hide a bomb or the rocket, nor finish a bomb begun in the plane.
      let remCount = 0;
      for (const cnt of rem.values()) remCount += cnt;
      ok =
        remCount === k &&
        !slice.some((r) => rem.has(r)) &&
        ![...rem.values()].includes(4) &&
        !(rem.has(16) && rem.has(17));
    } else {
      // One real pair each; four of a kind is a bomb, not two pairs.
      ok = rem.size === k && [...rem.values()].every((cnt) => cnt === 2);
    }

    if (ok) {
      const high = slice[slice.length - 1]!;
      if (!best || high > best.mainRank) {
        best = {
          kind:
            wingMode === 'none'
              ? 'airplane'
              : wingMode === 'singles'
                ? 'airplane-singles'
                : 'airplane-pairs',
          mainRank: high,
          lowRank: slice[0]!,
          length: k,
          cardCount: totalCards,
        };
      }
    }
  }
  return best;
}

/**
 * Identify all valid Dou Dizhu interpretations for a set of cards.
 * (Usually 0 or 1; rare cases like 333444555666 can be airplane of 4 or airplane-singles of 3.)
 */
export function classifyAll(cards: readonly CardCode[]): Combo[] {
  const n = cards.length;
  if (n === 0) return [];
  const counts = countRanks(cards);
  const entries = [...counts.entries()].sort((a, b) => a[0] - b[0]);
  const out: Combo[] = [];

  if (n === 1) {
    out.push({ kind: 'single', mainRank: entries[0]![0], length: 1, cardCount: 1 });
    return out;
  }

  if (isRocket(cards)) {
    out.push({ kind: 'rocket', mainRank: 17, length: 1, cardCount: 2 });
    return out;
  }

  if (n === 2) {
    if (entries.length === 1) {
      out.push({ kind: 'pair', mainRank: entries[0]![0], length: 1, cardCount: 2 });
    }
    return out;
  }

  if (n === 3) {
    if (entries.length === 1) {
      out.push({ kind: 'triple', mainRank: entries[0]![0], length: 1, cardCount: 3 });
    }
    return out;
  }

  if (n === 4) {
    if (entries.length === 1) {
      out.push({ kind: 'bomb', mainRank: entries[0]![0], length: 1, cardCount: 4 });
      return out;
    }
    const triple = entries.find(([, c]) => c === 3);
    if (triple) {
      out.push({ kind: 'triple-single', mainRank: triple[0], length: 1, cardCount: 4 });
    }
    return out;
  }

  if (n === 5) {
    const triple = entries.find(([, c]) => c === 3);
    const pair = entries.find(([, c]) => c === 2);
    if (triple && pair) {
      out.push({ kind: 'triple-pair', mainRank: triple[0], length: 1, cardCount: 5 });
    }
  }

  // Straight (5+ consecutive singles, max A)
  if (n >= 5 && entries.length === n) {
    const rs = entries.map(([r]) => r);
    if (isConsecutive(rs)) {
      out.push({
        kind: 'straight',
        mainRank: rs[rs.length - 1]!,
        lowRank: rs[0]!,
        length: n,
        cardCount: n,
      });
    }
  }

  // Pair straight (3+ consecutive pairs, max A)
  if (n >= 6 && n % 2 === 0 && entries.every(([, c]) => c === 2)) {
    const rs = entries.map(([r]) => r);
    if (rs.length >= 3 && isConsecutive(rs)) {
      out.push({
        kind: 'pair-straight',
        mainRank: rs[rs.length - 1]!,
        lowRank: rs[0]!,
        length: rs.length,
        cardCount: n,
      });
    }
  }

  // Pure airplane (2+ consecutive triples, max A)
  const purePlane = findAirplane(counts, n, 'none');
  if (purePlane) out.push(purePlane);

  // Airplane with singles
  const planeSingles = findAirplane(counts, n, 'singles');
  if (planeSingles) out.push(planeSingles);

  // Airplane with pairs
  const planePairs = findAirplane(counts, n, 'pairs');
  if (planePairs) out.push(planePairs);

  // Four with two singles (6 cards)
  if (n === 6) {
    const quad = [...entries].filter(([, c]) => c === 4).sort((a, b) => b[0] - a[0])[0];
    if (quad && !(counts.has(16) && counts.has(17))) {
      out.push({ kind: 'four-two-singles', mainRank: quad[0], length: 1, cardCount: 6 });
    }
  }

  // Four with two pairs (8 cards)
  if (n === 8) {
    const quads = [...entries].filter(([, c]) => c === 4).sort((a, b) => b[0] - a[0]);
    for (const quad of quads) {
      const others = entries.filter(([r]) => r !== quad[0]);
      if (others.length === 2 && others.every(([, c]) => c === 2)) {
        out.push({ kind: 'four-two-pairs', mainRank: quad[0], length: 1, cardCount: 8 });
        break;
      }
    }
  }

  return out;
}

/** Return the canonical combination for a set of cards, or null if not legal. */
export function classify(cards: readonly CardCode[]): Combo | null {
  const all = classifyAll(cards);
  return all[0] ?? null;
}

export function comboBeats(play: Combo, lead: Combo): boolean {
  if (play.kind === 'rocket') return true;
  if (lead.kind === 'rocket') return false;
  if (play.kind === 'bomb') {
    if (lead.kind === 'bomb') return play.mainRank > lead.mainRank;
    return true;
  }
  if (lead.kind === 'bomb') return false;
  return (
    play.kind === lead.kind &&
    play.length === lead.length &&
    play.cardCount === lead.cardCount &&
    play.mainRank > lead.mainRank
  );
}

/** Pick the best matching Combo interpretation for `cards` when answering `lead` (or leading). */
export function matchCombo(cards: readonly CardCode[], lead: Combo | null): Combo | null {
  const all = classifyAll(cards);
  if (all.length === 0) return null;
  if (!lead) return all[0]!;
  return all.find((c) => comboBeats(c, lead)) ?? all[0]!;
}

const pluralRank = (r: number): string => {
  const lbl = rankLabel(r);
  if (r === 16 || r === 17) return lbl;
  return lbl === '6' ? '6s' : `${lbl}s`;
};

export function describeCombo(c: Combo): string {
  switch (c.kind) {
    case 'single':
      return `Single ${rankLabel(c.mainRank)}`;
    case 'pair':
      return `Pair of ${pluralRank(c.mainRank)}`;
    case 'triple':
      return `Triple ${pluralRank(c.mainRank)}`;
    case 'triple-single':
      return `Triple ${pluralRank(c.mainRank)} with a single`;
    case 'triple-pair':
      return `Triple ${pluralRank(c.mainRank)} with a pair`;
    case 'straight':
      return `Straight, ${rankLabel(c.lowRank!)} to ${rankLabel(c.mainRank)}`;
    case 'pair-straight':
      return `Pair straight, ${rankLabel(c.lowRank!)} to ${rankLabel(c.mainRank)}`;
    case 'airplane':
      return `Airplane, ${rankLabel(c.lowRank!)} to ${rankLabel(c.mainRank)}`;
    case 'airplane-singles':
      return `Airplane with singles, ${rankLabel(c.lowRank!)} to ${rankLabel(c.mainRank)}`;
    case 'airplane-pairs':
      return `Airplane with pairs, ${rankLabel(c.lowRank!)} to ${rankLabel(c.mainRank)}`;
    case 'four-two-singles':
      return `Four ${pluralRank(c.mainRank)} with two singles`;
    case 'four-two-pairs':
      return `Four ${pluralRank(c.mainRank)} with two pairs`;
    case 'bomb':
      return `Bomb of ${pluralRank(c.mainRank)}`;
    case 'rocket':
      return 'Rocket (both jokers)';
  }
}

export function comboShortLabel(kind: ComboKind): string {
  switch (kind) {
    case 'single':
      return 'Single';
    case 'pair':
      return 'Pair';
    case 'triple':
      return 'Triple';
    case 'triple-single':
      return 'Triple + 1';
    case 'triple-pair':
      return 'Triple + pair';
    case 'straight':
      return 'Straight';
    case 'pair-straight':
      return 'Pair straight';
    case 'airplane':
      return 'Airplane';
    case 'airplane-singles':
      return 'Airplane + singles';
    case 'airplane-pairs':
      return 'Airplane + pairs';
    case 'four-two-singles':
      return 'Four + 2';
    case 'four-two-pairs':
      return 'Four + 2 pairs';
    case 'bomb':
      return 'Bomb';
    case 'rocket':
      return 'Rocket';
  }
}

/**
 * Explain clearly why a selection of cards can or cannot be played.
 * Powers the live status line under the player's hand.
 */
export function explainSelection(
  cards: readonly CardCode[],
  lead: Combo | null,
): { combo: Combo | null; legal: boolean; text: string } {
  if (cards.length === 0) {
    return {
      combo: null,
      legal: false,
      text: lead ? `Pick a hand to beat ${describeCombo(lead)}.` : 'Tap cards to build a play.',
    };
  }
  const all = classifyAll(cards);
  if (all.length === 0) {
    const counts = countRanks(cards);
    const hasTwoOrJoker = [...counts.keys()].some((r) => r > MAX_STRAIGHT_RANK);
    if (cards.length >= 5 && counts.size === cards.length && hasTwoOrJoker) {
      return {
        combo: null,
        legal: false,
        text: 'Straights cannot include 2 or jokers.',
      };
    }
    return {
      combo: null,
      legal: false,
      text: 'Not a valid combination.',
    };
  }

  const winning = lead ? all.find((c) => comboBeats(c, lead)) : all[0];
  if (winning) {
    return {
      combo: winning,
      legal: true,
      text: describeCombo(winning),
    };
  }

  const best = all.find((c) => c.kind === lead!.kind) ?? all[0]!;
  if (lead!.kind === 'rocket') {
    return {
      combo: best,
      legal: false,
      text: `${describeCombo(best)}. Nothing beats a rocket.`,
    };
  }
  if (lead!.kind === 'bomb' && best.kind !== 'bomb') {
    return {
      combo: best,
      legal: false,
      text: `${describeCombo(best)}. You need a higher bomb or rocket.`,
    };
  }
  if (best.kind !== lead!.kind) {
    return {
      combo: best,
      legal: false,
      text: `${describeCombo(best)}. To beat this: ${comboShortLabel(lead!.kind).toLowerCase()}, or a bomb.`,
    };
  }
  if (best.length !== lead!.length || best.cardCount !== lead!.cardCount) {
    return {
      combo: best,
      legal: false,
      text: `${describeCombo(best)}. It must match ${lead!.cardCount} cards.`,
    };
  }
  return {
    combo: best,
    legal: false,
    text: `${describeCombo(best)}. Too low to beat ${rankLabel(lead!.mainRank)}.`,
  };
}

/** Group cards in a hand by rank, ordered lowest to highest. */
export function groupByRank(hand: readonly CardCode[]): { rank: number; cards: CardCode[] }[] {
  const m = new Map<number, CardCode[]>();
  for (const c of hand) {
    const r = cardRank(c);
    const list = m.get(r);
    if (list) list.push(c);
    else m.set(r, [c]);
  }
  return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([rank, cards]) => ({ rank, cards }));
}

function pickWingsSingles(
  hand: readonly CardCode[],
  exclude: Set<CardCode>,
  needed: number,
): CardCode[] | null {
  // Prefer singletons, then pairs split, then triples; lowest ranks first; avoid splitting rocket/bombs if possible.
  const groups = groupByRank(hand.filter((c) => !exclude.has(c)));
  const candidates: CardCode[] = [];
  const hasRocket =
    hand.includes(SMALL_JOKER) &&
    hand.includes(BIG_JOKER) &&
    !exclude.has(SMALL_JOKER) &&
    !exclude.has(BIG_JOKER);

  // Order: singles (non-rocket) -> pairs -> triples -> rocket -> bombs
  for (const g of groups) {
    if (g.cards.length === 1 && !(hasRocket && g.rank >= 16)) candidates.push(...g.cards);
  }
  for (const g of groups) {
    if (g.cards.length === 2) candidates.push(...g.cards);
  }
  for (const g of groups) {
    if (g.cards.length === 3) candidates.push(...g.cards);
  }
  if (hasRocket) {
    for (const g of groups) if (g.rank >= 16) candidates.push(...g.cards);
  }
  for (const g of groups) {
    if (g.cards.length === 4) candidates.push(...g.cards);
  }
  if (candidates.length < needed) return null;
  return candidates.slice(0, needed);
}

function pickWingsPairs(
  hand: readonly CardCode[],
  exclude: Set<CardCode>,
  neededPairs: number,
): CardCode[] | null {
  const groups = groupByRank(hand.filter((c) => !exclude.has(c)));
  const pairs: CardCode[][] = [];
  // Prefer exact pairs, then triples split into a pair, avoid bombs.
  for (const g of groups) {
    if (g.cards.length === 2) pairs.push(g.cards.slice(0, 2));
  }
  for (const g of groups) {
    if (g.cards.length === 3) pairs.push(g.cards.slice(0, 2));
  }
  for (const g of groups) {
    if (g.cards.length === 4) {
      pairs.push(g.cards.slice(0, 2));
      pairs.push(g.cards.slice(2, 4));
    }
  }
  if (pairs.length < neededPairs) return null;
  return pairs.slice(0, neededPairs).flat();
}

/**
 * Enumerate reasonable legal plays that beat `lead` from `hand` (sorted weakest first).
 * Used both by the Hint button and the bots.
 */
export function findBeatingPlays(hand: readonly CardCode[], lead: Combo): CardCode[][] {
  const results: CardCode[][] = [];
  const groups = groupByRank(hand);
  const byRank = new Map(groups.map((g) => [g.rank, g.cards]));

  const addMatching = () => {
    switch (lead.kind) {
      case 'single':
        for (const g of groups) {
          if (g.rank > lead.mainRank) results.push([g.cards[0]!]);
        }
        break;
      case 'pair':
        for (const g of groups) {
          if (g.rank > lead.mainRank && g.cards.length >= 2) results.push(g.cards.slice(0, 2));
        }
        break;
      case 'triple':
        for (const g of groups) {
          if (g.rank > lead.mainRank && g.cards.length >= 3) results.push(g.cards.slice(0, 3));
        }
        break;
      case 'triple-single':
        for (const g of groups) {
          if (g.rank > lead.mainRank && g.cards.length >= 3) {
            const core = g.cards.slice(0, 3);
            const wing = pickWingsSingles(hand, new Set(core), 1);
            if (wing) results.push([...core, ...wing]);
          }
        }
        break;
      case 'triple-pair':
        for (const g of groups) {
          if (g.rank > lead.mainRank && g.cards.length >= 3) {
            const core = g.cards.slice(0, 3);
            const wing = pickWingsPairs(hand, new Set(core), 1);
            if (wing) results.push([...core, ...wing]);
          }
        }
        break;
      case 'straight': {
        const len = lead.length;
        for (let high = lead.mainRank + 1; high <= MAX_STRAIGHT_RANK; high++) {
          const low = high - len + 1;
          if (low < 3) continue;
          const cards: CardCode[] = [];
          let ok = true;
          for (let r = low; r <= high; r++) {
            const bucket = byRank.get(r);
            if (!bucket || bucket.length < 1) {
              ok = false;
              break;
            }
            cards.push(bucket[0]!);
          }
          if (ok) results.push(cards);
        }
        break;
      }
      case 'pair-straight': {
        const len = lead.length;
        for (let high = lead.mainRank + 1; high <= MAX_STRAIGHT_RANK; high++) {
          const low = high - len + 1;
          if (low < 3) continue;
          const cards: CardCode[] = [];
          let ok = true;
          for (let r = low; r <= high; r++) {
            const bucket = byRank.get(r);
            if (!bucket || bucket.length < 2) {
              ok = false;
              break;
            }
            cards.push(bucket[0]!, bucket[1]!);
          }
          if (ok) results.push(cards);
        }
        break;
      }
      case 'airplane':
      case 'airplane-singles':
      case 'airplane-pairs': {
        const len = lead.length;
        for (let high = lead.mainRank + 1; high <= MAX_STRAIGHT_RANK; high++) {
          const low = high - len + 1;
          if (low < 3) continue;
          const core: CardCode[] = [];
          let ok = true;
          for (let r = low; r <= high; r++) {
            const bucket = byRank.get(r);
            if (!bucket || bucket.length < 3) {
              ok = false;
              break;
            }
            core.push(bucket[0]!, bucket[1]!, bucket[2]!);
          }
          if (!ok) continue;
          if (lead.kind === 'airplane') {
            results.push(core);
          } else if (lead.kind === 'airplane-singles') {
            const wings = pickWingsSingles(hand, new Set(core), len);
            if (wings) results.push([...core, ...wings]);
          } else {
            const wings = pickWingsPairs(hand, new Set(core), len);
            if (wings) results.push([...core, ...wings]);
          }
        }
        break;
      }
      case 'four-two-singles':
        for (const g of groups) {
          if (g.rank > lead.mainRank && g.cards.length === 4) {
            const wings = pickWingsSingles(hand, new Set(g.cards), 2);
            if (wings) results.push([...g.cards, ...wings]);
          }
        }
        break;
      case 'four-two-pairs':
        for (const g of groups) {
          if (g.rank > lead.mainRank && g.cards.length === 4) {
            const wings = pickWingsPairs(hand, new Set(g.cards), 2);
            if (wings) results.push([...g.cards, ...wings]);
          }
        }
        break;
      case 'bomb':
      case 'rocket':
        break;
    }
  };

  if (lead.kind !== 'bomb' && lead.kind !== 'rocket') addMatching();

  if (lead.kind !== 'rocket') {
    for (const g of groups) {
      if (g.cards.length === 4 && (lead.kind !== 'bomb' || g.rank > lead.mainRank)) {
        results.push([...g.cards]);
      }
    }
    if (hand.includes(SMALL_JOKER) && hand.includes(BIG_JOKER)) {
      results.push([SMALL_JOKER, BIG_JOKER]);
    }
  }

  // Loose cards picked from a thin hand can form a bomb or rocket, which isn't a legal play.
  // and some shapes read two ways (444455 55 is two bombs, not a plane), so each must truly beat it.
  return results.filter((cards) => {
    const combo = matchCombo(cards, lead);
    return combo !== null && comboBeats(combo, lead);
  });
}
