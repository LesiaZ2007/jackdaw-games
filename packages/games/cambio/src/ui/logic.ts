import type { Outcome } from '@jackdaw/ui';
import {
  DEFAULT_HOUSE,
  cardName,
  cardOf,
  housePower,
  isJoker,
  type House,
  type PowerKind,
} from '../cards';
import { type CambioPlayerView, type CambioTableView, type Move, type RoundResult } from '../rules';

type Name = (id: string) => string;

export const SLOT_NAME = [
  'top left',
  'top right',
  'bottom left',
  'bottom right',
  'extra, top',
  'extra, bottom',
] as const;

/** How many places a player's grid has: four, or more once a wrong throw has added a card. */
export const places = (t: CambioTableView, id: string) =>
  Math.max(4, (t.hands?.[id] ?? t.filled[id] ?? []).length);

const WORD: Record<number, string> = { 1: 'Ace', 11: 'Jack', 12: 'Queen', 13: 'King' };
/** A card's rank in words: "8", "Queen", "joker". */
export const rankWord = (id: number) =>
  isJoker(id) ? 'joker' : (WORD[cardOf(id).rank] ?? String(cardOf(id).rank));

/** Cards you've picked so far for a swap. */
export type Sel = { mine: number | null; player: string | null; slot: number | null };

/** What discarding a drawn card with this power does, for the button. */
export const DISCARD_LABEL: Record<PowerKind, string> = {
  peek: 'Throw it and peek',
  spy: 'Throw it and spy',
  swap: 'Throw it and swap',
  king: 'Throw it and look',
};

export const discardLabel = (kind: PowerKind | null) => (kind ? DISCARD_LABEL[kind] : 'Throw it');

/** The word stamped across the table while a power is used. */
export const STAMP: Record<PowerKind, string> = {
  peek: 'Peek',
  spy: 'Spy',
  swap: 'Swap',
  king: 'King',
};

export function roundLine(t: CambioTableView): string {
  if (t.rounds > 0) return `Round ${t.round} of ${t.rounds}`;
  return `Round ${t.round} · first to ${t.target}`;
}

/** The seats after `me` in turn order (or from the first seat, for a screen with no seat). */
export function around(players: string[], me?: string | null): string[] {
  const start = me && players.includes(me) ? players.indexOf(me) : 0;
  return players.map((_, k) => players[(start + k) % players.length]!);
}

/** Who is up and what they're doing, in one line. `me` makes it "Your turn". */
export function statusLine(t: CambioTableView, me: string | null, name: Name): string {
  if (t.phase === 'peek') {
    const left = t.players.filter((id) => !t.ready.includes(id));
    if (me && left.includes(me))
      return t.house.peekSlots.length === 1 ? 'Remember this card' : 'Remember these two';
    if (left.length === 0) return 'Here we go';
    return `Waiting for ${left.map(name).join(', ')}`;
  }
  if (t.phase === 'scoring') return `Round ${t.round} scored`;
  if (t.phase === 'over') return 'Game over';
  if (!t.toAct) return '';
  if (t.toAct === me) return 'Your turn';
  const who = name(t.toAct);
  if (t.step === 'start') return `${who} is choosing a move`;
  if (t.step === 'held') {
    return t.holding?.from === 'discard' ? `${who} is placing a card` : `${who} is choosing a card`;
  }
  if (t.step === 'king') return `${who} is deciding whether to swap`;
  switch (t.power?.kind) {
    case 'peek':
      return `${who} is peeking at a card`;
    case 'spy':
      return `${who} is spying on a card`;
    case 'swap':
      return `${who} is swapping cards`;
    case 'king':
      return `${who} is using a King`;
    default:
      return `${who} is playing`;
  }
}

