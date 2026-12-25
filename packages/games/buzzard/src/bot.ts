import { type BotContext, type BotLevel, botChoose, botFate } from '@jackdaw/engine';
import { CATEGORIES, FINALS } from './bank';
import { BUZZ_MS, FINAL_FLOOR, STEP, cellKey, stakeLimit } from './constants';
import type { BuzzardAction, BuzzardPlayerView, BuzzardTableView } from './rules';

/**
 * Buzzard's computer players. What a bot "knows" is general knowledge: it looks the clue it can
 * see up in the bank, and a fixed roll for this bot and this clue decides whether it remembers
 * the answer, less often for the bigger eggs. It never sees where the cuckoo is or how the clues
 * still on the board go.
 */

/** How often each level knows an answer, from the easiest clue to the hardest. */
const KNOWS: Record<BotLevel, number[]> = {
  easy: [0.6, 0.48, 0.36, 0.26, 0.18],
  normal: [0.8, 0.68, 0.55, 0.43, 0.32],
  hard: [0.95, 0.88, 0.78, 0.68, 0.58],
};
/** How long a bot takes over the buzzer, at least and at most. */
const THUMB: Record<BotLevel, [number, number]> = {
  easy: [2_400, 5_600],
  normal: [1_500, 4_400],
  hard: [900, 2_800],
};
/** How often it buzzes without knowing. */
const BLUFF: Record<BotLevel, number> = { easy: 0.12, normal: 0.07, hard: 0.02 };

function recall(q: string): { a: string; row: number } | null {
  for (const cat of CATEGORIES) {
    const row = cat.clues.findIndex((c) => c.q === q);
    if (row >= 0) return { a: cat.clues[row]!.a, row };
  }
  const last = FINALS.find((c) => c.q === q);
  return last ? { a: last.a, row: 2 } : null;
}

const round = (x: number) => Math.round(x / STEP) * STEP;

export function buzzardBot(
  ctx: BotContext<BuzzardPlayerView, BuzzardTableView>,
): BuzzardAction | null {
  const { view: v, playerId: me, level, rng } = ctx;
  const q = v.last ? v.last.q : v.cur?.q;
  const clue = q ? recall(q) : null;
  const fate = botFate(`${me}|${q}|${level}`);
  const knows = clue !== null && fate.next() < KNOWS[level][clue.row]!;
  const score = v.scores[me] ?? 0;

  switch (v.phase) {
    case 'pick': {
      if (v.picker !== me) return null;
      const eggs = v.values.flatMap((_, r) =>
        v.cats.flatMap((_, c) => (cellKey(c, r) in v.taken ? [] : [{ c, r }])),
      );
      // Works down a category it has started, as people do, with the odd leap for a big egg.
      const opened = (c: number) => v.values.filter((_, r) => cellKey(c, r) in v.taken).length;
      const egg = botChoose(eggs, (e) => opened(e.c) * 1.5 - e.r * 2, 'normal', rng);
      return { type: 'pick', ...egg };
    }
    case 'stake': {
      if (v.picker !== me) return null;
      const most = stakeLimit(score, v.values.at(-1)!);
      const share = { easy: 0.35, normal: 0.5, hard: 0.7 }[level] + rng.next() * 0.3;
      return { type: 'stake', amount: Math.max(STEP, Math.min(most, round(most * share))) };
    }
    case 'clue': {
      const t = v.cur!;
      if (t.passed.includes(me) || t.buzzed.includes(me)) return null;
      if (t.tries.some((x) => x.id === me)) return null;
      // Once planned, the buzz happens by itself; the rules ignore a second plan.
      if (v.planned) return null;
      const [lo, hi] = THUMB[level];
      const window = t.closeAt - t.openAt - BUZZ_MS;
      const ms = Math.round(lo + fate.next() * (hi - lo));
      const goes = knows || fate.next() < BLUFF[level];
      return { type: 'plan', n: v.n, ms: goes ? Math.max(700, Math.min(ms, window)) : null };
    }
    case 'answer':
      if (v.cur!.answering !== me) return null;
      return { type: 'answer', n: v.n, text: knows ? clue!.a : 'Not sure' };
    case 'lastStake': {
      if (v.myStake !== null) return null;
      const most = stakeLimit(score, FINAL_FLOOR);
      return { type: 'stake', amount: Math.min(most, round(most * (0.2 + rng.next() * 0.7))) };
    }
    case 'lastClue':
      if (v.myText !== null) return null;
      return { type: 'answer', n: v.n, text: knows ? clue!.a : 'Not sure' };
    default:
      return null;
  }
}

