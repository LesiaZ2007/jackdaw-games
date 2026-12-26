'use client';

import { type ReactNode } from 'react';
import { PlayerReaction, Token, useCountdown, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import type { ComponentProps } from 'react';
import { byVotes, winnersOf } from '../outcome';
import type { Matchup, ShownEntry, SlapstickTableView } from '../rules';
import { Book, cx, lineSize, Side, SoundButton, vars, VOTES_MS } from './scene';
import { castOf, names, pts, roundGains, roundName, stepName, votes, withNames } from './words';

/** What the phone and the TV both draw from the public table. */

export type People = Map<string, ScreenPlayer>;
export type NameOf = (id: string) => string;
export type Reactions = ComponentProps<GameUi['TvScreen']>['reactions'];

export function Head({ t, now, tv }: { t: SlapstickTableView; now: () => number; tv?: boolean }) {
  const left = useCountdown(t.actBy, now);
  return (
    <header className="slp-head">
      <p className="slp-head__where">
        <b>{roundName(t)}</b>
        <span>{stepName(t)}</span>
      </p>
      {left !== null && (
        <span className={cx('slp-clock', left <= 10 && 'is-late')} role="timer" aria-label="Clock">
          {left}
        </span>
      )}
      {!tv && <SoundButton />}
    </header>
  );
}

export function Question({ text, name }: { text: string; name: NameOf }) {
  const q = withNames(text, name);
  return <h2 className={cx('slp-q', q.length > 74 && 'slp-q--long')}>{q}</h2>;
}

/** Everyone at the table as crests: those who are done stand up, the rest wait. */
export function Roll({
  ids,
  done,
  players,
  reactions,
}: {
  ids: string[];
  done: string[];
  players: People;
  reactions?: Reactions;
}) {
  return (
    <ul
      className="slp-roll"
      aria-label={`${done.length} of ${ids.length} done`}
      style={vars({ '--per': ids.length > 6 ? Math.ceil(ids.length / 2) : ids.length })}
    >
      {ids.map((id) => {
        const p = players.get(id);
        if (!p) return null;
        const ready = done.includes(id);
        return (
          <li key={id} className={cx(ready && 'is-done')}>
            <Token avatar={p.avatar} away={!p.online} title={p.name} />
            <span className="slp-roll__name">{p.name}</span>
            <span className="slp-sr">{ready ? ', done' : ', writing'}</span>
            <PlayerReaction reactions={reactions} playerId={id} name={p.name} size={44} />
          </li>
        );
      })}
    </ul>
  );
}

/** The crests of those who voted for a line, landing on its sign one by one. */
function Voters({ entry, m, players }: { entry: ShownEntry; m: Matchup; players: People }) {
  if (m.how !== 'votes' || entry.voters.length === 0) return null;
  const all = m.entries.flatMap((e) => e.voters);
  return (
    <span className="slp-voters">
      {entry.voters.map((id) => {
        const p = players.get(id);
        return (
          p && (
            <span
              key={id}
              className="slp-voter"
              style={vars({ '--d': `${Math.round((all.indexOf(id) * VOTES_MS) / all.length)}ms` })}
            >
              <Token avatar={p.avatar} title={p.name} />
            </span>
          )
        );
      })}
    </span>
  );
}

/** Whose line it was and what it earned, written on its sign once it's judged. */
function Credit({
  entry,
  m,
  players,
  name,
}: {
  entry: ShownEntry;
  m: Matchup;
  players: People;
  name: NameOf;
}) {
  return (
    <span className="slp-credit">
      <span className="slp-credit__who">
        {entry.by.map((id) => {
          const p = players.get(id);
          return p && <Token key={id} avatar={p.avatar} />;
        })}
        <b>{names(entry.by, name)}</b>
      </span>
      {(m.how === 'votes' || entry.points > 0) && (
        <span className="slp-credit__pts">
          {m.how === 'votes' && `${votes(entry.voters.length)}, `}+{pts(entry.points)}
        </span>
      )}
      {entry.house && <span className="slp-credit__house">House line, half points</span>}
    </span>
  );
}

/** One matchup on the stage, from the vote to the fall. Votes are cast by tapping a sign. */
export function MatchupStage({
  t,
  players,
  name,
  judged,
  mine = [],
  picked = [],
  onVote,
}: {
  t: SlapstickTableView;
  players: People;
  name: NameOf;
  judged: boolean;
  mine?: string[];
  picked?: string[];
  onVote?: (id: string) => void;
}) {
  const m = t.reveal;
  const cast = castOf(t.round, t.matchup);
  const lines: { id: string; text: string }[] = m?.entries ?? t.stage?.entries ?? [];
  const won = m ? winnersOf(m) : [];
  const fateOf = (id: string) => {
    if (!m || !judged || won.length === 0) return null;
    if (won.some((e) => e.id === id)) return 'won';
    return 'lost';
  };
  const jinx = m?.how === 'jinx';
  const shared = m?.entries[0];
  const sign = (e: { id: string; text: string }) => {
    const shown = m?.entries.find((x) => x.id === e.id);
    return (
      <Sign
        key={e.id}
        text={e.text}
        judged={Boolean(m && judged)}
        picked={picked.includes(e.id)}
        onClick={onVote && !m && !mine.includes(e.id) ? () => onVote(e.id) : undefined}
      >
        {shown && m && judged && <Credit entry={shown} m={m} players={players} name={name} />}
      </Sign>
    );
  };
  return (
    <>
      <Book key={`${t.round}:${t.matchup}`}>
        {jinx && shared ? (
          <>
            <Side side="l" animal={cast[0]} fate={null} />
            <Side side="r" animal={cast[1]} fate={null} />
            <div className="slp-up slp-mid">{sign(shared)}</div>
          </>
        ) : (
          lines.slice(0, 2).map((e, i) => (
            <Side key={e.id} side={i ? 'r' : 'l'} animal={cast[i]!} fate={fateOf(e.id)}>
              {sign(e)}
              {!m && (mine.includes(e.id) || picked.includes(e.id)) && (
                <span className="slp-voters">
                  <span className="slp-sign__tag">
                    {mine.includes(e.id) ? 'Yours' : 'Your vote'}
                  </span>
                </span>
              )}
              {m?.entries[i] && <Voters entry={m.entries[i]} m={m} players={players} />}
            </Side>
          ))
        )}
        {m && lines.length === 0 && (
          <>
            <Side side="l" animal={cast[0]} />
            <Side side="r" animal={cast[1]} />
          </>
        )}
      </Book>
    </>
  );
}

function Sign({
  text,
  picked,
  judged,
  onClick,
  children,
}: {
  text: string;
  judged?: boolean;
  picked?: boolean;
  onClick?: () => void;
  children?: ReactNode;
}) {
  const cls = cx(
    'slp-sign',
    `slp-sign--${lineSize(text)}`,
    picked && 'is-picked',
    judged && 'is-judged',
  );
  const inside = (
    <>
      <span className="slp-sign__text">{text}</span>
      {children}
    </>
  );
  return onClick ? (
    // Taken as soon as it's pressed: a sign still springing up would slip out from under the finger.
    <button
      type="button"
      className={cls}
      aria-pressed={picked}
      onPointerDown={(e) => e.button === 0 && onClick()}
      onClick={onClick}
    >
      {inside}
    </button>
  ) : (
    <div className={cls}>{inside}</div>
  );
}

/** Up to this many lines get bigger cards. */
const FEW = 6;

/** Where a short last row starts on a wide board, so it sits in the middle. */
function inset(i: number, n: number, few: boolean): string | false {
  const cols = few ? 3 : 4;
  const short = n % cols;
  return short > 0 && i === n - short && `is-in-${cols - short}`;
}

/** The final's lines on a board of signs: to vote on, then again with votes, the winner on top. */
export function FinalBoard({
  t,
  players,
  name,
  mine = [],
  picked = [],
  onPick,
}: {
  t: SlapstickTableView;
  players: People;
  name: NameOf;
  mine?: string[];
  picked?: string[];
  onPick?: (id: string) => void;
}) {
  const m = t.reveal;
  if (m) {
    const won = winnersOf(m);
    const alone = won.length === 1;
    const few = m.entries.length <= FEW;
    return (
      <ol
        className={cx(
          'slp-board slp-board--done',
          alone && 'slp-board--one',
          few && 'slp-board--few',
        )}
      >
        {byVotes(m).map((e, i) => (
          <li
            key={e.id}
            className={cx(
              'slp-card',
              won.includes(e) && 'is-won',
              alone
                ? i > 0 && inset(i - 1, m.entries.length - 1, few)
                : inset(i, m.entries.length, few),
            )}
            style={vars({ '--i': i })}
          >
            <span className={cx('slp-card__text', e.text.length > 42 && 'is-long')}>{e.text}</span>
            <span className="slp-card__by">
              {e.by.map((id) => {
                const p = players.get(id);
                return p && <Token key={id} avatar={p.avatar} />;
              })}
              <b>{names(e.by, name)}</b>
              <span className="slp-card__pts">
                {m.how === 'votes' ? `${votes(e.voters.length)}, ` : ''}+{pts(e.points)}
              </span>
            </span>
          </li>
        ))}
      </ol>
    );
  }
  const few = (t.stage?.entries.length ?? 0) <= FEW;
  return (
    <ol className={cx('slp-board', few && 'slp-board--few')}>
      {t.stage?.entries.map((e, i) => {
        const own = mine.includes(e.id);
        const on = picked.includes(e.id);
        const inside = (
          <>
            <span className={cx('slp-card__text', e.text.length > 42 && 'is-long')}>{e.text}</span>
            {(own || on) && <span className="slp-sign__tag">{own ? 'Yours' : 'Your vote'}</span>}
          </>
        );
        return (
          <li
            key={e.id}
            className={cx('slp-card', on && 'is-picked', inset(i, t.stage!.entries.length, few))}
            style={vars({ '--i': i })}
          >
            {onPick && !own ? (
              <button type="button" aria-pressed={on} onClick={() => onPick(e.id)}>
                {inside}
              </button>
            ) : (
              <span className="slp-card__in">{inside}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** The scores between rounds: strips of paper drawn up out of the page, the leader first. */
export function Scores({
  t,
  players,
  me,
  reactions,
}: {
  t: SlapstickTableView;
  players: People;
  me?: string;
  reactions?: Reactions;
}) {
  const gains = roundGains(t);
  const order = [...t.players].sort((a, b) => t.scores[b]! - t.scores[a]!);
  const top = Math.max(1, t.scores[order[0]!] ?? 1);
  return (
    <ol className="slp-scores">
      {order.map((id, i) => {
        const p = players.get(id);
        if (!p) return null;
        return (
          <li
            key={id}
            className={cx('slp-score', id === me && 'is-me', i === 0 && 'is-first')}
            style={vars({ '--part': (t.scores[id]! / top).toFixed(3), '--i': i })}
          >
            <span className="slp-score__tok">
              <Token avatar={p.avatar} away={!p.online} />
              <PlayerReaction reactions={reactions} playerId={id} name={p.name} size={44} />
            </span>
            <span className="slp-score__bar" aria-hidden="true" />
            <span className="slp-score__name">{id === me ? 'You' : p.name}</span>
            <span className="slp-score__n">{pts(t.scores[id]!)}</span>
            <span className="slp-score__gain">+{pts(gains[id] ?? 0)}</span>
          </li>
        );
      })}
    </ol>
  );
}
