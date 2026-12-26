import {
  GameError,
  type GameModule,
  type GameResult,
  type GameStory,
  type Highlight,
  type RecapEvent,
  type Rng,
  type StoryBars,
  type StoryFact,
  type StoryHeadline,
  buildStory,
  raceStory,
} from '@jackdaw/engine';
import { z } from 'zod';
import { ABOUT, FINALS, GENERAL, type Prompt } from './bank';
import { slapstickBot } from './bot';
import {
  ABOUT_EVERY,
  FINAL_POINTS,
  FINAL_REVEAL_MS,
  FINAL_VOTES,
  HELP_LINES,
  HOUSE_SHARE,
  LENGTHS,
  LINE_MAX,
  MATCH_POINTS,
  NUDGE_MS,
  PROMPTS,
  QUIET_MS,
  REVEAL_MS,
  ROUNDS,
  SCORES_MS,
  SWEEP_POINTS,
  TIMERS,
  TIMES,
  type Times,
} from './constants';
import { meta } from './meta';

/**
 * Slapstick for 3–12 players. In each round there are as many prompts as players, every prompt
 * goes to two of them, and everyone writes a line for their two. Then the matchups take the stage
 * one by one: both lines, no names, and everyone but the two who wrote them votes for the funnier.
 * In the final everybody answers the same prompt and gives out up to three votes.
 *
 * Who wrote a line is a secret until its reveal. So while a matchup is being voted on the table
 * view carries only how many have voted, and `waitingOn` names nobody: whoever it left out would
 * be the two authors.
 *
 * The bank (./bank) never leaves the server.
 */

export * from './constants';

export const optionsSchema = z.object({
  length: z.enum(LENGTHS).describe('Length'),
  timer: z.enum(TIMERS).describe('Timer'),
  prompts: z.enum(PROMPTS).describe('Prompts'),
});
export type SlapstickOptions = z.infer<typeof optionsSchema>;

export const actionSchema = z.discriminatedUnion('type', [
  /** Write (or rewrite) your line for one of your prompts. */
  z.object({ type: z.literal('write'), id: z.string().max(8), text: z.string().max(LINE_MAX * 3) }),
  /** Ask the house for two lines to borrow (once a prompt). */
  z.object({ type: z.literal('help'), id: z.string().max(8) }),
  /** Your vote, or in the final all of your votes at once. */
  z.object({ type: z.literal('vote'), ids: z.array(z.string().max(4)).min(1).max(FINAL_VOTES) }),
  /** Someone who's done starts a short countdown for everyone else. */
  z.object({ type: z.literal('nudge') }),
  /** Move on from a reveal or the scores (after = the step it's leaving). */
  z.object({ type: z.literal('next'), after: z.number().int().nonnegative() }),
]);
export type SlapstickAction = z.infer<typeof actionSchema>;

export type Phase = 'write' | 'vote' | 'reveal' | 'scores' | 'over';

/** One prompt in play, with the lines written for it. All of it stays on the server. */
export interface Card {
  id: string;
  /** Which prompt of the bank: "g12", "a3", "f7". */
  src: string;
  /** The prompt; a player it's about is written as {id}. */
  text: string;
  /** Who answers it: two players, or everyone in the final. */
  by: string[];
  lines: Record<string, string>;
  /** Indices of the house lines each player was handed. */
  help: Record<string, number[]>;
}

/** A line on stage. Two players who wrote the same one share it. */
export interface Entry {
  id: string;
  text: string;
  by: string[];
  /** A house line handed in as it came. */
  house: boolean;
}

export interface ShownEntry extends Entry {
  voters: string[];
  /** Points for each of its authors. */
  points: number;
}

/** A finished matchup (or the final), public from its reveal on. */
export interface Matchup {
  n: number;
  round: number;
  final: boolean;
  text: string;
  /** Who had this prompt, whether or not they wrote anything. */
  players: string[];
  entries: ShownEntry[];
  /**
   * How it ended: by votes, both wrote the same (jinx), only one wrote (walkover), or nobody did.
   */
  how: 'votes' | 'jinx' | 'walkover' | 'silence';
  /** The line that took every one of two or more votes. */
  sweep: string | null;
  gains: Record<string, number>;
}

