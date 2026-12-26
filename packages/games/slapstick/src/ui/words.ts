import type { Outcome } from '@jackdaw/ui';
import { byVotes, winnersOf } from '../outcome';
import type { Matchup, SlapstickTableView } from '../rules';

/** Words and casting shared by Slapstick's screens, all worked out from the public table. */

export const pts = (n: number) => n.toLocaleString('en-US');
export const votes = (n: number) => `${n} ${n === 1 ? 'vote' : 'votes'}`;

type NameOf = (id: string) => string;

/** Prompts name a player as {id}. */
export const withNames = (text: string, name: NameOf) =>
  text.replace(/\{([^{}]+)\}/g, (_, id: string) => name(id));

/** "Wren", "Wren and Rook", "Wren, Rook and Finch". */
export function names(ids: string[], name: NameOf): string {
  const n = ids.map(name);
  return n.length <= 1 ? (n[0] ?? '') : `${n.slice(0, -1).join(', ')} and ${n.at(-1)}`;
}

/** The animals, and which way each looks as it was engraved. */
export const CAST = [
  { id: 'hare', looks: 'left' },
  { id: 'fox', looks: 'right' },
  { id: 'vulture', looks: 'left' },
  { id: 'giraffe', looks: 'left' },
  { id: 'weasel', looks: 'left' },
  { id: 'stoat', looks: 'left' },
  { id: 'hound', looks: 'left' },
  { id: 'poet', looks: 'right' },
] as const;
export type Animal = (typeof CAST)[number];

/**
 * The two animals holding a matchup's signs. They go by the matchup's number alone, so they can
 * never hint at whose lines are on the signs.
 */
export function castOf(round: number, matchup: number): [Animal, Animal] {
  const at = ((round - 1) * 3 + Math.max(0, matchup - 1)) * 2;
  return [CAST[at % CAST.length]!, CAST[(at + 1) % CAST.length]!];
}

export const roundName = (t: Pick<SlapstickTableView, 'final' | 'round' | 'rounds'>) =>
  t.final ? 'The final' : `Round ${t.round} of ${t.rounds}`;

/** What's going on, for the head of a screen. */
export function stepName(t: SlapstickTableView): string {
  if (t.phase === 'write') return t.final ? 'One prompt for everyone' : 'Two prompts each';
  if (t.phase === 'scores') return 'Scores';
  if (t.final) return t.phase === 'vote' ? 'Vote for your favorites' : 'The last word';
  return `Matchup ${t.matchup} of ${t.matchups}`;
}

/** "Points doubled", from round 2 on. */
export const worth = (t: Pick<SlapstickTableView, 'final' | 'round'>) =>
  t.final
    ? 'The biggest points of the night'
    : t.round === 2
      ? 'Points doubled'
      : t.round === 3
        ? 'Points tripled'
        : null;

/** How a matchup came out, in one line. */
export function resultLine(m: Matchup, name: NameOf): string {
  if (m.how === 'silence') return 'Nobody wrote a word.';
  if (m.how === 'jinx') return `Jinx! ${names(m.entries[0]!.by, name)} wrote the same line.`;
  const won = winnersOf(m);
  if (m.how === 'walkover') {
    const gone = m.players.filter((id) => !m.entries[0]!.by.includes(id));
    return m.final || gone.length !== 1
      ? `Only ${names(m.entries[0]!.by, name)} wrote a line.`
      : `${name(gone[0]!)} left the stage empty.`;
  }
  if (won.length === 0) return 'Nobody voted.';
  if (won.length > 1) return won.length === 2 ? 'It’s a tie!' : `A ${won.length}-way tie!`;
  const who = names(won[0]!.by, name);
  if (m.sweep) return `Clean sweep for ${who}!`;
  return m.final ? `${who} took the final!` : `${who} wins this one!`;
}

/** A player's own moment at a reveal; null when none of it was theirs. */
export function myMoment(
  m: Matchup,
  me: string,
  name: NameOf,
): { outcome: Outcome; title: string; detail?: string } | null {
  if (!m.players.includes(me)) return null;
  const gain = m.gains[me] ?? 0;
  const plus = gain > 0 ? `+${pts(gain)}` : 'No points';
  const mine = m.entries.find((e) => e.by.includes(me));
  if (m.how === 'silence') return { outcome: 'loss', title: 'Not a word', detail: 'No points' };
  if (!mine) return { outcome: 'loss', title: 'You wrote nothing', detail: 'No points' };
  if (m.how === 'jinx') return { outcome: 'draw', title: 'Jinx!', detail: plus };
  if (m.how === 'walkover') return { outcome: 'win', title: 'All yours', detail: plus };
  const won = winnersOf(m);
  if (won.length === 0) return { outcome: 'draw', title: 'Nobody voted', detail: plus };
  if (won.includes(mine)) {
    if (won.length > 1) return { outcome: 'draw', title: 'It’s a tie', detail: plus };
    const title = m.sweep ? 'Clean sweep!' : m.final ? 'You took the final!' : 'Your line won!';
    return { outcome: 'win', title, detail: `${votes(mine.voters.length)}, ${plus}` };
  }
  const best = byVotes(m)[0]!;
  return {
    outcome: 'loss',
    title: won.length > 1 ? 'Others tied it' : `${names(best.by, name)} won it`,
    detail: `${votes(mine.voters.length)} for you, ${gain > 0 ? plus : 'no points'}`,
  };
}

/** What everyone gained in the round that just ended. */
export function roundGains(t: SlapstickTableView): Record<string, number> {
  const out: Record<string, number> = Object.fromEntries(t.players.map((id) => [id, 0]));
  for (const m of t.history)
    if (m.round === t.round) for (const id of t.players) out[id]! += m.gains[id] ?? 0;
  return out;
}
