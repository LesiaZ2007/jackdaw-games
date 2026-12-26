import { ckYield } from '../../ck';
import { layoutOf, type CatanTableView, type CatanView } from '../../rules';
import { CARDS, YIELD, countCards, type Card, type Cards } from '../../types';

/**
 * Which cards have just moved, from two public tables one after the other. A card is only named
 * when everyone can work out what it was (the dice, a trade, a build paid to the bank); a stolen
 * card, a drawn card or a discard is face down, except your own robbery, which your own view tells.
 */

export type Place = { seat: string } | { tile: number } | { bank: true };

export interface CardMove {
  /** What it is, or null for a card nobody else may see. */
  card: Card | null;
  /** A development or progress card, always face down. */
  drawn?: boolean;
  from: Place;
  to: Place;
  /** The robber's (or pirate's) tile, when it is snatched. */
  via?: number;
}

/** What the comparison reads: nothing here is hidden from anyone. */
export type CardTable = Pick<
  CatanTableView,
  | 'size'
  | 'board'
  | 'buildings'
  | 'robber'
  | 'dice'
  | 'rollSeq'
  | 'turnSeq'
  | 'produced'
  | 'handCounts'
  | 'devCounts'
  | 'bank'
  | 'deckLeft'
  | 'robbery'
  | 'monopoly'
  | 'phase'
  | 'log'
  | 'ck'
  | 'sea'
>;

/** Of one kind from one place to another, this many are drawn at most. */
const SAME = 3;
/** And this many in all, so a big roll is still quick. */
const MOST = 18;

const BANK: Place = { bank: true };

/** The log lines `b` has that `a` had not: both show only the last few. */
export function newLines(a: CardTable['log'], b: CardTable['log']): CardTable['log'] {
  const id = (e: CardTable['log'][number]) => `${e.round}|${e.actor}|${e.text}`;
  const old = a.map(id);
  const now = b.map(id);
  for (let k = 0; k <= now.length; k++) {
    const kept = now.slice(0, now.length - k);
    if (kept.length <= old.length && kept.every((x, i) => x === old[old.length - kept.length + i]))
      return b.slice(b.length - k);
  }
  return b;
}

/** "2 brick and 1 ore" as cards. */
function cardsIn(text: string): Partial<Cards> {
  const out: Partial<Cards> = {};
  for (const [, n, r] of text.matchAll(/(\d+) ([a-z]+)/g))
    if ((CARDS as readonly string[]).includes(r!)) out[r as Card] = Number(n);
  return out;
}