export interface SlapstickState {
  players: string[];
  /** Rounds before the final. */
  rounds: number;
  times: Times | null;
  prompts: (typeof PROMPTS)[number];
  phase: Phase;
  /** 1 to rounds, then rounds + 1 for the final. */
  round: number;
  cards: Card[];
  /** The card on stage (from the vote on). */
  at: number;
  entries: Entry[];
  votes: Record<string, string[]>;
  scores: Record<string, number>;
  history: Matchup[];
  used: string[];
  /** Goes up with every phase, so a late "next" can't skip one. */
  step: number;
  actBy: number | null;
  shownAt: number | null;
  nextAt: number | null;
}

export interface SlapstickTableView {
  players: string[];
  rounds: number;
  round: number;
  final: boolean;
  timed: boolean;
  phase: Phase;
  step: number;
  /** Matchups in this round, and which one is on stage (from 1). */
  matchups: number;
  matchup: number;
  /** While writing: who has handed in all their lines. */
  done: string[];
  /** While voting: the prompt and its lines, without authors, and how many votes are in. */
  stage: { text: string; entries: { id: string; text: string }[] } | null;
  voted: number;
  voters: number;
  reveal: Matchup | null;
  scores: Record<string, number>;
  history: Matchup[];
  actBy: number | null;
  shownAt: number | null;
  nextAt: number | null;
}

export interface Task {
  id: string;
  text: string;
  line: string | null;
  /** House lines I was handed, once I asked. */
  house: string[];
}

export interface SlapstickPlayerView extends SlapstickTableView {
  me: string;
  tasks: Task[];
  /** Lines on stage that are mine. */
  mine: string[];
  /** Votes I have to give on this stage; 0 when one of its two lines was mine to write. */
  votesDue: number;
  myVotes: string[];
}

/** What the results screen gets. */
export interface SlapstickReveal {
  players: string[];
  scores: Record<string, number>;
  history: Matchup[];
}

const LETTERS = 'ABCDEFGHIJKL';

const DECK = { g: GENERAL, a: ABOUT, f: FINALS } as const;
export const promptOf = (src: string): Prompt =>
  DECK[src[0] as keyof typeof DECK][Number(src.slice(1))]!;

/** Tidy a typed line: one line, single spaces. */
export const cleanLine = (text: string) => text.replace(/\s+/g, ' ').trim();

/** The same line, whatever the case, spacing or punctuation. */
const sameKey = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim() || text.trim();

const isFinal = (s: SlapstickState) => s.round > s.rounds;

/** A prompt not used yet this game (starting the deck over if it runs dry). */
function deal(deck: keyof typeof DECK, used: string[], rng: Rng): string {
  const all = DECK[deck].map((_, i) => `${deck}${i}`);
  const fresh = all.filter((src) => !used.includes(src));
  return rng.pick(fresh.length > 0 ? fresh : all);
}

/** Deal a round: a shuffled ring of players, each prompt to two neighbors. Then writing opens. */
function openRound(s: SlapstickState, round: number, rng: Rng, now: number): SlapstickState {
  const used = [...s.used];
  const cards: Card[] = [];
  const add = (deck: keyof typeof DECK, by: string[]) => {
    const src = deal(deck, used, rng);
    used.push(src);
    let text = promptOf(src).q;
    // Never about someone who'd have to write about themselves.
    if (deck === 'a')
      text = text.replaceAll('@', `{${rng.pick(s.players.filter((p) => !by.includes(p)))}}`);
    cards.push({ id: `${round}-${cards.length + 1}`, src, text, by, lines: {}, help: {} });
  };
  if (round > s.rounds) add('f', s.players);
  else {
    const ring = rng.shuffle(s.players);
    // The matchups come up in another order than the ring's, which would give authors away.
    const pairs = rng.shuffle(ring.map((id, i) => [id, ring[(i + 1) % ring.length]!]));
    const offset = rng.int(ABOUT_EVERY);
    pairs.forEach((pair, i) => {
      const about =
        s.prompts === 'About us' || (s.prompts === 'Mixed' && (i + offset) % ABOUT_EVERY === 0);
      add(about ? 'a' : 'g', pair);
    });
  }
  const secs = s.times && (round > s.rounds ? s.times.finalWrite : s.times.write);
  return {
    ...s,
    phase: 'write',
    round,
    cards,
    at: 0,
    entries: [],
    votes: {},
    used,
    step: s.step + 1,
    actBy: secs ? now + secs * 1000 : null,
    shownAt: null,
    nextAt: null,
  };
}

