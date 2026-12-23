import type { Standing } from './contract';

/** Casino mode's settings and limits. Play chips only: there is no real money anywhere. */
export const CASINO_POOLS = [500, 1000, 2500, 5000] as const;
export const CASINO_POOL = 1000;
/** What the host can hand to everyone in one tap, and the most anyone can hold. */
export const CASINO_GIFTS = [100, 500, 1000] as const;
export const CASINO_MAX = 10_000_000;

export interface Casino {
  /** What everyone starts the night with, latecomers included. */
  pool: number;
  /** Anyone too short to be dealt in is staked half the pool again when a game starts. */
  refill: boolean;
  /** Everyone's chips between games. Someone not listed yet has the pool. */
  chips: Record<string, number>;
  /** What each player has been given in all, to work out who is up on the night. */
  given: Record<string, number>;
}

export const casinoChips = (c: Casino, id: string): number => c.chips[id] ?? c.pool;
export const casinoGiven = (c: Casino, id: string): number => c.given[id] ?? c.pool;
/** Up or down on the night. */
export const casinoNet = (c: Casino, id: string): number => casinoChips(c, id) - casinoGiven(c, id);

/**
 * Who won one table in casino mode. Players sit down with different amounts, so it goes by what
 * each won there: the best of anyone who came out ahead, or nobody when the house beat them all.
 */
export function casinoTable(
  ids: string[],
  gain: (id: string) => number,
): { winners: string[]; standings: Standing[]; summary: string } {
  const top = Math.max(...ids.map(gain));
  const winners = top > 0 ? ids.filter((id) => gain(id) === top) : [];
  return {
    winners,
    standings: ids.map((playerId) => ({
      playerId,
      outcome: winners.includes(playerId) ? 'win' : gain(playerId) === 0 ? 'draw' : 'loss',
    })),
    summary:
      top > 0
        ? `Up ${top.toLocaleString('en-US')} chips`
        : top === 0
          ? 'Nobody came out ahead'
          : 'The house won this one',
  };
}
