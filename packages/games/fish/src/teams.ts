import type { Rng } from '@jackdaw/engine';

export const TEAMS = ['octopus', 'lobster'] as const;
export type Team = (typeof TEAMS)[number];
export const TEAM_NAME: Record<Team, string> = { octopus: 'Octopus', lobster: 'Lobster' };
export const other = (t: Team): Team => (t === 'octopus' ? 'lobster' : 'octopus');

/**
 * Two teams of the same size, keeping the host's placings where it can: anyone not placed joins
 * the smaller team, and if one is still bigger, someone drawn at random moves over.
 */
export function placeTeams(
  ids: readonly string[],
  sides: Readonly<Record<string, Team>>,
  rng: Rng,
): Record<Team, string[]> {
  const out: Record<Team, string[]> = { octopus: [], lobster: [] };
  for (const id of ids) if (TEAMS.includes(sides[id]!)) out[sides[id]!].push(id);
  for (const id of rng.shuffle(ids.filter((x) => !TEAMS.includes(sides[x]!)))) {
    const gap = out.octopus.length - out.lobster.length;
    out[gap < 0 ? 'octopus' : gap > 0 ? 'lobster' : rng.pick(TEAMS)].push(id);
  }
  for (;;) {
    const gap = out.octopus.length - out.lobster.length;
    if (Math.abs(gap) < 2) return out;
    const from: Team = gap > 0 ? 'octopus' : 'lobster';
    const id = rng.pick(out[from]);
    out[from] = out[from].filter((x) => x !== id);
    out[other(from)].push(id);
  }
}