/** Whether a line is one the house handed this player, as it came. */
const isHouse = (card: Card, id: string, text: string) =>
  (card.help[id] ?? []).some((i) => sameKey(promptOf(card.src).lines[i]!) === sameKey(text));

/** Put card `at` on stage: to a vote, or straight to its reveal when there's nothing to vote on. */
function openStage(s: SlapstickState, at: number, rng: Rng, now: number): SlapstickState {
  const card = s.cards[at]!;
  const groups = new Map<string, Omit<Entry, 'id'>>();
  for (const id of card.by) {
    const text = card.lines[id];
    if (!text) continue;
    const house = isHouse(card, id, text);
    const g = groups.get(sameKey(text));
    if (g) {
      g.by.push(id);
      g.house = g.house && house;
    } else groups.set(sameKey(text), { text, by: [id], house });
  }
  const entries = rng.shuffle([...groups.values()]).map((e, i) => ({ ...e, id: LETTERS[i]! }));
  const secs = s.times && (isFinal(s) ? s.times.finalVote : s.times.vote);
  const next: SlapstickState = {
    ...s,
    phase: 'vote',
    at,
    entries,
    votes: {},
    step: s.step + 1,
    actBy: secs ? now + secs * 1000 : null,
    shownAt: null,
    nextAt: null,
  };
  return entries.length < 2 ? openReveal(next, now) : next;
}

/** How many votes this player owes the stage. */
function votesDue(s: SlapstickState, id: string): number {
  if (s.phase !== 'vote') return 0;
  if (!isFinal(s)) return s.cards[s.at]!.by.includes(id) ? 0 : 1;
  const open = s.entries.filter((e) => !e.by.includes(id)).length;
  const most = Math.max(1, Math.min(FINAL_VOTES, Math.floor((s.players.length - 1) / 2)));
  return Math.min(open, most);
}

/** Score the stage and show who wrote what. */
function openReveal(s: SlapstickState, now: number): SlapstickState {
  const card = s.cards[s.at]!;
  const final = isFinal(s);
  const cast = Object.values(s.votes).flat().length;
  const how: Matchup['how'] =
    s.entries.length === 0
      ? 'silence'
      : s.entries.length > 1
        ? 'votes'
        : s.entries[0]!.by.length > 1
          ? 'jinx'
          : 'walkover';
  const pool = final ? FINAL_POINTS * (s.rounds + 1) * s.players.length : MATCH_POINTS * s.round;
  let sweep: string | null = null;
  const entries: ShownEntry[] = s.entries.map((e) => {
    const voters = s.players.filter((id) => s.votes[id]?.includes(e.id));
    let points = 0;
    // One line in a final of many isn't worth the whole pool; it takes a matchup's points.
    if (how === 'walkover') points = MATCH_POINTS * s.round;
    else if (how === 'votes' && cast > 0) points = (pool * voters.length) / cast;
    if (how === 'votes' && !final && cast >= 2 && voters.length === cast) {
      sweep = e.id;
      points += SWEEP_POINTS * s.round;
    }
    points = (points * (e.house ? HOUSE_SHARE : 1)) / e.by.length;
    return { ...e, voters, points: Math.round(points / 10) * 10 };
  });
  const gains: Record<string, number> = Object.fromEntries(s.players.map((id) => [id, 0]));
  for (const e of entries) for (const id of e.by) gains[id]! += e.points;
  const matchup: Matchup = {
    n: s.history.length + 1,
    round: s.round,
    final,
    text: card.text,
    players: card.by,
    entries,
    how,
    sweep,
    gains,
  };
  return {
    ...s,
    phase: 'reveal',
    scores: Object.fromEntries(s.players.map((id) => [id, s.scores[id]! + gains[id]!])),
    history: [...s.history, matchup],
    step: s.step + 1,
    actBy: null,
    shownAt: now,
    nextAt: now + (how !== 'votes' ? QUIET_MS : final ? FINAL_REVEAL_MS : REVEAL_MS),
  };
}

