import type { ZodType } from 'zod';
import type { Rng } from './rng';
import type { BotLevel } from './protocol';

/**
 * The game module contract. Every game implements GameModule so the platform can run it without
 * special cases. Changing this file affects every game: ask the repo owner first.
 */

export type GameCategory = 'social-deduction' | 'card' | 'board' | 'word' | 'mini';

export interface GameMeta {
  /** Stable id used in URLs and storage, e.g. "avalon". */
  id: string;
  name: string;
  /** One line for the catalog card. */
  tagline: string;
  minPlayers: number;
  maxPlayers: number;
  category: GameCategory;
  /** Typical length range in minutes. */
  minutes: [number, number];
  complexity: 1 | 2 | 3;
}

export interface SetupContext<Options> {
  /** Seated players, in seat order. */
  playerIds: string[];
  options: Options;
  /** Seeded and injected so tests are deterministic. */
  rng: Rng;
  /** Server time in ms. Rules never read the clock themselves (approved 2026-10-13). */
  now: number;
  /** For a linked game: what its `GameLink.start` returned (e.g. the other app's room). */
  linked?: unknown;
  /**
   * Casino mode only: the play chips each player brings to this table. The game starts them with
   * exactly these (never a starting stack of its own) and lends nothing.
   */
  purse?: Record<string, number>;
}

/**
 * Casino mode: how a game plays with chips that stay with their owners from game to game. The
 * lobby hands them over in `SetupContext.purse` and takes them back when the game ends, however
 * it ends.
 */
export interface CasinoRules<State, Options> {
  /** The fewest chips that get a player dealt in with these options. */
  least(options: Options): number;
  /** Everyone's chips now, with any bet still on the table counted as theirs. */
  purse(state: State): Record<string, number>;
  /** Options that mean nothing here, such as a starting stack; the lobby hides them. */
  hides?: string[];
  /** The host hands everyone this many more. A game in mid-hand may hold them for the next one. */
  give(state: State, amount: number): State;
}

/** A timer a game wants fired: `onTimer(state, id, now)` runs once server time reaches `at`. */
export interface GameTimer {
  id: string;
  /** Server time in ms. */
  at: number;
}

/**
 * A line the platform posts in chat on a game's behalf, e.g. "Roles are dealt." Write players as
 * `{playerId}`; the platform swaps in their current name.
 */
export type Announcement = string;

/**
 * One entry in a game's recap timeline. Games append these to their own state as they go, so the
 * recap is built from what happened, never reconstructed afterward. `secret` holds the hidden
 * truth behind a public event; it is only ever shown once the game is over.
 */
export interface RecapEvent {
  round?: number;
  /** Player id of whoever acted, if anyone. */
  actor?: string;
  /** What everyone could see at the time, e.g. "Ana proposed Ben, Cy and Dee". */
  text: string;
  /** What was hidden at the time, e.g. "Cy played Fail". */
  secret?: string;
  /** A short outcome chip shown beside the event: "Failed, 2 Fail cards", "Bankrupt", "+340". */
  tag?: string;
  /** Colors the event's chip and edge: 'good' (it went well, or the winning side scored), 'bad'. */
  tone?: 'good' | 'bad';
  /** A turning point. The TV, which only has room for a few lines, shows these first. */
  key?: boolean;
  /** Free-form structured data for a game's own recap renderer. */
  data?: unknown;
}

/**
 * Per-player numbers for the end screen, one column per measure ("Chips", "Biggest pot").
 * Rows follow the order given, so games put the winner first.
 */
export interface RecapStats {
  columns: string[];
  rows: { playerId: string; values: (string | number)[] }[];
}

/**
 * How one player finished a game, for lobby stats. `team` and `role` are display labels
 * ("Evil", "Assassin"); leave them out when a game has no teams or roles.
 */
export interface Standing {
  playerId: string;
  outcome: 'win' | 'loss' | 'draw';
  team?: string;
  role?: string;
}

