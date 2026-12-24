import { GameError, type GameModule, type GameResult, type StoryFact } from '@jackdaw/engine';
import { z } from 'zod';
import { Recall, think, type Asked } from './bot';
import { CARDS, isCard, SETS, setOf, sortHand, type FishCard } from './cards';
import { meta } from './meta';
import { other, placeTeams, TEAM_NAME, TEAMS, type Team } from './teams';

/**
 * Fish, also known as Literature or Canadian Fish (2026-12-23): two teams of two, three or four
 * collect nine sets of six cards.
 * - All 54 cards are dealt out. On your turn, ask a rival for one exact card, from a set you hold
 *   a card of. If they have it they hand it over and you ask again; if not, it's their turn.
 *   Handing it over is their own tap (2026-12-24), so the table waits for it.
 * - Lay a set down by saying who on your team holds each of its cards. Get it right and it's
 *   your team's; get any of it wrong and it's theirs. Whoever's turn it was carries on.
 * - Asking for a card you already hold isn't allowed, and with no cards you sit and wait.
 * - Five of the nine sets win.
 *
 * It's a game of memory, so nothing about an ask outlives the next one: views hold only the
 * latest, chat says nothing, and the recap has only the sets that were laid down.
 */
export const TO_WIN = 5;
/** Each ask stays up at least this long before the next, so every screen gets to see it. */
export const ASK_MS = 3000;
/** And a set laid down, before anything else happens. */
export const SET_MS = 5000;

const PICKS = ['Random', 'Chosen'] as const;
const DECLARE = ['Any time', 'On your turn'] as const;
export const optionsSchema = z.object({
  declare: z.enum(DECLARE).describe('Declare a set'),
  teams: z.enum(PICKS).describe('Teams'),
  /** Chosen teams: player id -> team, as the host arranged them (the lobby draws this). */
  sides: z.record(z.string(), z.enum(TEAMS)).default({}),
});
export type FishOptions = z.infer<typeof optionsSchema>;

const card = z.custom<FishCard>((c) => typeof c === 'string' && isCard(c));
const move = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('ask'),
    /** Moves on with every ask and set, so a resent request can't run twice. */
    seq: z.number().int().nonnegative(),
    to: z.string().min(1),
    card,
  }),
  z.object({ type: z.literal('give'), seq: z.number().int().nonnegative() }),
  z.object({
    type: z.literal('declare'),
    set: z.number().int().min(0).max(8),
    /** Who holds each of the set's six cards. */
    held: z.record(z.string(), z.string()),
  }),
]);
export const actionSchema = z.union([z.instanceof(Recall), move]);
export type FishMove = z.infer<typeof move>;

export interface Ask extends Asked {
  seq: number;
  /** They have the card and haven't handed it over yet. */
  owed?: boolean;
}
/** A set laid face up on the table: what was said, and who really had each card. */
export interface Declared {
  seq: number;
  by: string;
  set: number;
  right: boolean;
  /** The team that won it. */
  team: Team;
  said: Record<string, string>;
  held: Record<string, string>;
}

export interface FishTableView {
  /** Around the table: the teams alternate. */
  ids: string[];
  team: Record<string, Team>;
  turn: string;
  seq: number;
  counts: Record<string, number>;
  /** Who has won each of the nine sets. */
  sets: (Team | null)[];
  /** The latest ask only. Older ones are gone for good. */
  ask: Ask | null;
  /** The set laid down since that ask, if any. */
  declared: Declared | null;
  /** Server time before which nobody asks, so everyone sees what just happened. */
  hold: number;
  anyTime: boolean;
  /** One team is out of cards, so there's no one to ask: the other lays down what's left. */
  last: boolean;
  over: boolean;
}
export interface FishPlayerView extends FishTableView {
  me: string;
  hand: FishCard[];
}

