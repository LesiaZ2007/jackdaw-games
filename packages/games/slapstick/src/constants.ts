/**
 * Slapstick's numbers, apart from the rules so screens can use them without importing the bank
 * (which must never reach a browser).
 */

export const LENGTHS = ['Short', 'Standard', 'Long'] as const;
export const TIMERS = ['Relaxed', 'Quick', 'Off'] as const;
export const PROMPTS = ['Mixed', 'General', 'About us'] as const;

/** Rounds of matchups before the final. */
export const ROUNDS: Record<(typeof LENGTHS)[number], number> = { Short: 1, Standard: 2, Long: 3 };

/** Seconds to write (two prompts, or the final's one) and to vote (a matchup, or the final). */
export interface Times {
  write: number;
  vote: number;
  finalWrite: number;
  finalVote: number;
}
export const TIMES: Record<(typeof TIMERS)[number], Times | null> = {
  Relaxed: { write: 120, vote: 30, finalWrite: 75, finalVote: 45 },
  Quick: { write: 70, vote: 18, finalWrite: 45, finalVote: 30 },
  Off: null,
};
/** Once someone who's done starts the countdown, the rest have this long. */
export const NUDGE_MS = 20_000;

/** Longest line, in characters. */
export const LINE_MAX = 60;
/** House lines handed to someone who asks. */
export const HELP_LINES = 2;
/** In a Mixed game, about one prompt in this many is about someone at the table. */
export const ABOUT_EVERY = 4;

/** A matchup's points, split by its votes. Times the round. */
export const MATCH_POINTS = 1000;
/** For taking every vote, when there were at least two. Times the round. */
export const SWEEP_POINTS = 250;
/** The final's pool is this per player, times the rounds plus one, split by its votes. */
export const FINAL_POINTS = 500;
/** Most votes anyone gives in the final. */
export const FINAL_VOTES = 3;
/** A house line used as it came is worth this share. */
export const HOUSE_SHARE = 0.5;

/** How long a matchup's reveal, one with no vote, the final's reveal and the scores stay up. */
export const REVEAL_MS = 8_000;
export const QUIET_MS = 5_000;
export const FINAL_REVEAL_MS = 14_000;
export const SCORES_MS = 8_000;
