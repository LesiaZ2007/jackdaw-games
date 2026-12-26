import type { Matchup, ShownEntry } from './rules';

/** How a matchup came out, apart from the rules so screens can ask without importing the bank. */

/** Its lines, the most votes first. */
export const byVotes = (m: Matchup): ShownEntry[] =>
  [...m.entries].sort((a, b) => b.voters.length - a.voters.length || b.points - a.points);

/** The line (or lines, in a tie) with the most votes; none if nobody voted. */
export function winnersOf(m: Matchup): ShownEntry[] {
  if (m.how === 'walkover') return m.entries;
  if (m.how !== 'votes') return [];
  const top = byVotes(m)[0]!.voters.length;
  return top === 0 ? [] : m.entries.filter((e) => e.voters.length === top);
}