/** One line of the play by play. */
export function moveLine(m: Move, name: Name, me?: string | null): string {
  const who = m.player === me ? 'You' : name(m.player);
  const of = (id?: string) => (id === me ? 'your' : `${id ? name(id) : 'someone'}’s`);
  const late = m.late ? ' (out of time)' : '';
  switch (m.kind) {
    case 'call':
      return `${who} called Cambio${late}`;
    case 'draw':
      return `${who} drew from the stock${late}`;
    case 'take':
      return `${who} took the ${m.card !== undefined ? cardName(m.card) : 'top card'}${late}`;
    case 'keep':
      return `${who} swapped a card in and discarded the ${m.card !== undefined ? cardName(m.card) : 'old card'}${late}`;
    case 'discard':
      return `${who} discarded the ${m.card !== undefined ? cardName(m.card) : 'card'}${late}`;
    case 'peek':
      return `${who} peeked at ${m.player === me ? 'one of your own' : 'one of their own'}${late}`;
    case 'spy':
      return `${who} looked at one of ${of(m.target)} cards${late}`;
    case 'swap':
    case 'kingSwap':
      return `${who} swapped a card with ${m.target === me ? 'you' : m.target ? name(m.target) : 'someone'}${late}`;
    case 'look':
      return `${who} looked at one of ${of(m.target)} cards and one of ${m.player === me ? 'your' : 'their'} own${late}`;
    case 'kingKeep':
      return `${who} left both cards${late}`;
    case 'skip':
      return `${who} skipped the power${late}`;
    case 'match':
      return `${who} threw a match: the ${m.card !== undefined ? cardName(m.card) : 'same card'}`;
    case 'miss':
      return `${who} threw the ${m.card !== undefined ? cardName(m.card) : 'wrong card'}. No match: one more card`;
    case 'shuffle':
      return 'The discards were shuffled back into the stock';
  }
}

/** The slot keys (owner:slot) the newest move looked at, for the eye stamps. */
export function eyesOf(t: CambioTableView): Map<string, string> {
  const eyes = new Map<string, string>();
  const m = t.moves[t.moves.length - 1];
  if (!m || t.phase !== 'play') return eyes;
  if (m.kind === 'peek' && m.slot !== undefined) eyes.set(`${m.player}:${m.slot}`, m.player);
  if (m.kind === 'spy' && m.target && m.targetSlot !== undefined)
    eyes.set(`${m.target}:${m.targetSlot}`, m.player);
  if (m.kind === 'look') {
    if (m.slot !== undefined) eyes.set(`${m.player}:${m.slot}`, m.player);
    if (m.target && m.targetSlot !== undefined) eyes.set(`${m.target}:${m.targetSlot}`, m.player);
  }
  return eyes;
}

/** A number with a proper minus sign. */
export const num = (n: number) => (n < 0 ? `−${-n}` : String(n));
/** A change in score: +10, or −5. */
export const delta = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);

/** How the round's scoring worked, spelled out for the caller. */
export function ruleLine(
  r: RoundResult,
  name: Name,
  me?: string | null,
  house: House = DEFAULT_HOUSE,
): string {
  if (r.out) return `${r.out === me ? 'You' : name(r.out)} got rid of every card and won the round`;
  const caller = r.caller === me ? 'You' : name(r.caller);
  const mine = r.totals[r.caller]!;
  const got = r.scored[r.caller]!;
  const others = Object.keys(r.totals).filter((id) => id !== r.caller);
  const low = Math.min(...others.map((id) => r.totals[id]!));
  if (r.callerWon) {
    const tied = low === mine;
    return `${caller} called and ${tied ? 'tied for' : 'had'} the lowest: ${num(got)}`;
  }
  const beat = others.filter((id) => r.totals[id] === low)[0]!;
  const rival = beat === me ? 'you' : name(beat);
  const lead = `${caller} called but ${rival} ${beat === me ? 'were' : 'was'} lower:`;
  if (house.penalty === 'double')
    return mine > 0
      ? `${lead} ${num(mine)} doubled: ${num(got)}`
      : `${lead} ${num(mine)}, and doubling can’t make it worse`;
  return `${lead} ${num(mine)} + ${house.penalty}`;
}

/** A line for players who landed on exactly 100 and went back to 50, or null. */
export function dropLine(r: RoundResult, name: Name, me?: string | null): string | null {
  if (!r.dropped?.length) return null;
  const who = r.dropped.map((id) => (id === me ? 'You' : name(id)));
  return `${who.join(' and ')} landed on exactly 100: back to 50.`;
}

