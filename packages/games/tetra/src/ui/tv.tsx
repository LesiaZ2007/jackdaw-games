'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import {
  Token,
  useMoment,
  useTheme,
  VerdictMoment,
  type GameUi,
  type ScreenPlayer,
} from '@jackdaw/ui';
import { fmtTime, SPRINT_LINES, type TetraTableView } from '../rules';
import { isHigh, Lancet, Well } from './well';
import { clockText, Countdown, feedLine, ordinal, Pips, roundVerdict, shortName } from './parts';
import './tetra.css';

/** Ticks a clock on screens that have no frame loop of their own. */
function useNow(now: () => number, ms = 100): number {
  const [t, setT] = useState(now);
  useEffect(() => {
    const id = setInterval(() => setT(now()), ms);
    return () => clearInterval(id);
  }, [now, ms]);
  return t;
}

/**
 * The TV: a church wall with everyone's window in a row, as big as they fit, each with its
 * player, round wins or numbers, and the rubble it's owed in the jamb. The clock and what just
 * happened stand above.
 */
export const TvScreen: GameUi['TvScreen'] = ({ tableView, players, now }) => {
  const v = tableView as TetraTableView;
  const look = useTheme();
  const t = useNow(now);
  const name = (id: string) => players.find((p) => p.id === id)?.name ?? 'Someone';
  const [ended, dismiss] = useMoment(v.rounds.length);
  const last = v.rounds[v.rounds.length - 1];
  const verdict = ended && last ? roundVerdict(v, last, null, name) : null;
  const order = last && v.phase !== 'play' ? last.order : null;

  return (
    <div className="ttr ttr-tv" data-look={look}>
      <header className="ttr-tv__head">
        <div className="ttr-tv__title">
          <span className="ttr-tv__clock">
            {v.mode === 'versus' ? `Round ${v.round}` : clockText(v, undefined, t)}
          </span>
          <span className="ttr-tv__mode">
            {v.mode === 'versus'
              ? `First to ${v.firstTo}`
              : v.mode === 'sprint'
                ? `Sprint, ${SPRINT_LINES} rows`
                : 'Blitz, two minutes'}
          </span>
        </div>
        <ol className="ttr-feed" aria-label="What just happened">
          {v.feed.slice(-2).map((f) => (
            <li key={f.seq} data-kind={f.kind}>
              {feedLine(f, name)}
            </li>
          ))}
        </ol>
      </header>
      <div className="ttr-tv__wall" data-alone={v.boards.length === 1 || undefined}>
        <div className="ttr-tv__row" style={{ '--n': v.boards.length } as CSSProperties}>
          {v.boards.map((b) => {
            const player = (players as ScreenPlayer[]).find((p) => p.id === b.id);
            const stamp = order
              ? ordinal(order.indexOf(b.id) + 1)
              : !b.done
                ? null
                : !b.topped
                  ? b.finishMs !== null
                    ? fmtTime(b.finishMs)
                    : 'Done'
                  : b.place
                    ? ordinal(b.place)
                    : 'Out';
            return (
              <figure
                key={b.id}
                className="ttr-tv__one"
                data-out={b.done || undefined}
                data-first={(order && order[0] === b.id) || undefined}
              >
                <Lancet owing={b.owing} high={!b.done && isHigh(b.well)}>
                  <Well
                    well={b.well}
                    lines={b.lines}
                    dim={b.topped}
                    label={`${name(b.id)}'s well`}
                  />
                  {stamp && <span className="ttr-tv__stamp">{stamp}</span>}
                </Lancet>
                <figcaption>
                  <span className="ttr-tv__name">
                    {player && <Token avatar={player.avatar} />}
                    <b>{v.boards.length > 4 ? shortName(name(b.id), players) : name(b.id)}</b>
                  </span>
                  {v.mode === 'versus' ? (
                    <span className="ttr-tv__stat">
                      <Pips won={v.wins[b.id] ?? 0} of={v.firstTo} />
                      <span>{b.sent} thrown</span>
                    </span>
                  ) : (
                    <span className="ttr-tv__stat">
                      {v.mode === 'sprint'
                        ? `${Math.min(b.lines, SPRINT_LINES)} of ${SPRINT_LINES}`
                        : b.score.toLocaleString('en-GB')}
                    </span>
                  )}
                </figcaption>
              </figure>
            );
          })}
        </div>
      </div>
      <Countdown v={v} now={t} tv />
      {verdict && (
        <VerdictMoment
          key={`round-${last!.round}`}
          outcome="reveal"
          title={verdict.title}
          detail={verdict.detail}
          size="tv"
          onDone={dismiss}
        />
      )}
    </div>
  );
};
