import { z } from 'zod';
import type { Casino } from './casino';
import type { GameResult, Reaction, Standing, Highlight } from './contract';

/**
 * Wire protocol shared by web and server. Changing message shapes affects every client: ask
 * owner first.
 *
 * Transport today is HTTP polling: a client POSTs one
 * ClientMessage at a time and reads back a LobbySnapshot. The plan's server→client `lobby`,
 * `view`, `results` and `error` messages are fields of that snapshot (or an ErrorBody).
 */

/** 4 letters, no ambiguous characters (no I, L, O). Digits are never used. */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ';
export const LobbyCode = z
  .string()
  .transform((s) => s.trim().toUpperCase())
  .pipe(z.string().regex(new RegExp(`^[${CODE_ALPHABET}]{4}$`), 'Lobby codes are 4 letters'));

/**
 * A name as shown: compatibility-normalized (NFKC), with control, format (zero-width, bidi
 * override) and blank-filler characters removed and spacing collapsed, then length-checked.
 */
export const PlayerName = z
  .string()
  .max(200, 'Names can be up to 20 characters')
  .transform((s) =>
    s
      .normalize('NFKC')
      .replace(/\s+/gu, ' ')
      .replace(/[\p{C}⠀ㅤᅟᅠﾠ]+/gu, '')
      .replace(/\s+/gu, ' ')
      .trim(),
  )
  .pipe(z.string().min(1, 'Pick a name').max(20, 'Names can be up to 20 characters'));

/** Longest id string a client may send (player and session ids are about 10 characters). */
export const ID_MAX = 64;
/** Limits on `setOptions`, so a lobby document can't be bloated through it. */
export const OPTIONS_MAX_BYTES = 4096;
export const OPTIONS_MAX_KEYS = 40;
const GameOptionsInput = z
  .record(z.string().max(64), z.unknown())
  .refine((o) => Object.keys(o).length <= OPTIONS_MAX_KEYS, 'Too many options.')
  .refine((o) => JSON.stringify(o).length <= OPTIONS_MAX_BYTES, 'Those options are too large.');

export const Avatar = z.object({
  crest: z.string().min(1).max(32),
  tint: z.string().min(1).max(32),
});
export type Avatar = z.infer<typeof Avatar>;

/** How well a computer player plays (see bots.ts). */
export const BotLevel = z.enum(['easy', 'normal', 'hard']);
export type BotLevel = z.infer<typeof BotLevel>;

export const MAX_PLAYERS = 15;
export const CHAT_LIMIT = 120;
export const REJOIN_CODE_ALPHABET = CODE_ALPHABET;

/** Quick reactions that pop over a player's seat, as in Avalon. */
export const REACTIONS = ['up', 'down', 'hmm', 'sus', 'wow', 'haha'] as const;
export type ReactionKind = (typeof REACTIONS)[number];
export const REACTION_NAMES: Record<ReactionKind, string> = {
  up: 'Thumbs up',
  down: 'Thumbs down',
  hmm: 'Hmm',
  sus: 'Suspicious',
  wow: 'Shocked',
  haha: 'Laughing',
};
/** How long a reaction stays on the table, and how often one player may send one. */
export const REACTION_MS = 6_000;
export const REACTION_GAP_MS = 800;