/** The rules that differ from the traditional game, in plain words. Empty for the standard game. */
export function houseRules(h: House): string[] {
  const d = DEFAULT_HOUSE;
  const out: string[] = [];
  if (h.peek !== d.peek) out.push(h.peek === 'None' ? 'No card lets you peek' : `${h.peek} peek`);
  if (h.spy !== d.spy) out.push(h.spy === 'None' ? 'No spying' : `${h.spy} spy`);
  if (h.swap !== d.swap) out.push(h.swap === 'None' ? 'No blind swaps' : `${h.swap} swap`);
  if (h.king !== d.king)
    out.push(h.king === 'None' ? 'Kings have no power' : 'Every King looks and swaps');
  if (h.redKing !== d.redKing) out.push(`Red Kings are worth ${num(h.redKing)}`);
  if (h.penalty !== d.penalty)
    out.push(
      h.penalty === 'double'
        ? 'A caller who isn’t lowest doubles their total'
        : `A caller who isn’t lowest adds ${h.penalty}`,
    );
  if (h.bonus !== d.bonus)
    out.push(
      h.bonus === 'total'
        ? 'A caller who is lowest scores their total'
        : `A caller who is lowest scores ${num(h.bonus)}`,
    );
  if (h.peekSlots.length !== d.peekSlots.length)
    out.push(h.peekSlots.length === 0 ? 'No opening peek' : 'Opening peek: one card');
  if (h.exactly100) out.push('Landing on exactly 100 drops you to 50');
  if (h.jokers) out.push('Two jokers per deck, worth 0');
  if (!h.anyThrow) out.push('Only a card you just drew gives its power');
  if (!h.match) out.push('No throwing a match');
  if (!h.lookFirst && h.swap !== 'None') out.push('Swaps are blind');
  return out;
}

/** Everyone's score for the round, lowest first. */
export function rankRound(r: RoundResult): string[] {
  return Object.keys(r.scored).sort(
    (a, b) => Number(b === r.out) - Number(a === r.out) || r.scored[a]! - r.scored[b]!,
  );
}

/** Your result for the round just scored, from public numbers only. */
export function roundMoment(
  t: CambioTableView,
  me: string | null,
  name: Name,
): { outcome: Outcome; title: string; detail: string } | null {
  const r = t.last;
  if (!r) return null;
  const low = Math.min(...Object.values(r.scored));
  const best = Object.keys(r.scored).filter((id) => r.scored[id] === low);
  const names = best.map(name).join(' and ');
  if (r.out) {
    const got = (id: string) => `${num(r.scored[id]!)} ${r.scored[id] === 1 ? 'point' : 'points'}`;
    if (r.out === me)
      return { outcome: 'win', title: 'You ran out of cards!', detail: `${got(me)} this round` };
    const title = `${name(r.out)} ran out of cards`;
    return me && t.players.includes(me)
      ? { outcome: 'loss', title, detail: `You scored ${num(r.scored[me]!)} this round.` }
      : { outcome: 'reveal', title, detail: `${got(r.out)} this round` };
  }
  if (!me || !t.players.includes(me)) {
    return {
      outcome: 'reveal',
      title: best.length > 1 ? `${names} tied` : `${names} had the lowest`,
      detail: `${num(low)} ${low === 1 ? 'point' : 'points'} this round`,
    };
  }
  const mine = r.scored[me]!;
  if (mine === low) {
    return best.length > 1
      ? {
          outcome: 'draw',
          title: 'A tie for lowest',
          detail: `You and ${best
            .filter((id) => id !== me)
            .map(name)
            .join(' and ')} scored ${num(mine)}`,
        }
      : {
          outcome: 'win',
          title: 'You had the lowest!',
          detail: `${num(mine)} ${mine === 1 ? 'point' : 'points'} this round`,
        };
  }
  return {
    outcome: 'loss',
    title: `${names} had the lowest`,
    detail: `You scored ${num(mine)} this round.`,
  };
}