export function cardMoves(
  a: CardTable,
  b: CardTable,
  stolen: CatanView['stolen'] = null,
): CardMove[] {
  // A new game, or a screen that has been away: nothing to show.
  if (b.turnSeq < a.turnSeq || b.turnSeq > a.turnSeq + 1) return [];
  if (b.rollSeq < a.rollSeq || b.rollSeq > a.rollSeq + 1) return [];
  if (b.phase === 'over' && a.phase === 'over') return [];

  const L = layoutOf(b);
  const moves: CardMove[] = [];
  // What the bank and each hand gained that the moves below don't yet explain.
  const seats = Object.keys(b.handCounts);
  const hands = Object.fromEntries(
    seats.map((p) => [p, b.handCounts[p]! - (a.handCounts[p] ?? 0)]),
  );
  const bank = Object.fromEntries(CARDS.map((r) => [r, b.bank[r] - a.bank[r]])) as Cards;

  const pass = (from: Place, to: Place, cards: Partial<Cards>) => {
    for (const r of CARDS) {
      const n = cards[r] ?? 0;
      if (!n) continue;
      for (let i = 0; i < Math.min(n, SAME); i++) moves.push({ card: r, from, to });
      if ('seat' in from) hands[from.seat]! += n;
      else bank[r] += n;
      if ('seat' in to) hands[to.seat]! -= n;
      else bank[r] -= n;
    }
  };

  // The dice: from each paying land beside a building of theirs.
  if (b.rollSeq === a.rollSeq + 1 && b.dice) {
    const total = b.dice[0] + b.dice[1];
    for (const [pid, got] of Object.entries(b.produced)) {
      for (const r of CARDS) {
        let left = got[r] ?? 0;
        b.board.tiles.forEach((t, i) => {
          if (t.number !== total || i === a.robber) return;
          for (const c of L.tiles[i]!.corners) {
            const home = b.buildings[c];
            if (home?.owner !== pid || !left) continue;
            const pays = b.ck
              ? (ckYield(t.terrain, home.city)[r] ?? 0)
              : YIELD[t.terrain] === r
                ? home.city
                  ? 2
                  : 1
                : 0;
            const n = Math.min(left, pays);
            pass({ tile: i }, { seat: pid }, { [r]: n });
            left -= n;
          }
        });
        pass(BANK, { seat: pid }, { [r]: left });
      }
    }
  }

  const lines = newLines(a.log, b.log);
  for (const { actor, text } of lines) {
    const swap = actor && /^\{actor\} traded (.+)$/.exec(text)?.[1];
    if (!swap || !(actor in hands)) continue;
    const me = { seat: actor };
    const toBank = swap.split(' to the bank for ');
    if (toBank.length === 2) {
      pass(me, BANK, cardsIn(toBank[0]!));
      pass(BANK, me, cardsIn(toBank[1]!));
      continue;
    }
    const deal = /^(.+) for (.+) with \{(.+)\}$/.exec(swap);
    if (!deal || !(deal[3]! in hands)) continue;
    const them = { seat: deal[3]! };
    pass(me, them, cardsIn(deal[1]!));
    pass(them, me, cardsIn(deal[2]!));
  }

  const rob = b.robbery;
  if (rob && rob.seq !== a.robbery?.seq && rob.took && rob.victim) {
    const tile = rob.pirate ? b.sea?.pirate : b.robber;
    moves.push({
      card: stolen?.seq === rob.seq ? stolen.resource : null,
      from: { seat: rob.victim },
      to: { seat: rob.thief },
      ...(tile !== null && tile !== undefined && tile >= 0 ? { via: tile } : {}),
    });
    hands[rob.victim]!++;
    hands[rob.thief]!--;
  }

  const mono = b.monopoly;
  if (mono && mono.seq !== a.monopoly?.seq) {
    for (const p of seats)
      if (p !== mono.pid && hands[p]! < 0)
        pass({ seat: p }, { seat: mono.pid }, { [mono.resource]: -hands[p]! });
  }

  // Whatever is left was paid to the bank, or taken from it.
  const discarded = lines.some((e) => e.text.startsWith('{actor} discarded'));
  const changed = seats.filter((p) => hands[p]);
  const one = changed.length === 1 && !discarded ? changed[0]! : null;
  const due = one ? -hands[one]! : 0;
  const paid = CARDS.filter((r) => bank[r] * Math.sign(due) > 0);
  const known =
    one !== null &&
    paid.reduce((n, r) => n + bank[r], 0) === due &&
    CARDS.every((r) => !bank[r] || paid.includes(r));
  if (known) {
    const cards = Object.fromEntries(paid.map((r) => [r, Math.abs(bank[r])])) as Partial<Cards>;
    if (due > 0) pass({ seat: one }, BANK, cards);
    else {
      // The second settlement takes its first cards from the lands around it.
      const site =
        a.phase === 'setup'
          ? Object.keys(b.buildings).find((c) => !a.buildings[c] && b.buildings[c]!.owner === one)
          : undefined;
      for (const i of site ? L.corners[site]!.tiles : []) {
        const r = YIELD[b.board.tiles[i]!.terrain];
        if (r && cards[r]) {
          pass({ tile: i }, { seat: one }, { [r]: 1 });
          cards[r]--;
        }
      }
      if (countCards(cards)) pass(BANK, { seat: one }, cards);
    }
  } else {
    // Seen to have gone, but not which.
    for (const p of changed)
      if (hands[p]! < 0)
        for (let i = 0; i < Math.min(-hands[p]!, SAME + 1); i++)
          moves.push({ card: null, from: { seat: p }, to: BANK });
  }

  const drew = (p: string) =>
    b.ck && a.ck
      ? b.ck.progressCounts[p]! - a.ck.progressCounts[p]!
      : b.deckLeft < a.deckLeft
        ? b.devCounts[p]! - a.devCounts[p]!
        : 0;
  for (const p of seats)
    for (let i = 0; i < Math.min(drew(p), 2); i++)
      moves.push({ card: null, drawn: true, from: BANK, to: { seat: p } });

  return moves.slice(0, MOST);
}
