import { botSlips, type BotLevel, type Rng } from '@jackdaw/engine';
import type { BetItem, BetSpot, RouletteAction, RoulettePlayerView } from './rules';

const EVEN_SPOTS: readonly BetSpot[] = ['red', 'black', 'odd', 'even', 'low', 'high'];
const GROUP_SPOTS: readonly BetSpot[] = ['d1', 'd2', 'd3', 'c1', 'c2', 'c3'];

export function chooseAction(
  view: RoulettePlayerView,
  playerId: string,
  level: BotLevel,
  rng: Rng,
): RouletteAction | null {
  if (view.phase === 'over') return null;

  if (view.phase === 'result') {
    const active = view.ids.filter((id) => !view.out[id] && (view.chips[id] ?? 0) > 0);
    const lead = active[0] ?? view.ids[0];
    if (lead === playerId) return { type: 'next', spin: view.spin };
    return null;
  }

  if (view.out[playerId] || view.myBets !== null) return null;
  const chips = view.chips[playerId] ?? 0;
  if (chips <= 0) return null;

  const bets: BetItem[] = [];
  let left = chips;

  const unit = Math.max(1, Math.min(left, level === 'easy' ? 10 : Math.ceil(chips * 0.12)));

  // Occasionally place a straight number flutter, especially on easier bots.
  if (botSlips(level, rng, 1.5)) {
    const n = rng.int(37);
    const stake = Math.min(left, Math.max(1, Math.floor(unit * 0.5)));
    if (stake > 0) {
      bets.push({ spot: `n${n}` as BetSpot, chips: stake });
      left -= stake;
    }
  }

  if (left > 0) {
    const spot = rng.pick(EVEN_SPOTS);
    const stake = Math.min(left, Math.max(1, unit));
    bets.push({ spot, chips: stake });
    left -= stake;
  }

  if (left > 0 && rng.next() < 0.55) {
    const spot = rng.pick(GROUP_SPOTS);
    const stake = Math.min(left, Math.max(1, Math.ceil(unit * 0.6)));
    bets.push({ spot, chips: stake });
  }

  return { type: 'bet', spin: view.spin, bets };
}
