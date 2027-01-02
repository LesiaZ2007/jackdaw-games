'use client';

import { useRef } from 'react';
import {
  useCountdown,
  useMoment,
  VerdictMoment,
  type GameUi,
  type ScreenPlayer,
} from '@jackdaw/ui';
import { GONE, lastRoundPlayed, type CambioTableView } from '../rules';
import { useMiss } from './beach';
import { useAfter, useShowScores, useFlights } from './hooks';
import { dropLine, rankRound, roundLine, roundMoment, ruleLine, statusLine } from './logic';
import { HouseContext, numbered } from './pieces';
import {
  CambioBand,
  CambioTable,
  HandsList,
  HouseRules,
  EMPTY,
  HIDDEN,
  PlayByPlay,
  Scores,
  TurnClock,
  type SlotFn,
} from './table';
import './cambio.css';

/** The public table only: a face shows once the round is over and every grid is turned up. */
export const publicSlots =
  (t: CambioTableView, miss?: { key: string; card: number } | null): SlotFn =>
  (owner, slot) => {
    const c = t.hands?.[owner]?.[slot];
    if (c === GONE || (c === undefined && !t.filled[owner]?.[slot])) return EMPTY;
    if (c !== undefined) return { id: c, up: true, note: null };
    return miss?.key === `${owner}:${slot}` ? { id: miss.card, up: true, note: null } : HIDDEN;
  };

/** After a round, the countdown to the next deal. */
export function BetweenRounds({ t, now }: { t: CambioTableView; now: () => number }) {
  const left = useCountdown(t.nextAt, now);
  const final = lastRoundPlayed(t);
  if (left === null || t.phase !== 'scoring') return null;
  return (
    <p className="cmb-dock__count" role="status">
      {left > 0 ? `${final ? 'The result' : 'Next round'} in ${left}…` : 'Dealing…'}
    </p>
  );
}

/**
 * Cambio on the TV, read from the sofa: the sand fills the stage with everyone's token, name and
 * cards in front of them, the stock and discard large in the middle, a rubber stamp across
 * the table for each power and a printed band when Cambio is called. The ranked scores and the
 * play by play run down the right. No card is ever shown face up until a round is scored.
 */
export const TvScreen: GameUi['TvScreen'] = ({ tableView, reactions, now, ...props }) => {
  const t = tableView as CambioTableView;
  const players = props.players as ScreenPlayer[];
  const byId = new Map(players.map((p) => [p.id, p]));
  const name = (id: string) => byId.get(id)?.name ?? 'Someone';
  const root = useRef<HTMLDivElement>(null);
  useFlights(root, t.moves);
  const miss = useMiss(t);
  const [fresh, dismiss] = useMoment(t.last?.round ?? 0);
  const settled = useAfter(fresh !== null, 1600);
  const moment = fresh !== null && settled ? roundMoment(t, null, name) : null;
  const scoring = useShowScores(t.phase, fresh !== null);

  return (
    <HouseContext.Provider value={t.house}>
      <div className="cmb cmb-tv" ref={root}>
        <header className="cmb-tv__head">
          <h2 className="jd-display">{numbered(statusLine(t, null, name))}</h2>
          <TurnClock t={t} now={now} />
          <p>{roundLine(t)}</p>
        </header>

        <div className="cmb-tv__table">
          {scoring && t.last ? (
            <div className="cmb-tv__results">
              <p className="cmb-rule cmb-rule--tv">{ruleLine(t.last, name, null, t.house)}</p>
              {dropLine(t.last, name) && (
                <p className="cmb-rule cmb-rule--tv">{dropLine(t.last, name)}</p>
              )}
              <HandsList
                key={t.round}
                order={rankRound(t.last)}
                hands={t.last.hands}
                players={players}
                caller={t.last.caller}
                out={t.last.out}
                size="tv"
              />
              <BetweenRounds t={t} now={now} />
            </div>
          ) : (
            <CambioTable
              t={t}
              players={players}
              slots={publicSlots(t, miss)}
              reactions={reactions}
              tv
            />
          )}
        </div>

        <aside className="cmb-tv__side">
          <Scores t={t} players={players} tv />
          <HouseRules house={t.house} mode="tv" />
          {t.moves.length > 0 && (
            <section className="cmb-tv__feed">
              <h3 className="jd-label">Play by play</h3>
              <PlayByPlay moves={t.moves} name={name} limit={3} />
            </section>
          )}
        </aside>

        <CambioBand t={t} name={name} />
        {moment && (
          <VerdictMoment
            key={t.last?.round}
            size="tv"
            outcome="reveal"
            title={moment.title}
            detail={moment.detail}
            onDone={dismiss}
          />
        )}
      </div>
    </HouseContext.Provider>
  );
};
