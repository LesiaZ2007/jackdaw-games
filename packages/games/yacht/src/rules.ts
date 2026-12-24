import {
  GameError,
  raceStory,
  type GameModule,
  type GameResult,
  type RecapEvent,
  type StoryFact,
} from '@jackdaw/engine';
import { z } from 'zod';
import { decide } from './bot';
import { meta } from './meta';
import {
  bonusOf,
  BOXES,
  EXTRA_YACHT,
  NAMES,
  openBoxes,
  totalOf,
  worth,
  type Box,
  type Card,
} from './score';

/**
 * Yacht, the old dice game behind several boxed ones: up to three rolls, then one box on your
 * card. Nothing is hidden. Dice you hold stay on your phone until you roll, so a turn is at most
 * three requests.
 */
export const ROLLS = 3;

export const optionsSchema = z.object({
  pace: z.enum(['turns', 'together']).describe('Play'),
  extra: z.boolean().describe('Extra yachts'),
});
export type YachtOptions = z.infer<typeof optionsSchema>;

export const actionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('roll'),
    /** Rolls already made this turn, so a resend can't roll twice. */
    after: z.number().int().min(0).max(ROLLS),
    round: z.number().int().min(0).max(BOXES.length),
    keep: z.array(z.number().int().min(0).max(4)).max(5),
  }),
  z.object({
    type: z.literal('score'),
    round: z.number().int().min(0).max(BOXES.length),
    box: z.enum(BOXES),
  }),
]);
export type YachtAction = z.infer<typeof actionSchema>;

export interface Cup {
  /** Five faces, or none before the first roll. */
  dice: number[];
  /** Rolls made this turn. */
  rolls: number;
  /** Places kept from the last roll. */
  kept: number[];
}
export interface Entry {
  id: string;
  round: number;
  box: Box;
  points: number;
  dice: number[];
}
export interface YachtState {
  ids: string[];
  options: YachtOptions;
  round: number;
  /** Whose turn it is; everyone still to score when playing together. */
  up: string[];
  cards: Record<string, Card>;
  /** Yachts after the first, worth more each time. */
  extras: Record<string, number>;
  cups: Record<string, Cup>;
  log: Entry[];
}
export type YachtView = YachtState & { totals: Record<string, number> };

const EMPTY: Cup = { dice: [], rolls: 0, kept: [] };
export const over = (s: Pick<YachtState, 'round'>): boolean => s.round >= BOXES.length;
export const total = (s: YachtState, id: string): number => totalOf(s.cards[id]!, s.extras[id]);

const view = (s: YachtState): YachtView => ({
  ...s,
  totals: Object.fromEntries(s.ids.map((id) => [id, total(s, id)])),
});

function result(s: YachtState): GameResult | null {
  if (!s.log.length) return null;
  const order = [...s.ids].sort((a, b) => total(s, b) - total(s, a));
  const top = total(s, order[0]!);
  const solo = s.ids.length === 1;
  const winners = s.ids.filter((id) => total(s, id) === top);
  const series = s.ids.map((playerId) => {
    const card: Card = {};
    let extra = 0;
    const points = [0];
    for (const e of s.log.filter((x) => x.id === playerId)) {
      if (e.box !== 'yacht' && card.yacht === 50 && new Set(e.dice).size === 1)
        extra += s.options.extra ? 1 : 0;
      card[e.box] = e.points;
      points.push(totalOf(card, extra));
    }
    return { playerId, points };
  });
  const facts: StoryFact[] = [];
  const yachts = s.log.filter((e) => new Set(e.dice).size === 1);
  for (const e of yachts.slice(0, 2))
    facts.push({
      label: 'Yacht!',
      text: `{${e.id}} rolled five ${NAMES[BOXES[e.dice[0]! - 1]!].toLowerCase()}.`,
      playerIds: [e.id],
      tone: 'good',
    });
  const sunk = s.log.filter((e) => e.points === 0);
  const unlucky = s.ids
    .map((id) => ({ id, n: sunk.filter((e) => e.id === id).length }))
    .sort((a, b) => b.n - a.n)[0]!;
  if (unlucky.n > 1)
    facts.push({
      label: 'Taking on water',
      text: `{${unlucky.id}} wrote ${unlucky.n} zeros.`,
      playerIds: [unlucky.id],
      tone: 'bad',
    });
  const bonus = s.ids.filter((id) => bonusOf(s.cards[id]!));
  if (bonus.length)
    facts.push({
      label: 'Top half bonus',
      text: `${bonus.map((id) => `{${id}}`).join(' and ')} made 63 up top.`,
      playerIds: bonus,
      tone: 'good',
    });
  const best = s.log.reduce((a, b) => (b.points > a.points ? b : a));
  const race = raceStory({ series, winners, step: 'round', title: 'Score', unit: ' points' });
  return {
    winners,
    summary: solo
      ? `${top} points`
      : `${top} points${winners.length > 1 ? ', a tie' : ` to ${total(s, order[1]!)}`}`,
    reveal: view(s),
    recap: s.log.map((e): RecapEvent => ({
      round: e.round + 1,
      actor: e.id,
      text: `{${e.id}} ${e.points ? 'filled' : 'crossed out'} ${NAMES[e.box]}`,
      tag: String(e.points),
      ...(e.points >= 40 ? { tone: 'good' as const, key: true } : {}),
      ...(e.points === 0 ? { tone: 'bad' as const } : {}),
    })),
    roundName: 'Round',
    standings: s.ids.map((playerId) => ({
      playerId,
      outcome:
        winners.length === s.ids.length && !solo
          ? 'draw'
          : winners.includes(playerId)
            ? 'win'
            : 'loss',
    })),
    stats: {
      columns: ['Total', 'Top half', 'Zeros'],
      rows: order.map((playerId) => ({
        playerId,
        values: [
          total(s, playerId),
          BOXES.slice(0, 6).reduce((n, b) => n + (s.cards[playerId]![b] ?? 0), 0),
          sunk.filter((e) => e.id === playerId).length,
        ],
      })),
    },
    story: {
      headlines: race.headlines.slice(0, 4),
      charts: [race.chart],
      facts: [...facts, ...race.facts].slice(0, 6),
    },
    highlights: [
      {
        award: 'Best dice',
        playerIds: [best.id],
        text: `${NAMES[best.box]} for ${best.points}`,
        value: best.points,
      },
    ],
  };
}