/** From a reveal or the scores: the next matchup, the scores, the next round or the end. */
function advance(s: SlapstickState, rng: Rng, now: number): SlapstickState {
  if (s.phase === 'scores') return openRound(s, s.round + 1, rng, now);
  if (s.phase !== 'reveal') return s;
  if (s.at + 1 < s.cards.length) return openStage(s, s.at + 1, rng, now);
  if (isFinal(s))
    return { ...s, phase: 'over', step: s.step + 1, actBy: null, shownAt: null, nextAt: null };
  return { ...s, phase: 'scores', step: s.step + 1, shownAt: now, nextAt: now + SCORES_MS };
}

const finished = (s: SlapstickState, id: string) =>
  s.cards.every((c) => !c.by.includes(id) || Boolean(c.lines[id]));

/** Who still has to act. Secret during a matchup's vote: it leaves out its two authors. */
function pending(s: SlapstickState): string[] {
  if (s.phase === 'write') return s.players.filter((id) => !finished(s, id));
  if (s.phase === 'vote') return s.players.filter((id) => votesDue(s, id) > 0 && !s.votes[id]);
  return [];
}

function force(s: SlapstickState, rng: Rng, now: number): SlapstickState {
  if (s.phase === 'write') return openStage(s, 0, rng, now);
  if (s.phase === 'vote') return openReveal(s, now);
  return s;
}

const settle = (s: SlapstickState, rng: Rng, now: number): SlapstickState =>
  pending(s).length > 0 ? s : force(s, rng, now);

function tableView(s: SlapstickState): SlapstickTableView {
  const voting = s.phase === 'vote';
  return {
    players: s.players,
    rounds: s.rounds,
    round: s.round,
    final: isFinal(s),
    timed: s.times !== null,
    phase: s.phase,
    step: s.step,
    matchups: s.cards.length,
    matchup: s.phase === 'write' ? 0 : s.at + 1,
    done: s.phase === 'write' ? s.players.filter((id) => finished(s, id)) : [],
    stage: voting
      ? { text: s.cards[s.at]!.text, entries: s.entries.map((e) => ({ id: e.id, text: e.text })) }
      : null,
    voted: voting ? Object.keys(s.votes).length : 0,
    voters: voting ? s.players.filter((id) => votesDue(s, id) > 0).length : 0,
    reveal: s.phase === 'reveal' ? s.history.at(-1)! : null,
    scores: s.scores,
    history: s.history,
    actBy: s.actBy,
    shownAt: s.shownAt,
    nextAt: s.nextAt,
  };
}

/** "{wren}", "{wren} and {rook}", "{wren}, {rook} and {finch}". */
function who(ids: string[]): string {
  const n = ids.map((id) => `{${id}}`);
  return n.length <= 1 ? (n[0] ?? '') : `${n.slice(0, -1).join(', ')} and ${n.at(-1)}`;
}
const pts = (n: number) => n.toLocaleString('en-US');
const votes = (n: number) => `${n} ${n === 1 ? 'vote' : 'votes'}`;
const byVotes = (m: Matchup) =>
  [...m.entries].sort((a, b) => b.voters.length - a.voters.length || b.points - a.points);
/** The line (or lines, in a tie) with the most votes; none if nobody voted. */
export function winnersOf(m: Matchup): ShownEntry[] {
  if (m.how === 'walkover') return m.entries;
  if (m.how !== 'votes') return [];
  const top = byVotes(m)[0]!.voters.length;
  return top === 0 ? [] : m.entries.filter((e) => e.voters.length === top);
}

/** What a matchup adds to the recap. */
export function recapOf(m: Matchup): RecapEvent[] {
  const name = m.final ? 'The final' : `Round ${m.round}`;
  const won = winnersOf(m);
  const tag = {
    jinx: 'Jinx',
    silence: 'Silence',
    walkover: 'No contest',
    votes: m.sweep ? 'Clean sweep' : won.length === 1 ? votes(won[0]!.voters.length) : 'Tied',
  }[m.how];
  const base = { round: m.n, data: { kind: 'matchup', how: m.how, final: m.final } };
  const out: RecapEvent[] = [
    {
      ...base,
      actor: won.length === 1 ? won[0]!.by[0] : undefined,
      text:
        m.how === 'jinx'
          ? `${name}, “${m.text}”: ${who(m.entries[0]!.by)} both wrote “${m.entries[0]!.text}”.`
          : m.how === 'silence'
            ? `${name}, “${m.text}”: nobody wrote a word.`
            : `${name}, “${m.text}”`,
      tag,
      tone: m.how === 'silence' ? 'bad' : m.how === 'jinx' ? undefined : 'good',
      key: m.final || m.sweep !== null,
    },
  ];
  if (m.how === 'votes' || m.how === 'walkover')
    for (const e of byVotes(m).slice(0, 4))
      out.push({
        ...base,
        data: { kind: 'line' },
        actor: e.by[0],
        text: `${who(e.by)}: “${e.text}”${e.house ? ' (a house line)' : ''}, ${votes(e.voters.length)}.`,
        tag: `+${pts(e.points)}`,
        tone: won.includes(e) ? 'good' : undefined,
      });
  return out;
}