interface Laid {
  by: string;
  set: number;
  right: boolean;
  team: Team;
}
export interface FishState {
  ids: string[];
  team: Record<string, Team>;
  turn: string;
  seq: number;
  hands: Record<string, FishCard[]>;
  sets: (Team | null)[];
  ask: Ask | null;
  declared: Declared | null;
  hold: number;
  anyTime: boolean;
  /** Private: every ask so far, for bots to remember from. Never in any view or result. */
  asked: Asked[];
  /** Asks since the last set was laid down. */
  dry: number;
  laid: Laid[];
  /** Private until the end: how each player's asks went. */
  tally: Record<string, { asks: number; took: number; run: number; best: number }>;
}
export interface FishReveal {
  ids: string[];
  team: Record<string, Team>;
  sets: (Team | null)[];
  laid: Laid[];
}

export const won = (sets: readonly (Team | null)[], team: Team) =>
  sets.filter((t) => t === team).length;
const isOver = (s: Pick<FishState, 'sets'>) => TEAMS.some((t) => won(s.sets, t) >= TO_WIN);

type Seats = Pick<FishTableView, 'ids' | 'team' | 'counts'>;
const outOf = (v: Seats, t: Team) => !v.ids.some((id) => v.team[id] === t && v.counts[id]! > 0);

/** The rivals `me` could ask. */
export const rivals = (v: Seats, me: string) =>
  v.ids.filter((id) => v.team[id] !== v.team[me] && v.counts[id]! > 0);
/** Why `me` can't lay a set down now, or null if they can. */
export function declareBlock(v: FishTableView, me: string): string | null {
  if (v.over) return 'This game is over.';
  if (v.ask?.owed) return 'Wait until the card is handed over.';
  if (!v.counts[me]) return 'You’re out of cards, so your team finishes without you.';
  if (!v.anyTime && !v.last && v.turn !== me) return 'You can only declare on your own turn.';
  return null;
}

function tableView(s: FishState): FishTableView {
  const counts = Object.fromEntries(s.ids.map((id) => [id, s.hands[id]!.length]));
  const seats = { ids: s.ids, team: s.team, counts };
  return {
    ...seats,
    turn: s.turn,
    seq: s.seq,
    sets: s.sets,
    ask: s.ask,
    declared: s.declared,
    hold: s.hold,
    anyTime: s.anyTime,
    last: TEAMS.some((t) => outOf(seats, t)),
    over: isOver(s),
  };
}

/** Whose turn it is once `id` may have run out: them, else a teammate, else the other team. */
function carryOn(s: Pick<FishState, 'ids' | 'team' | 'hands'>, id: string): string {
  const from = s.ids.indexOf(id);
  const round = s.ids.map((_, i) => s.ids[(from + i) % s.ids.length]!);
  const able = round.filter((x) => s.hands[x]!.length > 0);
  return able.find((x) => x === id) ?? able.find((x) => s.team[x] === s.team[id]) ?? able[0] ?? id;
}

function ask(s: FishState, me: string, to: string, want: FishCard, now: number): FishState {
  const v = tableView(s);
  const hand = s.hands[me]!;
  if (s.turn !== me) throw new GameError('NOT_YOUR_TURN', "It isn't your turn.");
  if (s.ask?.owed) throw new GameError('OWED', 'Wait until the card is handed over.');
  if (now < s.hold) throw new GameError('HOLD', 'Give everyone a moment to see that.');
  if (!v.ids.includes(to) || s.team[to] === s.team[me])
    throw new GameError('BAD_TARGET', 'Ask someone on the other team.');
  if (!v.counts[to]) throw new GameError('TARGET_EMPTY', 'They have no cards left.');
  if (hand.includes(want)) throw new GameError('HELD', 'You already hold that card.');
  const set = setOf(want);
  if (!hand.some((c) => setOf(c) === set))
    throw new GameError('SET_NOT_HELD', 'Ask for a card from a set you hold.');

  const hit = s.hands[to]!.includes(want);
  const said: Asked = { by: me, to, card: want, hit };
  if (hit)
    return { ...s, seq: s.seq + 1, ask: { ...said, seq: s.seq + 1, owed: true }, declared: null };
  return answered(s, said, now);
}

