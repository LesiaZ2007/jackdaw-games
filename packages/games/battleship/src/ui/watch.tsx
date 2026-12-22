'use client';

import { useState } from 'react';
import { useTheme, VerdictMoment, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import { cellName, shipOf } from '../fleet';
import type { BattleshipTableView, Volley } from '../rules';
import { Chart, lastSinking, hullsFromWrecks } from './chart';
import { ChartTabs, Clock } from './player';
import { tableMoment, useArrival, useDelayedFelt } from './motion';
import { tvStatus } from './tv';
import './battleship.css';

/**
 * Battleship for someone watching on a phone: the phone's own chart, one sea at a time, turning to
 * whichever sea was just fired at. Like the TV, it shows only what has been fired at, plus a ship
 * once it has sunk.
 */
export const WatchScreen: NonNullable<GameUi['WatchScreen']> = ({
  tableView,
  reactions,
  now,
  ...props
}) => {
  const t = tableView as BattleshipTableView;
  const look = useTheme();
  const players = props.players as ScreenPlayer[];
  const byId = new Map(players.map((p) => [p.id, p]));
  const name = (id: string) => byId.get(id)?.name ?? 'Someone';
  const seq = t.last?.seq ?? 0;
  const arrived = useArrival(seq);
  const fresh = arrived != null && t.last?.seq === arrived ? t.last : null;
  const [moment, dismiss] = useDelayedFelt(seq, tableMoment(t.last));

  // The sea just fired at comes to the front; a tab turns to the other until the next shot.
  const first = t.players[0] ?? '';
  const [shown, setShown] = useState(t.last?.at ?? first);
  const [tracked, setTracked] = useState(seq);
  if (tracked !== seq) {
    setTracked(seq);
    if (t.last) setShown(t.last.at);
  }
  const focus = t.players.includes(shown) ? shown : first;

  return (
    <div className="bs bs--phone bs--watch" data-look={look}>
      <header className={t.phase === 'place' ? 'bs-bar bs-bar--place' : 'bs-bar'}>
        <h2 className="bs-bar__status">{tvStatus(t, name)}</h2>
        <Clock at={t.phase === 'place' ? t.placeBy : t.actBy} now={now} />
      </header>

      <ChartTabs
        ids={t.players}
        players={byId}
        reactions={reactions}
        current={focus}
        onSelect={setShown}
        active={(id) => t.toAct === id || (t.phase === 'place' && !t.boards[id]?.ready)}
      />

      <div className="bs-stage">
        <div className="bs-boards">
          {t.players.map((id) => {
            const board = t.boards[id];
            const shotHere = fresh?.at === id ? fresh : null;
            return (
              <div key={id} className={focus === id ? '' : 'is-back'}>
                <Chart
                  label={`${name(id)}'s sea`}
                  size="phone"
                  target={t.last?.at === id}
                  reverseSea={id === t.players[1]}
                  decisive={t.winner && t.last?.at === id ? lastSinking(t.last.shots) : undefined}
                  cells={board?.cells ?? []}
                  hulls={hullsFromWrecks(board?.wrecks ?? [])}
                  fresh={shotHere}
                  sinking={shotHere ? shotHere.sunk.map((w) => w.id) : []}
                  settling={null}
                  tally={{ afloat: board?.afloat ?? 5, sunk: board?.wrecks.length ?? 0 }}
                  interactive={false}
                />
              </div>
            );
          })}
        </div>
      </div>

      <footer className="bs-dock">
        <p className="bs-watch__last" role="status">
          {t.last ? lastLine(t.last, name) : t.phase === 'place' ? 'Fleets going out' : ''}
        </p>
      </footer>

      {moment && (
        <VerdictMoment
          key={`${t.last?.seq ?? 0}-${moment.title}`}
          outcome={moment.outcome}
          title={moment.title}
          detail={moment.detail}
          ms={1600}
          onDone={dismiss}
        />
      )}
    </div>
  );
};

/** The last volley in a line: who fired at whom, and what each shot found. */
function lastLine(volley: Volley, name: (id: string) => string): string {
  const shots = volley.shots
    .map((shot) => {
      const kind =
        shot.result === 'sunk' && shot.ship ? `sunk the ${shipOf(shot.ship).name}` : shot.result;
      return `${cellName(shot.cell)} ${kind}`;
    })
    .join(', ');
  return `${name(volley.by)} at ${name(volley.at)}: ${shots}`;
}