/** Messages a client can send. `type` is the discriminator. */
export const ClientMessage = z.discriminatedUnion('type', [
  z.object({ type: z.literal('join'), name: PlayerName, avatar: Avatar.optional() }),
  z.object({ type: z.literal('setGame'), gameId: z.string().min(1).max(40).nullable() }),
  z.object({ type: z.literal('setOptions'), options: GameOptionsInput }),
  /** `look` is the starter's day/dark choice, for games played in another app (Avalon). */
  z.object({ type: z.literal('start'), look: z.enum(['light', 'dark']).optional() }),
  z.object({
    type: z.literal('action'),
    /** The session the player was looking at; actions from an earlier game are rejected. */
    sessionId: z.string().min(1).max(ID_MAX),
    /** Last seq the player saw. Must not be ahead of the server. */
    seq: z.number().int().nonnegative(),
    action: z.unknown(),
  }),
  z.object({ type: z.literal('playAgain'), look: z.enum(['light', 'dark']).optional() }),
  z.object({ type: z.literal('backToLobby') }),
  z.object({ type: z.literal('kick'), playerId: z.string().min(1).max(ID_MAX) }),
  z.object({ type: z.literal('transferHost'), playerId: z.string().min(1).max(ID_MAX) }),
  z.object({ type: z.literal('leave') }),
  // Platform features carried over from Avalon (kickoff decision).
  z.object({ type: z.literal('rename'), name: PlayerName }),
  z.object({ type: z.literal('setAvatar'), avatar: Avatar }),
  z.object({ type: z.literal('chat'), text: z.string().trim().min(1).max(280) }),
  z.object({ type: z.literal('createRejoinCode') }),
  z.object({ type: z.literal('resetScores') }),
  // Added 2026-10-13 with the owner's approval: platform features for every game.
  /** `save` (2026-10-24): record the rounds played so far, when the game can (`canSave`). */
  z.object({ type: z.literal('endGame'), save: z.boolean().optional() }),
  z.object({ type: z.literal('react'), kind: z.enum(REACTIONS) }),
  // Added 2026-10-24 ("play against bots"): the host seats a computer player.
  z.object({ type: z.literal('addBot') }),
  // Added 2026-10-24 ("set difficulty level with bots", "game wide"): every bot's level.
  z.object({ type: z.literal('setBotLevel'), level: BotLevel }),
  // Added 2026-11 (security review): the host closes the lobby to new players, or reopens it.
  z.object({ type: z.literal('setLocked'), locked: z.boolean() }),
  // Added 2026-12: play a move for someone whose phone has been away on their turn, or wait.
  z.object({ type: z.literal('setPlayForAway'), on: z.boolean() }),
  // Added 2026-12: casino mode. `pool` deals everyone that many chips afresh; null ends it.
  z.object({
    type: z.literal('setCasino'),
    pool: z.union([z.literal(500), z.literal(1000), z.literal(2500), z.literal(5000)]).nullable(),
  }),
  z.object({ type: z.literal('setCasinoRefill'), on: z.boolean() }),
  /** Casino mode: separate tables side by side, or everyone at one (see tables.ts). */
  z.object({ type: z.literal('setTables'), on: z.boolean() }),
  z.object({ type: z.literal('openTable'), gameId: z.string().min(1).max(40) }),
  z.object({ type: z.literal('sit'), tableId: z.string().min(1).max(ID_MAX) }),
  z.object({ type: z.literal('standUp') }),
  z.object({ type: z.literal('closeTable'), tableId: z.string().min(1).max(ID_MAX) }),
  /** The host hands everyone more chips, in a game or between them. */
  z.object({
    type: z.literal('giveChips'),
    amount: z.union([z.literal(100), z.literal(500), z.literal(1000)]),
  }),
  // The host answers a removed player who is asking to come back (see `LobbySnapshot.knocks`).
  z.object({
    type: z.literal('answerKnock'),
    id: z.string().min(1).max(ID_MAX),
    allow: z.boolean(),
  }),
]);
export type ClientMessage = z.infer<typeof ClientMessage>;

/** Body for creating a lobby (POST /api/lobby). */
export const CreateLobbyRequest = z.object({
  name: PlayerName,
  avatar: Avatar.optional(),
  /** Set when created from the catalog, so the game is preselected. */
  gameId: z.string().min(1).max(40).optional(),
});

/** Body for moving a seat to this device with a rejoin code. */
export const REJOIN_CODE_LENGTH = 6;
export const RedeemRejoinRequest = z.object({
  rejoinCode: z
    .string()
    .max(64)
    .transform((s) => s.trim().toUpperCase())
    .pipe(z.string().regex(new RegExp(`^[A-Z]{${REJOIN_CODE_LENGTH}}$`))),
});

export type LobbyStatus = 'waiting' | 'in_game' | 'results';

export interface PublicPlayer {
  id: string;
  name: string;
  avatar: Avatar;
  /** Seen within the last 45 seconds. */
  online: boolean;
  joinedAt: number;
  /** False while a game they joined too late for is running (they watch the table view). */
  seated: boolean;
  /** A computer player the host added. Always online; plays through the game's `bot`. */
  bot?: true;
}

/**
 * A chat line. Players write ones with a `playerId`; the platform and games post `system` lines
 * ("{p1} joined.") where `{playerId}` stands for that player's name, filled in when shown.
 */
export interface ChatMessage {
  id: string;
  /** Who wrote it. Absent on system lines. */
  playerId?: string;
  system?: true;
  text: string;
  at: number;
  /** System lines only: names when it was posted, for players who have since left. */
  names?: Record<string, string>;
}

