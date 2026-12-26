'use client';

import { Token, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import { byVotes, winnersOf } from '../outcome';
import type { Matchup, SlapstickReveal } from '../rules';
import { cx, useBookLook } from './scene';
import { names, pts, resultLine, votes, withNames } from './words';
import './slapstick.css';

/** One matchup on a slip of card: its prompt, then its lines, the winner on gold. */
function Slip({
  m,
  players,
  me,
  most = Infinity,
}: {
  m: Matchup;
  players: Map<string, ScreenPlayer>;
  me?: string | null;
  most?: number;
}) {
  const name = (id: string) => (id === me ? 'You' : (players.get(id)?.name ?? 'Someone'));
  const plain = (id: string) => players.get(id)?.name ?? 'Someone';
  const won = winnersOf(m);
  return (
    <li className="slp-slip">
      <p className="slp-slip__q">
        {m.final && <span>The final</span>}
        {withNames(m.text, plain)}
      </p>
      {m.how !== 'votes' && <p className="slp-slip__how">{resultLine(m, plain)}</p>}
      <ul>
        {byVotes(m)
          .slice(0, most)
          .map((e) => (
            <li key={e.id} className={cx(won.includes(e) && 'is-won')}>
              <span className="slp-slip__line">{e.text}</span>
              <span className="slp-slip__by">
                {e.by.map((id) => {
                  const p = players.get(id);
                  return p && <Token key={id} avatar={p.avatar} />;
                })}
                <b>{names(e.by, name)}</b>
                <span>
                  {m.how === 'votes' ? `${votes(e.voters.length)}, ` : ''}+{pts(e.points)}
                </span>
              </span>
            </li>
          ))}
      </ul>
    </li>
  );
}

/** The end of the game: every matchup again, with its lines, authors and votes. */
export const Reveal: NonNullable<GameUi['Reveal']> = ({ result, players, me }) => {
  const r = result.reveal as SlapstickReveal;
  const byId = new Map(players.map((p) => [p.id, p]));
  const cls = useBookLook('slp-slips');
  return (
    <ol className={cls}>
      {r.history.map((m) => (
        <Slip key={m.n} m={m} players={byId} me={me} />
      ))}
    </ol>
  );
};

/** The matchups worth another look: the final, then the lines with the most votes. */
function best(history: Matchup[]): Matchup[] {
  const top = (m: Matchup) => byVotes(m)[0]?.voters.length ?? 0;
  const final = history.filter((m) => m.final && m.entries.length > 0);
  const rest = history
    .filter((m) => !m.final && m.how === 'votes')
    .sort((a, b) => top(b) - top(a) || a.n - b.n)
    .slice(0, 3 - final.length);
  return [...rest.sort((a, b) => a.n - b.n), ...final];
}

/** On the TV: the three best matchups of the night. */
export const TvReveal: NonNullable<GameUi['TvReveal']> = ({ result, players }) => {
  const r = result.reveal as SlapstickReveal;
  const byId = new Map(players.map((p) => [p.id, p]));
  const cls = useBookLook('slp-night');
  return (
    <div className={cls}>
      <h2>The best of the night</h2>
      <ol>
        {best(r.history).map((m) => (
          <Slip key={m.n} m={m} players={byId} most={m.final ? 3 : 2} />
        ))}
      </ol>
    </div>
  );
};
