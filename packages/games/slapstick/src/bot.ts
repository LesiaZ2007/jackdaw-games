import type { BotContext } from '@jackdaw/engine';
import type { SlapstickAction, SlapstickPlayerView, SlapstickTableView } from './rules';

/**
 * Slapstick's computer players, deciding from their own view only. A bot can't be funny, so it
 * borrows: it asks the house for lines, hands in one of them, and votes for anything that isn't
 * its own.
 */
export function slapstickBot(
  ctx: BotContext<SlapstickPlayerView, SlapstickTableView>,
): SlapstickAction | null {
  const { view, rng } = ctx;
  if (view.phase === 'write') {
    const task = view.tasks.find((t) => t.line === null);
    if (!task) return null;
    if (task.house.length === 0) return { type: 'help', id: task.id };
    return { type: 'write', id: task.id, text: rng.pick(task.house) };
  }
  if (view.phase === 'vote' && view.votesDue > 0 && view.myVotes.length === 0) {
    const open = view.stage!.entries.filter((e) => !view.mine.includes(e.id));
    return {
      type: 'vote',
      ids: rng
        .shuffle(open)
        .slice(0, view.votesDue)
        .map((e) => e.id),
    };
  }
  return null;
}