/** The asked player hands the card over. */
function give(s: FishState, me: string, now: number): FishState {
  if (!s.ask?.owed || s.ask.to !== me) throw new GameError('NOT_ASKED', 'Nobody asked you for it.');
  const { by, to, card: want, hit } = s.ask;
  return answered(s, { by, to, card: want, hit }, now);
}

/** An ask once it's settled: the card or the turn moves, and everyone gets time to see it. */
function answered(s: FishState, said: Asked, now: number): FishState {
  const { by: me, to, card: want, hit } = said;
  const t = s.tally[me]!;
  const run = hit ? t.run + 1 : 0;
  return {
    ...s,
    seq: s.seq + 1,
    turn: hit ? me : to,
    hands: hit
      ? {
          ...s.hands,
          [to]: s.hands[to]!.filter((c) => c !== want),
          [me]: sortHand([...s.hands[me]!, want]),
        }
      : s.hands,
    ask: { ...said, seq: s.seq + 1 },
    declared: null,
    hold: now + ASK_MS,
    asked: [...s.asked, said].slice(-400),
    dry: s.dry + 1,
    tally: {
      ...s.tally,
      [me]: { asks: t.asks + 1, took: t.took + Number(hit), run, best: Math.max(t.best, run) },
    },
  };
}

function declare(
  s: FishState,
  me: string,
  set: number,
  said: Record<string, string>,
  now: number,
): FishState {
  const v = tableView(s);
  const block = declareBlock(v, me);
  if (block) throw new GameError('CANT_DECLARE', block);
  if (s.sets[set]) throw new GameError('TAKEN', 'That set is already on the table.');
  if (s.declared && now < s.hold)
    throw new GameError('HOLD', 'Someone just declared a set. Try again in a moment.');
  const { cards } = SETS[set]!;
  const mine = s.hands[me]!;
  for (const c of cards) {
    const id = said[c];
    if (!id || s.team[id] !== s.team[me])
      throw new GameError('INCOMPLETE', 'Say who on your team holds each card.');
    if ((id === me) !== mine.includes(c))
      throw new GameError('OWN_CARDS', 'Check which of those cards are yours.');
    if (!v.counts[id]) throw new GameError('TARGET_EMPTY', 'They have no cards left.');
  }

  const held = Object.fromEntries(
    cards.map((c) => [c, s.ids.find((id) => s.hands[id]!.includes(c))!]),
  );
  const right = cards.every((c) => held[c] === said[c]);
  const team = right ? s.team[me]! : other(s.team[me]!);
  const hands = Object.fromEntries(
    s.ids.map((id) => [id, s.hands[id]!.filter((c) => setOf(c) !== set)]),
  );
  return {
    ...s,
    seq: s.seq + 1,
    hands,
    sets: s.sets.map((t, i) => (i === set ? team : t)),
    turn: carryOn({ ...s, hands }, s.turn),
    declared: {
      seq: s.seq + 1,
      by: me,
      set,
      right,
      team,
      said: Object.fromEntries(cards.map((c) => [c, said[c]!])),
      held,
    },
    hold: now + SET_MS,
    dry: 0,
    laid: [...s.laid, { by: me, set, right, team }],
  };
}

