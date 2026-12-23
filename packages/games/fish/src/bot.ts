import { botChoose, type BotLevel, type Rng } from '@jackdaw/engine';
import { SETS, setOf, type FishCard } from './cards';
import { other, type Team } from './teams';

/**
 * Bots play from memory, as people do. Every ask is kept in the game's private state and is
 * never sent to any screen, so a bot's own view can't hold it either. Instead a bot answers with
 * a `Recall`, and the rules work out its move on the server from the asks it would still
 * remember at its level. Only the room can construct one: a phone sending JSON can't.
 */
export class Recall {
  constructor(
    readonly seq: number,
    readonly level: BotLevel,
  ) {}
}

/** One ask, kept privately: who asked whom for what, and whether they had it. */
export interface Asked {
  by: string;
  to: string;
  card: FishCard;
  hit: boolean;
}

/** What a bot may use: public facts, its own hand, and the asks it heard. */
export interface BotSight {
  me: string;
  ids: readonly string[];
  team: Readonly<Record<string, Team>>;
  hand: readonly FishCard[];
  counts: Readonly<Record<string, number>>;
  open: readonly number[];
  asked: readonly Asked[];
  /** Asks since a set was last laid down: a table going in circles concentrates harder. */
  dry: number;
}

/** How many of the latest asks a bot remembers. */
const SPAN: Record<BotLevel, number> = { easy: 12, normal: 30, hard: 400 };
export const span = (level: BotLevel, dry: number) => SPAN[level] * (1 + Math.floor(dry / 16));

export type Holders = Map<FishCard, Set<string>>;

/** Who could still hold each card in play, worked out only from what `sight` allows. */
export function deduce(sight: BotSight, memory: number): Holders {
  const { me, ids, counts, hand } = sight;
  const mine = new Set(hand);
  const could: Holders = new Map();
  for (const i of sight.open)
    for (const c of SETS[i]!.cards)
      could.set(c, new Set(mine.has(c) ? [me] : ids.filter((id) => id !== me && counts[id]! > 0)));

  // Asking for a card proves you hold another of its set. Unless that's one you were seen being
  // given, it's one nobody has seen yet.
  let unseen: { id: string; set: number }[] = [];
  const known = new Map<FishCard, string>();
  const not = new Map<FishCard, Set<string>>();
  const rule = (c: FishCard, id: string) => not.set(c, (not.get(c) ?? new Set()).add(id));
  for (const a of sight.asked.slice(-memory)) {
    const set = setOf(a.card);
    if (!sight.open.includes(set)) continue;
    const has = (x: { id: string; set: number }) => x.id === a.by && x.set === set;
    if (!unseen.some(has) && !SETS[set]!.cards.some((c) => known.get(c) === a.by))
      unseen.push({ id: a.by, set });
    // It may have been their unseen one that was just taken.
    if (a.hit && known.get(a.card) !== a.to)
      unseen = unseen.filter((x) => !(x.id === a.to && x.set === set));
    if (a.hit) {
      known.set(a.card, a.by);
      not.delete(a.card);
    } else {
      rule(a.card, a.by);
      rule(a.card, a.to);
    }
  }
  for (const [c, who] of could) {
    if (mine.has(c)) continue;
    const id = known.get(c);
    if (id && who.has(id)) could.set(c, new Set([id]));
    else for (const x of not.get(c) ?? []) who.delete(x);
  }

  for (let changed = true; changed;) {
    changed = false;
    // An unseen card that can only be one card is that card.
    for (const { id, set } of unseen) {
      if (id === me) continue;
      const maybe = SETS[set]!.cards.filter((c) => known.get(c) !== id && could.get(c)!.has(id));
      if (maybe.length === 1 && could.get(maybe[0]!)!.size > 1) {
        could.set(maybe[0]!, new Set([id]));
        changed = true;
      }
    }
    // Someone whose whole hand is known holds nothing else.
    for (const id of ids) {
      if (id === me) continue;
      let sure = 0;
      for (const who of could.values()) if (who.size === 1 && who.has(id)) sure++;
      if (sure < counts[id]!) continue;
      for (const who of could.values()) if (who.size > 1 && who.delete(id)) changed = true;
    }
  }
  return could;
}

export type BotMove =
  | { type: 'ask'; to: string; card: FishCard }
  | { type: 'declare'; set: number; held: Record<string, string> };

export function think(sight: BotSight, level: BotLevel, rng: Rng): BotMove {
  const { me, ids, team, counts, hand, open } = sight;
  const could = deduce(sight, span(level, sight.dry));
  const ours = (id: string) => team[id] === team[me];
  const rivals = ids.filter((id) => team[id] === other(team[me]!) && counts[id]! > 0);

  const claim = (set: number): BotMove => ({
    type: 'declare',
    set,
    held: Object.fromEntries(
      SETS[set]!.cards.map((c) => {
        const mates = [...could.get(c)!].filter(ours);
        const from = mates.length
          ? mates
          : ids.filter((x) => x !== me && ours(x) && counts[x]! > 0);
        return [c, hand.includes(c) || !from.length ? me : rng.pick(from)];
      }),
    ),
  });
  /** How many ways our team could be holding a set; 0 if a rival may have some of it. */
  const ways = (set: number) =>
    SETS[set]!.cards.reduce((n, c) => {
      const who = [...could.get(c)!];
      return who.length && who.every(ours) ? n * who.length : 0;
    }, 1);

  const sure = open.find((set) => ways(set) === 1);
  if (sure !== undefined) return claim(sure);

  const held = new Set(hand.map(setOf));
  const options = [...held].flatMap((set) =>
    SETS[set]!.cards.filter((c) => !hand.includes(c)).flatMap((card) => {
      const who = could.get(card)!;
      const have = SETS[set]!.cards.filter((c) => {
        const w = could.get(c)!;
        return w.size === 1 && ours([...w][0]!);
      }).length;
      return rivals.map((to) => ({
        to,
        card,
        score: who.has(to) ? 10 / who.size + have * 0.6 : -50,
      }));
    }),
  );
  const live = options.filter((o) => o.score > 0);

  // Nothing worth asking (or no one left to ask): name the set it's surest of and hope.
  if (!live.length) {
    const guesses = open.filter((set) => ways(set) > 0).sort((a, b) => ways(a) - ways(b));
    if (guesses.length) return claim(guesses[0]!);
    if (!options.length) return claim(open[0]!);
  }
  const { to, card } = botChoose(live.length ? live : options, (o) => o.score, level, rng);
  return { type: 'ask', to, card };
}