interface Totals {
  won: number;
  votes: number;
  sweeps: number;
}
function totalsOf(s: SlapstickState): Record<string, Totals> {
  const out: Record<string, Totals> = Object.fromEntries(
    s.players.map((id) => [id, { won: 0, votes: 0, sweeps: 0 }]),
  );
  for (const m of s.history) {
    const won = winnersOf(m);
    for (const e of m.entries)
      for (const id of e.by) {
        const t = out[id]!;
        t.votes += e.voters.length;
        if (won.length === 1 && won[0] === e) t.won++;
        if (m.sweep === e.id) t.sweeps++;
      }
  }
  return out;
}

/** Every line anyone wrote themselves, the best first (by its share of the votes, then votes). */
function bestLines(s: SlapstickState) {
  return s.history
    .filter((m) => m.how === 'votes')
    .flatMap((m) => {
      const cast = m.entries.reduce((n, e) => n + e.voters.length, 0);
      return m.entries.map((e) => ({ m, e, share: cast ? e.voters.length / cast : 0 }));
    })
    .filter((x) => !x.e.house && x.e.voters.length > 0)
    .sort((a, b) => b.e.voters.length - a.e.voters.length || b.share - a.share);
}

function highlightsOf(s: SlapstickState): Highlight[] {
  const out: Highlight[] = [];
  const best = bestLines(s)[0];
  if (best)
    out.push({
      award: 'Line of the night',
      playerIds: best.e.by,
      text: `“${best.e.text}”, ${votes(best.e.voters.length)}`,
      value: best.e.voters.length,
    });
  const totals = totalsOf(s);
  const top = Math.max(...s.players.map((id) => totals[id]!.sweeps));
  if (top > 0)
    out.push({
      award: 'Clean sweeper',
      playerIds: s.players.filter((id) => totals[id]!.sweeps === top),
      text: top === 1 ? 'took every vote in a matchup' : `took every vote ${top} times`,
      value: top,
    });
  return out;
}

/** The stats page: the score race by matchup, the best line, votes, and who laughs at whom. */
function storyOf(s: SlapstickState, winners: string[]): GameStory | undefined {
  const { players: ids, history } = s;
  if (history.length === 0) return undefined;
  const race =
    history.length >= 2
      ? raceStory({
          series: ids.map((id) => ({
            playerId: id,
            points: history.reduce((acc, m) => [...acc, acc.at(-1)! + m.gains[id]!], [0]),
          })),
          winners,
          step: 'matchup',
          title: 'Score',
          unit: ' points',
        })
      : undefined;
  const headlines: StoryHeadline[] = [];
  const facts: StoryFact[] = [];
  const totals = totalsOf(s);
  const best = bestLines(s)[0];
  if (best) {
    headlines.push({
      label: 'Line of the night',
      value: votes(best.e.voters.length),
      detail: `“${best.e.text}”`,
      playerId: best.e.by[0],
    });
    facts.push({
      label: 'Line of the night',
      text: `“${best.m.text}” ${who(best.e.by)}: “${best.e.text}”`,
      playerIds: best.e.by,
      tone: 'good',
    });
  }
  // Who voted for whose lines, over the whole game.
  const fans = new Map<string, number>();
  for (const m of history)
    for (const e of m.entries)
      for (const by of e.by)
        for (const v of e.voters) fans.set(`${v}|${by}`, (fans.get(`${v}|${by}`) ?? 0) + 1);
  const fan = [...fans].sort((a, b) => b[1] - a[1])[0];
  if (fan && fan[1] >= 2) {
    const [voter, author] = fan[0].split('|') as [string, string];
    facts.push({
      label: 'Biggest fan',
      text: `{${voter}} voted for {${author}} ${fan[1] === 2 ? 'twice' : `${fan[1]} times`}.`,
      playerIds: [voter, author],
    });
  }
  const jinx = history.find((m) => m.how === 'jinx');
  if (jinx)
    facts.push({
      label: 'Jinx',
      text: `${who(jinx.entries[0]!.by)} both wrote “${jinx.entries[0]!.text}”.`,
      playerIds: jinx.entries[0]!.by,
    });
  const close = history.filter((m) => !m.final && m.how === 'votes' && winnersOf(m).length === 2);
  if (close.length > 0)
    facts.push({
      label: 'Too close to call',
      text: `${close.length === 1 ? 'One matchup' : `${close.length} matchups`} ended in a tie.`,
    });
  const rows = (value: (t: Totals) => number) =>
    ids
      .map((playerId) => ({ playerId, value: value(totals[playerId]!) }))
      .sort((a, b) => b.value - a.value);
  const bars: StoryBars[] = [
    { title: 'Votes', rows: rows((t) => t.votes) },
    { title: 'Matchups won', rows: rows((t) => t.won) },
  ].filter((b) => b.rows[0]!.value > 0);
  return buildStory({ race, headlines, facts, bars });
}