/**
 * A standout moment for the night's awards ("Best word: QUIXOTIC for 98, by Bran"). Across the
 * night, the highest `value` under each `award` wins it. Public, like the rest of a result.
 */
export interface Highlight {
  /** The award's name, the same in every game of this kind: "Best word", "Biggest pot". */
  award: string;
  playerIds: string[];
  /** What happened, without the names: "QUIXOTIC for 98". */
  text: string;
  /** Bigger is better, to compare across games. */
  value: number;
}

/**
 * The end-of-game stats page: a few big numbers, charts of how the game went, comparisons and
 * fun facts. Every part is optional and public. Text may name players as `{playerId}`.
 * `storyFromSeries` (story.ts) works out lead changes, the biggest lead and comebacks from a
 * score history, so a game mostly records its running scores and adds its own facts.
 */
export interface GameStory {
  /** Up to four big numbers for the top of the page: "Winning margin +42", "Lead changes 6". */
  headlines?: StoryHeadline[];
  /** Something over the course of the game, one line per player: chips by hand, VP by turn. */
  charts?: StoryChart[];
  /** One measure compared across players: shots fired, words played, bluffs called. */
  bars?: StoryBars[];
  /** Fun facts and superlatives, best first. */
  facts?: StoryFact[];
}

export interface StoryHeadline {
  /** "Winning margin", "Biggest pot", "Lead changes". */
  label: string;
  /** Short and big: "+42", "1,240", "6", "QUIXOTIC". */
  value: string;
  /** One line under it: "{p1} over {p2}", "on hand 14". */
  detail?: string;
  /** Whose number it is, to show their token. */
  playerId?: string;
}

export interface StoryChart {
  /** "Chips", "Victory points", "Score". */
  title: string;
  /** What each step along the bottom is called: "Hand", "Turn", "Round". */
  xLabel?: string;
  /** The label at the right end instead of "<xLabel> <last step>", e.g. a time: "2:10". */
  xEnd?: string;
  /** Points are cumulative running totals (a race), or per-step values. Defaults to 'race'. */
  kind?: 'race' | 'per-step';
  /** One line per player (or per team, with `label`). Each point is the value after step i (0 = start). */
  series: { playerId?: string; label?: string; points: number[] }[];
  /** Moments to pin on the chart: "{p} doubles". `x` indexes into points. */
  marks?: { x: number; text: string }[];
}

export interface StoryBars {
  /** "Shots fired", "Words played". */
  title: string;
  rows: {
    playerId?: string;
    label?: string;
    value: number;
    /** Shown instead of the number: "62%". */ display?: string;
  }[];
}

export interface StoryFact {
  /** A short kicker: "Comeback", "Ice cold", "Nemesis". */
  label: string;
  /** The fact itself: "{p3} was last after hand 9 and still won." */
  text: string;
  /** Who it's about, for their tokens. */
  playerIds?: string[];
  /** 'good' for a feat, 'bad' for a blunder. */
  tone?: 'good' | 'bad';
}

export interface GameResult {
  /** Player ids of the winners. */
  winners: string[];
  /** e.g. "Good wins: Merlin survived". */
  summary: string;
  /** Full state that is safe to show everyone now that the game is over. */
  reveal: unknown;
  /** Ordered timeline of the game, secrets included. */
  recap: RecapEvent[];
  /**
   * Optional per-player outcome, team and role, used for lobby stats. When a game leaves it
   * out, the platform derives win/loss from `winners`.
   */
  standings?: Standing[];
  /** Optional standout moments for the night's awards. */
  highlights?: Highlight[];
  /** What a recap `round` is called here: "Quest", "Hand", "Turn". Defaults to "Round". */
  roundName?: string;
  /** Optional per-player numbers, shown as a table on phones and beside each standing on the TV. */
  stats?: RecapStats;
  /** Optional stats page: big numbers, charts, comparisons and fun facts. */
  story?: GameStory;
}

