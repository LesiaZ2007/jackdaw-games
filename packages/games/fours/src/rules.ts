import { botFate, GameError, type BotLevel, type GameModule } from '@jackdaw/engine';
import {
  announceRun,
  boardOf,
  checkTurn,
  clock,
  closeRun,
  finishBoard,
  finished,
  plural,
  runResult,
  runTimer,
  runWaiting,
  sinceOf,
  startRun,
  type Run,
} from '@jackdaw/race';
import { z } from 'zod';
import { PUZZLES, type Puzzle } from './bank';
import { meta } from './meta';

/**
 * Four of a Kind: sixteen words in a cabinet, four of them in each of four hidden groups. Everyone
 * gets the same cabinets. Each group found is worth a point and, if all four are found, so is each
 * mistake left over; the fourth mistake ends the cabinet. The server holds the groups, so a phone
 * learns a group's name only by finding it or by finishing.
 */
export const MISTAKES = 4;
export const MAX_BOARDS = 6;

export const optionsSchema = z.object({
  boards: z.number().int().min(1).max(MAX_BOARDS).describe('Puzzles'),
  hints: z.boolean().describe('Say when one away'),
});
export type FoursOptions = z.infer<typeof optionsSchema>;

export const actionSchema = z.object({
  type: z.literal('group'),
  /** Which cabinet (0-based). */
  board: z.number().int().min(0).max(MAX_BOARDS),
  /** Tries made on it so far: a resend is refused, not counted. */
  turn: z.number().int().min(0).max(8),
  /** Four drawers, by place in the cabinet. */
  drawers: z
    .array(z.number().int().min(0).max(15))
    .length(4)
    .refine((d) => new Set(d).size === 4, 'Pick four different words.'),
});
export type FoursAction = z.infer<typeof actionSchema>;

interface Cabinet {
  /** The sixteen words, as laid out for everyone. */
  words: string[];
  /** The group (0 plainest to 3) of each word. Secret. */
  kind: number[];
  names: string[];
}

/** One try: the drawers, and the group found, or how near it was. */
export interface Try {
  drawers: number[];
  found: number | null;
  /** Three of the four belonged together. */
  near: boolean;
}

export interface FoursState {
  run: Run;
  hints: boolean;
  cabinets: Cabinet[];
  tries: Record<string, Try[][]>;
}

export interface Tally {
  /** Groups found, in the order they were. */
  found: number[];
  mistakes: number;
}

export interface FoursTableView {
  run: Run;
  /** How each player is doing on the cabinet they're on (or their last, once done). */
  tally: Record<string, Tally>;
}

export interface FoundGroup {
  kind: number;
  name: string;
  drawers: number[];
  /** False when it was only shown at the end. */
  mine: boolean;
}
export interface CabinetView {
  words: string[];
  groups: FoundGroup[];
  mistakes: number;
  turns: number;
  /** The last try, if it was wrong. */
  miss: { drawers: number[]; near: boolean } | null;
}
export interface FoursPlayerView extends FoursTableView {
  me: string;
  board: number;
  since: number;
  /** The cabinet in front of this player: the last one, opened up, once they've finished. */
  cabinet: CabinetView | null;
  /** The one they just finished, for the moment it's shown. */
  previous: CabinetView | null;
}

export interface FoursReveal {
  cabinets: { groups: { name: string; words: string[]; kind: number; missed: string[] }[] }[];
}

const tallyOf = (tries: Try[]): Tally => ({
  found: tries.flatMap((t) => (t.found === null ? [] : [t.found])),
  mistakes: tries.filter((t) => t.found === null).length,
});

function tableView(s: FoursState): FoursTableView {
  return {
    run: s.run,
    tally: Object.fromEntries(
      s.run.players.map((id) => {
        const n = Math.min(boardOf(s.run, id), s.run.count - 1);
        return [id, tallyOf(s.tries[id]![n] ?? [])];
      }),
    ),
  };
}

function cabinetView(c: Cabinet, tries: Try[], open: boolean, hints: boolean): CabinetView {
  const drawersOf = (k: number) => c.kind.flatMap((x, i) => (x === k ? [i] : []));
  const t = tallyOf(tries);
  const groups = t.found.map((kind) => ({
    kind,
    name: c.names[kind]!,
    drawers: drawersOf(kind),
    mine: true,
  }));
  if (open)
    for (let kind = 0; kind < 4; kind++)
      if (!t.found.includes(kind))
        groups.push({ kind, name: c.names[kind]!, drawers: drawersOf(kind), mine: false });
  const last = tries.at(-1);
  return {
    words: c.words,
    groups,
    mistakes: t.mistakes,
    turns: tries.length,
    miss: last && last.found === null ? { drawers: last.drawers, near: hints && last.near } : null,
  };
}