function result(s: FishState): GameResult | null {
  if (!s.laid.length) return null;
  const [a, b] = TEAMS.map((t) => won(s.sets, t)) as [number, number];
  const best: Team | null = a === b ? null : a > b ? 'octopus' : 'lobster';
  const winners = s.ids.filter((id) => s.team[id] === best);
  const count = (id: string, right: boolean) =>
    s.laid.filter((l) => l.by === id && l.right === right).length;
  const order = [...s.ids].sort(
    (x, y) =>
      Number(s.team[y] === best) - Number(s.team[x] === best) ||
      count(y, true) - count(x, true) ||
      s.tally[y]!.took - s.tally[x]!.took,
  );
  const points = (t: Team) => {
    let n = 0;
    return [0, ...s.laid.map((l) => (l.team === t ? ++n : n))];
  };
  const top = (value: (id: string) => number) =>
    order.reduce((x, y) => (value(y) > value(x) ? y : x));

  const facts: StoryFact[] = [];
  const taker = top((id) => s.tally[id]!.took);
  if (s.tally[taker]!.took > 1)
    facts.push({
      label: 'Light fingers',
      text: `{${taker}} took ${s.tally[taker]!.took} cards from the other team.`,
      playerIds: [taker],
      tone: 'good',
    });
  const streak = top((id) => s.tally[id]!.best);
  if (s.tally[streak]!.best > 2)
    facts.push({
      label: 'On a roll',
      text: `{${streak}} was right ${s.tally[streak]!.best} asks in a row.`,
      playerIds: [streak],
      tone: 'good',
    });
  const caller = top((id) => count(id, true));
  if (count(caller, true) > 1)
    facts.push({
      label: 'Best memory',
      text: `{${caller}} declared ${count(caller, true)} sets without a mistake.`,
      playerIds: [caller],
      tone: 'good',
    });
  const gift = s.laid.find((l) => !l.right);
  if (gift)
    facts.push({
      label: 'Given away',
      text: `{${gift.by}} got ${SETS[gift.set]!.name.toLowerCase()} wrong and handed it over.`,
      playerIds: [gift.by],
      tone: 'bad',
    });
  const total = (k: 'asks' | 'took') => s.ids.reduce((n, id) => n + s.tally[id]![k], 0);
  const [asks, took] = [total('asks'), total('took')];
  const streakBest = s.tally[streak]!.best;
  return {
    winners,
    summary: best
      ? `Team ${TEAM_NAME[best]} won ${Math.max(a, b)} sets to ${Math.min(a, b)}`
      : `Level at ${a} ${a === 1 ? 'set' : 'sets'} each`,
    reveal: { ids: s.ids, team: s.team, sets: s.sets, laid: s.laid } satisfies FishReveal,
    roundName: 'Set',
    recap: s.laid.map((l, i) => ({
      round: i + 1,
      actor: l.by,
      text: l.right
        ? `{${l.by}} declared ${SETS[l.set]!.name.toLowerCase()}`
        : `{${l.by}} got ${SETS[l.set]!.name.toLowerCase()} wrong`,
      tag: `+1 ${TEAM_NAME[l.team]}`,
      tone: l.right ? 'good' : 'bad',
      key: !l.right || i === s.laid.length - 1,
    })),
    standings: s.ids.map((playerId) => ({
      playerId,
      outcome: !best ? 'draw' : s.team[playerId] === best ? 'win' : 'loss',
      team: TEAM_NAME[s.team[playerId]!],
    })),
    stats: {
      columns: ['Sets', 'Wrong', 'Asks', 'Cards taken'],
      rows: order.map((id) => ({
        playerId: id,
        values: [count(id, true), count(id, false), s.tally[id]!.asks, s.tally[id]!.took],
      })),
    },
    story: {
      headlines: [
        { label: 'Sets', value: `${Math.max(a, b)}–${Math.min(a, b)}` },
        { label: 'Asks', value: String(asks) },
        {
          label: 'Asks that hit',
          value: `${Math.round((100 * took) / Math.max(1, asks))}%`,
          detail: `${took} cards changed hands`,
        },
      ],
      charts: [
        {
          title: 'Sets won',
          xLabel: 'Set',
          // Lobster first: the first line is drawn red, the second blue.
          series: [...TEAMS].reverse().map((t) => ({ label: TEAM_NAME[t], points: points(t) })),
        },
      ],
      facts,
    },
    highlights:
      streakBest > 1
        ? [
            {
              award: 'Best streak',
              playerIds: [streak],
              text: `${streakBest} asks in a row`,
              value: streakBest,
            },
          ]
        : [],
  };
}