/** A system line's text with each `{playerId}` replaced by that player's name. */
export function systemText(message: ChatMessage, names: Record<string, string>): string {
  return message.text.replace(
    /\{([A-Za-z0-9_-]+)\}/g,
    (whole, id: string) => names[id] ?? message.names?.[id] ?? whole,
  );
}

/** One finished game. The lobby's history is the source of truth for stats. */
export interface HistoryEntry {
  gameId: string;
  startedAt: number;
  endedAt: number;
  summary: string;
  winners: string[];
  /** Everyone who played, in seat order. */
  players: string[];
  /** Names as they were at the time, so stats survive people leaving or renaming. */
  names: Record<string, string>;
  /** Every player's outcome (and team and role, when the game has them). */
  standings: Standing[];
  /** The game's standout moments, for the night's awards. */
  highlights?: Highlight[];
}

export interface ScoreLine {
  wins: number;
  losses: number;
  played: number;
}

/** One casino table as everyone sees it from the floor. */
export interface TableInfo {
  id: string;
  gameId: string;
  status: LobbyStatus;
  /** Who chose the game and starts it. */
  keeperId: string;
  playerIds: string[];
}

/** What one caller receives. Players get their own `view`; TVs and spectators don't. */
export interface LobbySnapshot {
  code: string;
  version: number;
  hostId: string;
  status: LobbyStatus;
  players: PublicPlayer[];
  /** TV screens seen recently. Not players. */
  displays: number;
  selectedGameId: string | null;
  gameOptions: Record<string, unknown>;
  /** How well every bot at the table plays. */
  botLevel: BotLevel;
  /** The latest games, newest first (at most 10). The full record comes from the stats endpoint. */
  history: HistoryEntry[];
  /** How many games the lobby has recorded in total. */
  historyCount: number;
  scores: Record<string, ScoreLine>;
  chat: ChatMessage[];
  /** Reactions from the last few seconds, oldest first. */
  reactions: Reaction[];
  /** The caller's player id, or null for a TV display. */
  me: string | null;
  session: { id: string; gameId: string; seq: number; startedAt: number } | null;
  /** Server time when this was sent, so screens can correct their clock for countdowns. */
  serverNow: number;
  /** When the running game's next timer fires (server time), so clients can poll right then. */
  timerAt?: number;
  /** Who the running game is waiting on, so their phones can alert them. */
  waitingOn?: string[];
  /** The running game has rounds worth saving if the host ends it now (`endGame { save }`). */
  canSave?: true;
  /** This player's private view. Only for seated players during a game. */
  view?: unknown;
  /** Public table view. Everyone gets it during a game. */
  tableView?: unknown;
  /** Final result and full reveal, once the game is over. */
  results?: GameResult & { gameId: string };
  /** Present (true) when the host has locked the lobby to new players. */
  locked?: true;
  /** Present (true) when the table plays for people who are away on their turn. */
  playForAway?: true;
  /** Casino mode: everyone's chips between games (a running game shows its own). */
  casino?: Casino;
  /** Casino mode with separate tables: all of them. Absent when everyone plays at one. */
  tables?: TableInfo[];
  /**
   * The table the caller sits at. The rest of the snapshot is then that table's: its people, its
   * game, and its keeper as `hostId`. `houseId` is the lobby's own host.
   */
  tableId?: string;
  houseId?: string;
  /** Host only: removed players asking to come back; answer with `answerKnock`. */
  knocks?: { id: string; name: string; avatar: Avatar }[];
  /** The caller's own active rejoin code, if they made one. */
  rejoinCode?: { code: string; expiresAt: number };
}

export type ErrorCode =
  | 'BAD_REQUEST'
  | 'NOT_FOUND'
  | 'NOT_HOST'
  | 'NOT_A_PLAYER'
  | 'LOBBY_FULL'
  | 'WRONG_STATUS'
  | 'UNKNOWN_GAME'
  | 'NO_GAME'
  | 'PLAYER_COUNT'
  | 'BAD_OPTIONS'
  | 'STALE'
  | 'AVATAR_TAKEN'
  | 'NAME_TAKEN'
  | 'RATE_LIMITED'
  | 'REJOIN_INVALID'
  | 'UNAUTHORIZED'
  | 'BUSY'
  | 'NOT_SET_UP'
  | 'LOCKED'
  | 'ASK_HOST'
  | 'BLOCKED'
  | 'INTERNAL'
  | 'TOO_LARGE'
  // Game modules add their own codes, e.g. NOT_YOUR_TURN.
  | (string & {});

export interface ErrorBody {
  error: { code: ErrorCode; message: string };
}