/** What each power card does and what the odd ones are worth, for the key. */
export function powerKey(h: House): [string, string][] {
  const out: [string, string][] = [];
  if (h.peek !== 'None') out.push([h.peek, 'Look at one of your cards']);
  if (h.spy !== 'None') out.push([h.spy, 'Look at someone else’s card']);
  if (h.swap !== 'None')
    out.push([
      h.swap,
      h.lookFirst
        ? 'Look at someone else’s card, then swap it with one of yours if you like'
        : 'Swap one of yours with one of theirs, unseen',
    ]);
  if (h.king !== 'None')
    out.push([h.king, 'Look at one of yours and one of theirs, then swap if you like']);
  if (h.match)
    out.push([
      'Same rank',
      'Throw your card on the pile at any time and it’s gone. Wrong card: you get an extra one',
    ]);
  out.push(['Worth', `Ace 1, number cards their number, Jack 11, Queen 12, King 13`]);
  out.push(['Red Kings', `Worth ${num(h.redKing)}`]);
  if (h.jokers) out.push(['Jokers', 'Worth 0']);
  return out;
}

/** Whether you may throw this card of yours on the pile right now. */
export const canMatch = (v: CambioPlayerView, slot: number) =>
  !!v.house.match &&
  v.phase === 'play' &&
  v.top !== null &&
  v.caller !== v.me &&
  v.holding?.from !== 'discard' &&
  !!v.filled[v.me]?.[slot] &&
  !(v.look?.player === v.me && v.look.slot === slot);

const DO: Record<PowerKind, string> = {
  peek: 'look at one of yours',
  spy: 'look at one of theirs',
  swap: 'swap with someone',
  king: 'look at two cards',
};

/** The one sentence beside your cards: what just matters, and what you can do. */
export function dockLine(v: CambioPlayerView, name: Name, sel: Sel, lift: number | null): string {
  if (v.phase === 'peek') {
    if (!v.ready.includes(v.me))
      return v.house.peekSlots.length === 1
        ? 'Remember your bottom left card.'
        : 'Remember your two bottom cards.';
    const waiting = v.players.filter((id) => !v.ready.includes(id)).map(name);
    return waiting.length ? `Waiting for ${waiting.join(', ')}.` : 'Here we go.';
  }
  if (v.phase !== 'play') return '';
  const top = v.top !== null ? rankWord(v.top) : '';
  if (lift !== null && top)
    return `Is it ${/^(8|Ace)/.test(top) ? 'an' : 'a'} ${top}? If not, it comes back with an extra card.`;
  const ends = v.filled[v.me]?.filter(Boolean).length === 1 ? ' and win the round' : '';
  const last = v.caller && v.turnsLeft.includes(v.me) ? 'Last turn. ' : '';
  const match =
    top && v.filled[v.me]?.some((_, s) => canMatch(v, s))
      ? `Have ${/^(8|Ace)/.test(top) ? 'an' : 'a'} ${top}? Tap it to throw it${ends}.`
      : '';
  if (v.toAct !== v.me) return match || (v.toAct ? `Waiting for ${name(v.toAct)}.` : '');
  const kind = v.power?.kind;
  switch (v.step) {
    case 'start':
      return `${last}Draw a card, or take the ${top}. ${match}`.trim();
    case 'held': {
      if (v.holding?.from === 'discard') return `${last}Tap the card you want to give up.`;
      const does = v.held !== null ? housePower(v.held, v.house) : null;
      return `${last}Tap one of your cards to trade, or throw this one${does ? ` to ${DO[does]}` : ''}.`;
    }
    case 'king':
      return v.look?.mySlot === null
        ? `That’s ${name(v.look.player)}’s card. To swap, tap one of yours.`
        : 'Swap these two cards?';
    default:
      if (kind === 'peek') return 'Tap one of your cards to look at it.';
      if (kind === 'spy') return 'Tap someone else’s card to look at it.';
      if (kind === 'swap' && v.house.lookFirst)
        return 'Tap someone else’s card to look at it. Then you can swap.';
      if (sel.mine !== null) return 'Now tap one of theirs.';
      if (sel.player !== null) return 'Now tap one of yours.';
      return kind === 'swap'
        ? 'Tap one of yours and one of theirs. They swap, unseen.'
        : 'Tap one of yours and one of theirs to look at both.';
  }
}