export const fish: GameModule<
  FishState,
  FishMove | Recall,
  FishPlayerView,
  FishTableView,
  FishOptions
> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: () => ({ declare: 'Any time', teams: 'Random', sides: {} }),
  validateOptions: (_, n) =>
    n % 2 ? 'Fish needs even teams: 4, 6 or 8 players. Add one more or a bot.' : null,

  setup({ playerIds, options, rng }) {
    const teams = placeTeams(playerIds, options.teams === 'Chosen' ? options.sides : {}, rng);
    const first = rng.pick(TEAMS);
    // The teams alternate around the table, so an uneven deal still gives both the same.
    const ids = teams[first].flatMap((id, i) => [id, teams[other(first)][i]!]).filter(Boolean);
    const hands: Record<string, FishCard[]> = Object.fromEntries(ids.map((id) => [id, []]));
    rng.shuffle([...CARDS]).forEach((c, i) => hands[ids[i % ids.length]!]!.push(c));
    return {
      ids,
      team: Object.fromEntries(TEAMS.flatMap((t) => teams[t].map((id) => [id, t]))),
      turn: rng.pick(ids),
      seq: 0,
      hands: Object.fromEntries(ids.map((id) => [id, sortHand(hands[id]!)])),
      sets: SETS.map(() => null),
      ask: null,
      declared: null,
      hold: 0,
      anyTime: options.declare === 'Any time',
      asked: [],
      dry: 0,
      laid: [],
      tally: Object.fromEntries(ids.map((id) => [id, { asks: 0, took: 0, run: 0, best: 0 }])),
    };
  },

  getTableView: tableView,
  getPlayerView: (s, me) => ({ ...tableView(s), me, hand: s.hands[me] ?? [] }),

  applyAction(s, me, action, rng, now) {
    if (isOver(s)) throw new GameError('GAME_OVER', 'This game is over.');
    if (!s.hands[me]) throw new GameError('NOT_A_PLAYER', "You're not in this game.");
    if (!(action instanceof Recall)) {
      if (action.type === 'declare') return declare(s, me, action.set, action.held, now);
      if (action.seq !== s.seq) throw new GameError('STALE', 'The table has moved on. Try again.');
      if (action.type === 'give') return give(s, me, now);
      return ask(s, me, action.to, action.card, now);
    }
    if (action.seq !== s.seq || s.turn !== me || s.ask?.owed)
      throw new GameError('STALE', 'Not now.');
    const m = think(
      {
        me,
        ids: s.ids,
        team: s.team,
        hand: s.hands[me],
        counts: tableView(s).counts,
        open: s.sets.flatMap((t, i) => (t ? [] : [i])),
        asked: s.asked,
        dry: s.dry,
      },
      action.level,
      rng,
    );
    return m.type === 'ask' ? ask(s, me, m.to, m.card, now) : declare(s, me, m.set, m.held, now);
  },

  waitingOn: (s) => (isOver(s) ? [] : [s.ask?.owed ? s.ask.to : s.turn]),
  getResult: (s) => (isOver(s) ? result(s) : null),
  partialResult: result,

  // At least as long as the hold (a bot's wait is 0.8 to 1.8 times this), but quick to hand over.
  botDelayMs: (s) => (s.ask?.owed ? 1800 : s.declared ? 7500 : 5200),
  // On its own turn only: a set your team holds whole can't be asked for, so it can wait.
  bot: ({ view: v, playerId, level, now }) => {
    if (v.over) return null;
    if (v.ask?.owed) return v.ask.to === playerId ? { type: 'give', seq: v.seq } : null;
    return v.turn === playerId && now >= v.hold ? new Recall(v.seq, level) : null;
  },
};
