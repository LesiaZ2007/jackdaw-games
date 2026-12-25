/** Everything both the rules and the screens need. No clues here: the bank stays on the server. */

export const LENGTHS = ['Quick', 'One board', 'Two boards'] as const;
export const TIMES = ['Quick', 'Normal', 'Relaxed'] as const;

/** Columns on every board. */
export const COLS = 5;
/** Which of a category's five clues (easy to hard) are laid out, by length. */
export const ROWS = {
  Quick: [0, 2, 4],
  'One board': [0, 1, 2, 3, 4],
  'Two boards': [0, 1, 2, 3, 4],
};
/** What the egg on row 0 is worth on the first board; each row down adds as much again. */
export const STEP = 100;
/** Cuckoo's eggs hidden on each board, by length. */
export const CUCKOOS = { Quick: [1], 'One board': [1], 'Two boards': [1, 2] };

/** How long the buzzers stay open, and how long there is to type, in ms. */
export const PACE = {
  Quick: { open: 6_000, answer: 12_000 },
  Normal: { open: 10_000, answer: 20_000 },
  Relaxed: { open: 15_000, answer: 35_000 },
};

export const PICK_MS = 20_000;
export const STAKE_MS = 18_000;
export const FINAL_STAKE_MS = 25_000;
export const FINAL_EXTRA_MS = 15_000;
/** Phones hear about a buzz at different speeds, so the quickest thumb is found after this long. */
export const BUZZ_MS = 900;
/** Buzzers open this long after a wrong answer. */
export const REOPEN_MS = 1_600;
/** Kept open on the server a little past what phones show, for a move sent at the last moment. */
export const GRACE_MS = 800;
export const REVEAL_MS = 4_800;
/** Longer after a wrong answer, so there's time to say "Count it". */
export const REVEAL_WRONG_MS = 7_500;
export const FINAL_BEAT_MS = 1_500;
export const FINAL_AFTER_MS = 8_000;

export const ANSWER_MAX = 60;
/** The least anyone may stake on the last clue's limit, however badly they're doing. */
export const FINAL_FLOOR = 500;

/** Time to read a clue before the buzzers open. */
export const readMs = (q: string) => Math.min(6_500, Math.max(3_000, 1_400 + q.length * 45));

/** The most a player may stake on a cuckoo's egg, or on the last clue. */
export const stakeLimit = (score: number, floor: number) => Math.max(score, floor);

export const cellKey = (c: number, r: number) => `${c}:${r}`;