function resultOf(s: SlapstickState, early: boolean): GameResult {
  const top = Math.max(...s.players.map((id) => s.scores[id]!));
  const winners = s.players.filter((id) => s.scores[id] === top);
  const totals = totalsOf(s);
  const reveal: SlapstickReveal = { players: s.players, scores: s.scores, history: s.history };
  return {
    winners,
    summary: `${who(winners)} ${early ? 'led' : 'won'} with ${pts(top)}`,
    reveal,
    recap: s.history.flatMap(recapOf),
    roundName: 'Matchup',
    story: storyOf(s, winners),
    stats: {
      columns: ['Points', 'Matchups won', 'Votes', 'Clean sweeps'],
      rows: [...s.players]
        .sort((a, b) => s.scores[b]! - s.scores[a]!)
        .map((playerId) => {
          const t = totals[playerId]!;
          return { playerId, values: [s.scores[playerId]!, t.won, t.votes, t.sweeps] };
        }),
    },
    highlights: highlightsOf(s),
    standings: s.players.map((playerId) => ({
      playerId,
      outcome:
        winners.length === s.players.length ? 'draw' : winners.includes(playerId) ? 'win' : 'loss',
    })),
  };
}

export const defaultOptions = (): SlapstickOptions => ({
  length: 'Standard',
  timer: 'Relaxed',
  prompts: 'Mixed',
});

export const slapstick: GameModule<
  SlapstickState,
  SlapstickAction,
  SlapstickPlayerView,
  SlapstickTableView,
  SlapstickOptions
> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions,

  setup({ playerIds, options, rng, now }) {
    const base: SlapstickState = {
      players: playerIds,
      rounds: ROUNDS[options.length],
      times: TIMES[options.timer],
      prompts: options.prompts,
      phase: 'write',
      round: 1,
      cards: [],
      at: 0,
      entries: [],
      votes: {},
      scores: Object.fromEntries(playerIds.map((id) => [id, 0])),
      history: [],
      used: [],
      step: 0,
      actBy: null,
      shownAt: null,
      nextAt: null,
    };
    return openRound(base, 1, rng, now);
  },

  getPlayerView(s, playerId) {
    return {
      ...tableView(s),
      me: playerId,
      tasks:
        s.phase === 'write'
          ? s.cards
              .filter((c) => c.by.includes(playerId))
              .map((c) => ({
                id: c.id,
                text: c.text,
                line: c.lines[playerId] ?? null,
                house: (c.help[playerId] ?? []).map((i) => promptOf(c.src).lines[i]!),
              }))
          : [],
      mine:
        s.phase === 'vote' ? s.entries.filter((e) => e.by.includes(playerId)).map((e) => e.id) : [],
      votesDue: votesDue(s, playerId),
      myVotes: s.phase === 'vote' ? (s.votes[playerId] ?? []) : [],
    };
  },
  getTableView: tableView,

  applyAction(s, playerId, action, rng, now) {
    if (s.phase === 'over') throw new GameError('GAME_OVER', 'The game is over.');
    if (!s.players.includes(playerId))
      throw new GameError('NOT_A_PLAYER', 'You’re not in this game.');

    const myCard = (id: string): Card => {
      if (s.phase !== 'write') throw new GameError('WRONG_PHASE', 'Writing is closed.');
      const card = s.cards.find((c) => c.id === id && c.by.includes(playerId));
      if (!card) throw new GameError('BAD_PROMPT', 'That prompt isn’t yours.');
      return card;
    };
    const withCard = (card: Card): SlapstickState => ({
      ...s,
      cards: s.cards.map((c) => (c.id === card.id ? card : c)),
    });

    switch (action.type) {
      case 'write': {
        const card = myCard(action.id);
        const text = cleanLine(action.text);
        if (!text) throw new GameError('EMPTY', 'Write a line first.');
        if (text.length > LINE_MAX)
          throw new GameError('TOO_LONG', `Keep it under ${LINE_MAX} characters.`);
        if (card.lines[playerId] === text) return s;
        return settle(withCard({ ...card, lines: { ...card.lines, [playerId]: text } }), rng, now);
      }

      case 'help': {
        const card = myCard(action.id);
        if (card.help[playerId]) return s;
        // The lines handed out least so far, so two players on a prompt never get the same ones.
        const handed = Object.values(card.help).flat();
        const count = (i: number) => handed.filter((h) => h === i).length;
        const lines = rng
          .shuffle(promptOf(card.src).lines.map((_, i) => i))
          .sort((a, b) => count(a) - count(b))
          .slice(0, HELP_LINES);
        return withCard({ ...card, help: { ...card.help, [playerId]: lines } });
      }

      case 'vote': {
        if (s.phase !== 'vote') throw new GameError('WRONG_PHASE', 'It isn’t time to vote.');
        const due = votesDue(s, playerId);
        if (due === 0) throw new GameError('OWN_LINE', 'You’re on stage. The others vote.');
        const ids = [...new Set(action.ids)];
        for (const id of ids) {
          const e = s.entries.find((x) => x.id === id);
          if (!e) throw new GameError('BAD_VOTE', 'That line isn’t on stage.');
          if (e.by.includes(playerId))
            throw new GameError('OWN_LINE', 'That’s your own line. Pick another.');
        }
        if (ids.length !== due)
          throw new GameError('VOTE_COUNT', `Pick ${due} ${due === 1 ? 'line' : 'lines'}.`);
        return settle({ ...s, votes: { ...s.votes, [playerId]: ids } }, rng, now);
      }

      case 'nudge': {
        if (s.phase !== 'write' && s.phase !== 'vote')
          throw new GameError('WRONG_PHASE', 'There’s nobody to hurry.');
        if (pending(s).includes(playerId))
          throw new GameError('NOT_DONE', 'Finish your own first.');
        const at = now + NUDGE_MS;
        if (s.actBy !== null && s.actBy <= at) return s;
        return { ...s, actBy: at };
      }

      case 'next':
        return action.after === s.step ? advance(s, rng, now) : s;
    }
  },

  // Nobody by name while a matchup is voted on: the two left out would be its authors.
  waitingOn: (s) => (s.phase === 'vote' && !isFinal(s) ? [] : pending(s)),

  nextTimer(s) {
    if ((s.phase === 'reveal' || s.phase === 'scores') && s.nextAt)
      return { id: 'next', at: s.nextAt };
    if ((s.phase === 'write' || s.phase === 'vote') && s.actBy) return { id: 'act', at: s.actBy };
    return null;
  },

  onTimer(s, id, rng, now) {
    if (id === 'next') return advance(s, rng, now);
    if (id === 'act') return force(s, rng, now);
    return s;
  },

  announce(prev, next) {
    if (!prev || next.history.length === prev.history.length) return [];
    const m = next.history.at(-1)!;
    const won = winnersOf(m);
    if (m.how === 'jinx') return [`Jinx! ${who(m.entries[0]!.by)} wrote the same line.`];
    if (won.length !== 1) return [];
    return [`${who(won[0]!.by)} took ${m.final ? 'the final' : 'it'} with “${won[0]!.text}”.`];
  },

  botDelayMs: (s) => (s.phase === 'write' ? 1_500 : 2_500),
  bot: slapstickBot,

  partialResult(s) {
    if (s.phase === 'over' || s.history.length === 0) return null;
    return resultOf(s, true);
  },

  getResult(s) {
    return s.phase === 'over' ? resultOf(s, false) : null;
  },
};