function lay(p: Puzzle, shuffle: <T>(items: readonly T[]) => T[]): Cabinet {
  const all = shuffle(p.groups.flatMap((g, kind) => g.words.map((word) => ({ word, kind }))));
  return {
    words: all.map((x) => x.word),
    kind: all.map((x) => x.kind),
    names: p.groups.map((g) => g.name),
  };
}

function result(s: FoursState, early: boolean) {
  const seen = Math.max(0, ...s.run.players.map((id) => boardOf(s.run, id)));
  const shown = s.cabinets.slice(0, early ? seen : s.run.count);
  const gotIt = (id: string, n: number, kind: number) =>
    (s.tries[id]![n] ?? []).some((t) => t.found === kind);
  const flawless = s.run.players.flatMap((id) =>
    s.run.done[id]!.flatMap((e, n) =>
      e.won && tallyOf(s.tries[id]![n]!).mistakes === 0 ? [{ id, n }] : [],
    ),
  );
  const facts: { label: string; text: string; playerIds?: string[]; tone?: 'good' | 'bad' }[] = [];
  if (flawless[0])
    facts.push({
      label: 'Not one mistake',
      text: `{${flawless[0].id}} solved puzzle ${flawless[0].n + 1} without a slip.`,
      playerIds: [flawless[0].id],
      tone: 'good',
    });
  let hard: { name: string; missed: number; of: number } | null = null;
  shown.forEach((c, n) => {
    const played = s.run.players.filter((id) => boardOf(s.run, id) > n);
    for (let kind = 0; kind < 4; kind++) {
      const missed = played.filter((id) => !gotIt(id, n, kind)).length;
      if (played.length > 1 && missed > (hard?.missed ?? 0))
        hard = { name: c.names[kind]!, missed, of: played.length };
    }
  });
  const h = hard as { name: string; missed: number; of: number } | null;
  if (h)
    facts.push({
      label: 'Hardest group',
      text: `“${h.name}” got past ${h.missed} of ${h.of} players.`,
      tone: 'bad',
    });
  return runResult(s.run, {
    unit: 'puzzle',
    early,
    facts,
    reveal: {
      cabinets: shown.map((c, n) => ({
        groups: c.names.map((name, kind) => ({
          name,
          kind,
          words: c.words.filter((_, i) => c.kind[i] === kind),
          missed: s.run.players.filter((id) => boardOf(s.run, id) > n && !gotIt(id, n, kind)),
        })),
      })),
    } satisfies FoursReveal,
    ...(s.run.players.length > 1
      ? {
          bars: [
            {
              title: 'Mistakes',
              rows: s.run.players.map((playerId) => ({
                playerId,
                value: s.tries[playerId]!.reduce((sum, t) => sum + tallyOf(t).mistakes, 0),
              })),
            },
          ],
        }
      : {}),
  });
}

export const fours: GameModule<
  FoursState,
  FoursAction,
  FoursPlayerView,
  FoursTableView,
  FoursOptions
> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: (n) => ({ boards: n === 1 ? 1 : 2, hints: true }),

  setup: ({ playerIds, options, rng, now }) => ({
    run: startRun(playerIds, options.boards, now, 180_000),
    hints: options.hints,
    cabinets: rng
      .shuffle(PUZZLES)
      .slice(0, options.boards)
      .map((p) => lay(p, (x) => rng.shuffle(x))),
    tries: Object.fromEntries(playerIds.map((id) => [id, []])),
  }),

  getPlayerView(s, me) {
    const board = boardOf(s.run, me);
    const all = s.tries[me] ?? [];
    const view = (n: number) => cabinetView(s.cabinets[n]!, all[n] ?? [], n < board, s.hints);
    return {
      ...tableView(s),
      me,
      board,
      since: sinceOf(s.run, me),
      cabinet: finished(s.run, me) ? null : view(board),
      previous: board > 0 ? view(board - 1) : null,
    };
  },
  getTableView: tableView,

  applyAction(s, id, action, _rng, now) {
    checkTurn(s.run, id, action.board);
    const all = s.tries[id]!;
    const tries = all[action.board] ?? [];
    if (action.turn !== tries.length) throw new GameError('STALE', 'That try was already counted.');
    const c = s.cabinets[action.board]!;
    const drawers = [...action.drawers].sort((a, b) => a - b);
    const found = tallyOf(tries).found;
    if (drawers.some((d) => found.includes(c.kind[d]!)))
      throw new GameError('FOUND', 'One of those is already sorted.');
    if (tries.some((t) => t.drawers.every((d, i) => d === drawers[i])))
      throw new GameError('REPEAT', 'You already tried those four.');
    const counts = [0, 1, 2, 3].map((k) => drawers.filter((d) => c.kind[d] === k).length);
    const hit = counts.indexOf(4);
    const next: Try[] = [
      ...tries,
      { drawers, found: hit < 0 ? null : hit, near: counts.includes(3) },
    ];
    // The last four can only go together, so finding three groups finds the fourth.
    if (hit >= 0 && found.length === 2) {
      const kind = [0, 1, 2, 3].find((k) => k !== hit && !found.includes(k))!;
      next.push({
        drawers: c.kind.flatMap((k, i) => (k === kind ? [i] : [])),
        found: kind,
        near: false,
      });
    }
    const state = { ...s, tries: { ...s.tries, [id]: [...all.slice(0, action.board), next] } };
    const t = tallyOf(next);
    const won = t.found.length === 4;
    if (!won && t.mistakes < MISTAKES) return state;
    const n = action.board + 1;
    const time = clock(now - sinceOf(s.run, id));
    return {
      ...state,
      run: finishBoard(
        s.run,
        id,
        {
          won,
          points: t.found.length + (won ? MISTAKES - t.mistakes : 0),
          note: won ? plural(t.mistakes, 'mistake') : `${t.found.length} of 4`,
        },
        now,
        {
          unit: 'puzzle',
          text: won
            ? `{${id}} solved puzzle ${n} with ${t.mistakes ? plural(t.mistakes, 'mistake') : 'no mistakes'} (${time})`
            : `{${id}} ran out of mistakes on cabinet ${n} with ${plural(t.found.length, 'group')} found`,
          tag: won ? (t.mistakes ? 'Sorted' : 'Perfect') : 'Jumbled',
          tone: won ? (t.mistakes ? undefined : 'good') : 'bad',
        },
      ),
    };
  },

  nextTimer: (s) => runTimer(s.run),
  onTimer: (s, timer, _rng, now) => {
    const run = closeRun(s.run, timer, now);
    return run === s.run ? s : { ...s, run };
  },
  waitingOn: (s) => runWaiting(s.run),
  announce: (prev, next) =>
    announceRun(
      prev?.run ?? null,
      next.run,
      `${plural(next.run.count, 'puzzle')} to sort, ${MISTAKES} mistakes each.`,
    ),
  getResult: (s) => (s.run.over ? result(s, false) : null),
  partialResult: (s) => result(s, !s.run.over),

  // Everyone races on their own board, so each computer player keeps its own clock.
  realTime: true,
  botDelayMs: 1500,
  bot({ view, playerId, now, level, rng }) {
    const c = view.cabinet;
    if (view.run.over || !c) return null;
    let due = view.since;
    const pace: Record<BotLevel, number> = { easy: 26_000, normal: 19_000, hard: 13_000 };
    for (let i = 0; i <= c.turns; i++)
      due +=
        pace[level] *
        (0.6 + 0.8 * botFate(`${playerId}:${view.run.startedAt}:${view.board}:${i}`).next());
    if (now < due) return null;
    // Bots know the puzzle book. How well they remember it is their level.
    const puzzle = PUZZLES.find((p) =>
      p.groups.every((g) => g.words.every((w) => c.words.includes(w))),
    );
    if (!puzzle) return null;
    const left = puzzle.groups
      .map((g, kind) => ({ kind, drawers: g.words.map((w) => c.words.indexOf(w)) }))
      .filter((g) => !c.groups.some((f) => f.kind === g.kind));
    // Plainest first, as people do.
    const pick = left[0]!;
    let drawers = pick.drawers;
    const slip = { easy: 0.45, normal: 0.27, hard: 0.1 }[level];
    if (left.length > 1 && rng.next() < slip) {
      const other = left[1 + Math.floor(rng.next() * (left.length - 1))]!;
      // A different word left out each turn, so a slip never repeats an earlier one.
      const out = c.turns % 4;
      drawers = [
        ...pick.drawers.filter((_, i) => i !== out),
        other.drawers[Math.floor(rng.next() * 4)]!,
      ];
    }
    return { type: 'group', board: view.board, turn: c.turns, drawers };
  },
};