export const yacht: GameModule<YachtState, YachtAction, YachtView, YachtView, YachtOptions> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: (n) => ({ pace: n > 3 ? 'together' : 'turns', extra: true }),

  setup: ({ playerIds, options }) => ({
    ids: playerIds,
    options,
    round: 0,
    up: options.pace === 'together' ? playerIds : playerIds.slice(0, 1),
    cards: Object.fromEntries(playerIds.map((id) => [id, {}])),
    extras: Object.fromEntries(playerIds.map((id) => [id, 0])),
    cups: Object.fromEntries(playerIds.map((id) => [id, EMPTY])),
    log: [],
  }),

  getPlayerView: view,
  getTableView: view,

  applyAction(s, id, action, rng) {
    if (over(s)) throw new GameError('GAME_OVER', 'This game is over.');
    if (action.round !== s.round || !s.up.includes(id))
      throw new GameError('NOT_YOUR_TURN', "It isn't your turn.");
    const cup = s.cups[id]!;
    if (action.type === 'roll') {
      if (cup.rolls >= ROLLS) throw new GameError('NO_ROLLS', 'Three rolls is all you get.');
      if (action.after !== cup.rolls) throw new GameError('STALE', 'Those dice were rolled.');
      const kept = cup.rolls ? [...new Set(action.keep)].sort() : [];
      if (kept.length === 5) throw new GameError('ALL_KEPT', 'Leave at least one die to roll.');
      const dice = [0, 1, 2, 3, 4].map((i) => (kept.includes(i) ? cup.dice[i]! : rng.int(6) + 1));
      return { ...s, cups: { ...s.cups, [id]: { dice, rolls: cup.rolls + 1, kept } } };
    }
    if (!cup.rolls) throw new GameError('ROLL_FIRST', 'Roll the dice first.');
    if (s.cards[id]![action.box] !== undefined)
      throw new GameError('FILLED', 'That box is filled in.');
    const points = worth(action.box, cup.dice);
    const again =
      s.options.extra && s.cards[id]!.yacht === 50 && new Set(cup.dice).size === 1 ? 1 : 0;
    let up = s.up.filter((x) => x !== id);
    let round = s.round;
    if (s.options.pace === 'turns') {
      const at = s.ids.indexOf(id) + 1;
      if (at === s.ids.length) round++;
      up = [s.ids[at % s.ids.length]!];
    } else if (!up.length) {
      round++;
      up = s.ids;
    }
    const cups = { ...s.cups };
    // The last dice stay on the table until that player rolls again.
    cups[id] = { ...cup, rolls: 0, kept: [] };
    return {
      ...s,
      round,
      up: round >= BOXES.length ? [] : up,
      cards: { ...s.cards, [id]: { ...s.cards[id], [action.box]: points } },
      extras: { ...s.extras, [id]: s.extras[id]! + again },
      cups,
      log: [...s.log, { id, round: s.round, box: action.box, points, dice: cup.dice }],
    };
  },

  waitingOn: (s) => s.up,
  announce(prev, next) {
    if (!prev) return [];
    const e = next.log.length > prev.log.length ? next.log.at(-1)! : null;
    if (!e || new Set(e.dice).size > 1) return [];
    return [
      `{${e.id}} rolled a yacht${next.extras[e.id]! > prev.extras[e.id]! ? ` for ${EXTRA_YACHT} more` : ''}!`,
    ];
  },
  getResult: (s) => (over(s) ? result(s) : null),
  partialResult: result,

  botDelayMs: (s) => (s.options.pace === 'together' ? 1500 : 1900),
  bot({ view: v, playerId, level, rng }) {
    if (!v.up.includes(playerId)) return null;
    const cup = v.cups[playerId]!;
    if (!cup.rolls) return { type: 'roll', round: v.round, after: 0, keep: [] };
    const next = decide(v.cards[playerId]!, cup.dice, ROLLS - cup.rolls, level, rng);
    return 'box' in next
      ? { type: 'score', round: v.round, box: next.box }
      : { type: 'roll', round: v.round, after: cup.rolls, keep: next.keep };
  },
};
export { openBoxes };
