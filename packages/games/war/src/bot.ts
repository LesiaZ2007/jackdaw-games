import type { BotLevel, Rng } from '@jackdaw/engine';
import type { WarAction, WarPlayerView } from './rules';

export function chooseAction(
  view: WarPlayerView,
  playerId: string,
  _level: BotLevel,
  _rng: Rng,
): WarAction | null {
  if (view.phase === 'over') return null;
  if (!view.aliveIds.includes(playerId)) return null;
  if (view.myQueued > 0) return null;
  return { type: 'march', clash: view.clash, count: 1 };
}