export interface GameModule<State, Action, View, TableView, Options> {
  meta: GameMeta;
  optionsSchema: ZodType<Options>;
  /** Zod schema for one action, used to validate untrusted client input before applyAction. */
  actionSchema: ZodType<Action>;
  /**
   * Optional server-only actions (2026-11-26, for live rooms such as the Contact maze):
   * moves only the server makes, e.g. a live room reporting its scores. Never reachable from a
   * phone: the runtime applies them through `serverAction`, not the HTTP action route, which
   * validates with `actionSchema` only. Validated with this schema, then `applyServerAction`.
   */
  serverActionSchema?: ZodType<unknown>;
  /** Applies a server-only action (see serverActionSchema). Throws GameError to refuse it. */
  applyServerAction?(state: State, action: unknown, now: number): State;
  defaultOptions(playerCount: number): Options;
  /** Error text to show the host, or null if these options work for this many players. */
  validateOptions?(options: Options, playerCount: number): string | null;

  setup(ctx: SetupContext<Options>): State;
  /** Everything this player may see right now. One of only two gates on hidden information. */
  getPlayerView(state: State, playerId: string): View;
  /** Public-only view: the TV and every phone render this. Must contain no secrets at all. */
  getTableView(state: State): TableView;
  /**
   * Returns the next state, or throws GameError if the action is illegal. Must not mutate.
   * `now` is server time in ms, for timed phases.
   */
  applyAction(state: State, playerId: string, action: Action, rng: Rng, now: number): State;
  /** Null while the game is in progress. */
  getResult(state: State): GameResult | null;

  /**
   * Optional, for timed phases. The platform checks `nextTimer` lazily on every read and write
   * (there are no alarms on Vercel) and calls `onTimer` once `now >= at`; screens poll right at
   * `at`, so a timer fires within a moment of it whenever anyone has the game open. A timer's
   * time is public (it's sent to every screen). `onTimer` returning the same state means nothing
   * happened. Must not mutate. Put deadlines a screen should count down in the table view.
   */
  nextTimer?(state: State): GameTimer | null;
  onTimer?(state: State, timerId: string, rng: Rng, now: number): State;

  /**
   * Optional: who the game is waiting on right now (whose turn it is, who still has to vote).
   * Public facts only; the platform uses it to alert those players on their phones.
   */
  waitingOn?(state: State): string[];

  /**
   * Optional chat lines for what just happened (prev is null right after setup). Public facts
   * only: everyone in the lobby reads them.
   */
  announce?(prev: State | null, next: State): Announcement[];

  /**
   * Optional (2026-10-24: "End Game still saves progress of any rounds"): the result if
   * the host ended the game right now, decided by the rounds played so far (the leader wins).
   * Null while nothing has been decided yet. The host is offered to save it when ending early.
   */
  partialResult?(state: State): GameResult | null;

  /**
   * Optional: a computer player's next move (2026-10-24: "play against bots"). The
   * platform asks each bot seat the game is waiting on, a moment after the last move, and plays
   * what this returns through `applyAction`. It sees only that bot's own view and the table view,
   * so a bot never knows more than a person in its seat would. Null means nothing to do now.
   * Randomness comes from `ctx.rng`. Games without it can't be started with bots seated.
   */
  bot?(ctx: BotContext<View, TableView>): Action | null;
  /**
   * How long a bot waits after the last move before making its own, in ms (default 2000). Each
   * move takes between 0.8 and 1.8 times this, so bots keep a person's uneven pace. A function
   * gets the state, for a game that wants longer after some moves (Catan, after a roll).
   */
  botDelayMs?: number | ((state: State) => number);
  /**
   * Optional, for real-time games whose bots always have something to do (Maze, 2026-11-14:
   * "bots 2 and 3 barely move"). Each bot keeps its own clock: it moves `botDelayMs` (times
   * 0.8 to 1.8) after its own last move, whatever anyone else does, and every bot whose moment
   * has come moves on the same read, the longest-waiting first. Their moments aren't sent to
   * screens as the next timer: the game's live poll is what brings reads round. Without it,
   * one bot moves at a time, a moment after anyone's last move (right for turn-based games).
   */
  realTime?: boolean;

