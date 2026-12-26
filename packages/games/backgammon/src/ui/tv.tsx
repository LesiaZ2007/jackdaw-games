'use client';

import type { ComponentProps } from 'react';
import { useTheme, VerdictMoment, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import type { BackgammonTableView } from '../rules';
import {
  boardDice,
  Clock,
  endLine,
  lastLine,
  tableStatus,
  useFlights,
  useGameEnd,
  type Name,
} from './parts';
import { Room } from './room';
import './backgammon.css';

type Props = ComponentProps<GameUi['TvScreen']>;

/** The board from Ivory's side, for anyone who isn't playing. */
function Looking({ tableView, reactions, now, size, ...props }: Props & { size: 'hand' | 'tv' }) {
  const t = tableView as BackgammonTableView;
  const look = useTheme();
  const players = props.players as ScreenPlayer[];
  const byId = new Map(players.map((p) => [p.id, p]));
  const name: Name = (id) => byId.get(id)?.name ?? 'Someone';
  const flights = useFlights(t);
  const [ended, dismiss] = useGameEnd(t);
  const tv = size === 'tv';

  return (
    <div className={`bgm ${tv ? 'bgm-tv' : 'bgm--phone bgm--watch'}`} data-look={look}>
      <Room
        t={t}
        players={byId}
        name={name}
        reactions={reactions}
        size={size}
        pos={t.pos}
        viewer={0}
        dice={boardDice(t).dice}
        flights={flights.flights}
        flightKey={flights.key}
        numbers={tv}
        label={`The board. ${lastLine(t.last, name)}`}
      >
        <div className="bgm-say">
          <h2 className="bgm-status">
            {tableStatus(t, name)} <Clock at={t.actBy} now={now} />
          </h2>
          {!tv && <p>{lastLine(t.last, name)}</p>}
        </div>
      </Room>
      {ended && (
        <VerdictMoment
          key={`end-${ended.game}`}
          size={tv ? 'tv' : undefined}
          outcome="reveal"
          title={
            t.winner
              ? `${name(ended.winner)} wins the match`
              : `${name(ended.winner)} wins game ${ended.game}`
          }
          detail={endLine(ended)}
          ms={tv ? 3200 : 2000}
          onDone={dismiss}
        />
      )}
    </div>
  );
}

/** Backgammon on the TV: the board as big as it goes, the players and the last moves beside it. */
export const TvScreen: GameUi['TvScreen'] = (props) => <Looking {...props} size="tv" />;

/** Someone watching on their own screen. */
export const WatchScreen: NonNullable<GameUi['WatchScreen']> = (props) => (
  <Looking {...props} size="hand" />
);