  /**
   * Set false in a puzzle race that isn't `realTime`: the lobby's "play for people who are away"
   * (Lobby.playForAway) would solve the puzzle for them. Real-time games are always left alone.
   */
  playForAway?: false;

  /** Optional: this game can be played in casino mode, for chips kept between games. */
  casino?: CasinoRules<State, Options>;

  /** Played in another app through a `GameLink` registered with the runtime (see GameLink). */
  linked?: boolean;
}

/** What a bot decides from: exactly what a person in its seat would see. */
export interface BotContext<View, TableView> {
  /** The bot's own player id. */
  playerId: string;
  /** Seated players, in seat order. */
  playerIds: string[];
  view: View;
  tableView: TableView;
  rng: Rng;
  /** Server time in ms. */
  now: number;
  /** How well this bot plays: use `botChoose` and `botSlips` (bots.ts) to vary its choices. */
  level: BotLevel;
}

/**
 * Linked games (2026-10-13) are played in another app, e.g. the live Avalon app. Jackdaw
 * is their lobby: the module still declares meta, options and views, and sets `linked: true`.
 * The server registers a `GameLink` for it with the room runtime, which does the network calls
 * outside the pure lobby machine:
 *
 * - On Start (and Play again) the runtime calls `start` before the session is created and passes
 *   what it returns to `setup` as `ctx.linked`. If it throws, nothing changes and the host sees
 *   the error.
 * - While the session runs, polls call `check` at most every few seconds. `over` with a result
 *   finishes the game as usual (history, scores, results screen); `abandoned` goes back to the
 *   lobby with nothing scored.
 * - When the Jackdaw host ends the game early, the runtime calls `end` (if given) after saving,
 *   so the other app closes its game too. A failed `end` is logged, not shown.
 *
 * See docs/avalon/LINK.md.
 */
export interface GameLink<State = unknown, Options = unknown> {
  start(ctx: LinkStartContext<Options>): Promise<unknown>;
  check(state: State): Promise<LinkStatus>;
  end?(state: State): Promise<void>;
}

export interface LinkStartContext<Options> {
  lobbyCode: string;
  hostId: string;
  /** Seated players, in seat order. */
  players: { id: string; name: string; avatar: { crest: string; tint: string } }[];
  options: Options;
  /** This lobby's page, for the other app's "Back to Jackdaw" link. */
  returnUrl: string;
  /** The starter's day/dark choice. */
  look: 'light' | 'dark';
}

export type LinkStatus =
  { over: false } | { over: true; result: GameResult } | { over: true; abandoned: true };

/** A module with its type parameters erased, as the platform sees it. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyGameModule = GameModule<any, any, any, any, any>;

/** Every registered game, by id. */
export type GameRegistry = Readonly<Record<string, AnyGameModule>>;

/** Props for a game's phone screen. The table view is always included, so no TV is needed. */
export interface PlayerScreenProps<View, TableView, Action> {
  view: View;
  tableView: TableView;
  /** This player's id. */
  me: string;
  players: { id: string; name: string }[];
  /** Resolves true once the move is saved, false if it was refused (the platform shows why). */
  sendAction(action: Action): Promise<boolean>;
  /** Server time in ms, corrected for this device's clock drift. */
  now(): number;
  /** Reactions from the last few seconds, for the game to draw over its own seats. */
  reactions: Reaction[];
}

/** Props for a game's TV screen. It only ever gets the public table view. */
export interface TvScreenProps<TableView> {
  tableView: TableView;
  players: { id: string; name: string }[];
  /** Server time in ms, corrected for this device's clock drift. */
  now(): number;
  reactions: Reaction[];
}

/** A short-lived pop-up over a player's seat (Avalon's six reactions, offered to every game). */
export interface Reaction {
  id: string;
  playerId: string;
  /** One of REACTIONS, in packages/engine/src/protocol.ts. */
  kind: string;
  /** Server time in ms. */
  at: number;
}
