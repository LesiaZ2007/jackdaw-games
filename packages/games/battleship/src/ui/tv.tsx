'use client';

import { useState } from 'react';
import { useTheme, VerdictMoment, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import type { BattleshipTableView } from '../rules';
import type { Side } from './camera';
import { Clock, FleetPanel } from './fleets';
import { sinkingMoment } from './moments';
import { rewind } from './shown';
import { SeaBoard, SoundButton, useSeaClock, volleyLine } from './table';
import './battleship.css';

/** Everything a screen with no seat shows: shots and wrecks, never a ship still afloat. */
function usePublicTable(t: BattleshipTableView, players: ScreenPlayer[]) {
  const byId = new Map(players.map((p) => [p.id, p]));
  const name = (id: string | null) => (id && byId.get(id)?.name) || 'Someone';
  const seq = t.last?.seq ?? 0;
  const clock = useSeaClock(seq);
  const [felt, setFelt] = useState(seq);
  const caughtUp = clock.done >= seq;
  const moment =
    clock.done > felt
      ? sinkingMoment(
          t.log.find((volley) => volley.seq === clock.done),
          null,
        )
      : null;
  return {
    byId,
    name,
    seq,
    clock,
    caughtUp,
    moment,
    dismiss: () => setFelt(clock.done),
    boards: rewind(t.boards, t.log, clock.landed),
    lines: headline(t, name, clock.landed, caughtUp),
    ids: [t.players[0] ?? '', t.players[1] ?? ''] as [string, string],
  };
}

export const TvScreen: GameUi['TvScreen'] = ({ tableView, reactions, now, ...props }) => {
  const t = tableView as BattleshipTableView;
  const look = useTheme();
  const s = usePublicTable(t, props.players as ScreenPlayer[]);
  return (
    <div className="bs bs-tv" data-look={look}>
      <header className="bs-tv__head">
        <TvFleet side={0} t={t} s={s} reactions={reactions} />
        <div className="bs-tv__say" role="status">
          <h2>{s.lines[0]}</h2>
          <p>{s.lines[1]}</p>
          <Clock at={t.phase === 'place' ? t.placeBy : t.actBy} now={now} />
        </div>
        <TvFleet side={1} t={t} s={s} reactions={reactions} />
      </header>
      <PublicSea t={t} s={s} rest={0} turn="tv" />
      {s.moment && (
        <VerdictMoment
          key={s.clock.done}
          size="tv"
          outcome={s.moment.outcome}
          title={s.moment.title}
          detail={s.moment.detail}
          ms={1800}
          onDone={s.dismiss}
        />
      )}
    </div>
  );
};

type Shared = ReturnType<typeof usePublicTable>;

function TvFleet({
  side,
  t,
  s,
  reactions,
}: {
  side: Side;
  t: BattleshipTableView;
  s: Shared;
  reactions: Parameters<typeof FleetPanel>[0]['reactions'];
}) {
  const id = s.ids[side];
  return (
    <FleetPanel
      id={id}
      player={s.byId.get(id)}
      title={s.name(id)}
      board={s.boards[id]}
      reactions={reactions}
      active={isActive(t, id, s.caughtUp)}
      size={72}
    />
  );
}

function isActive(t: BattleshipTableView, id: string, caughtUp: boolean) {
  return t.phase === 'place' ? !t.boards[id]?.ready : t.toAct === id && caughtUp;
}

function PublicSea({
  t,
  s,
  rest,
  turn,
  onWide,
  onSide,
}: {
  t: BattleshipTableView;
  s: Shared;
  rest: Side;
  turn: string;
  onWide?: (wide: boolean) => void;
  onSide?: (side: Side) => void;
}) {
  return (
    <SeaBoard
      names={[`${s.name(s.ids[0])}’s sea`, `${s.name(s.ids[1])}’s sea`]}
      onLanded={s.clock.onLanded}
      onDone={s.clock.onDone}
      onWide={onWide}
      onSide={onSide}
      scene={{
        ids: s.ids,
        boards: t.boards,
        ships: {},
        log: t.log,
        seq: s.seq,
        me: null,
        rest,
        key: turn,
        picked: [],
        held: null,
      }}
    />
  );
}

/**
 * Battleship for someone watching on a phone: the same table, resting on the sea under fire, with
 * the other a scroll or a tap away.
 */
export const WatchScreen: NonNullable<GameUi['WatchScreen']> = ({
  tableView,
  reactions,
  now,
  ...props
}) => {
  const t = tableView as BattleshipTableView;
  const look = useTheme();
  const s = usePublicTable(t, props.players as ScreenPlayer[]);
  const [wide, setWide] = useState(false);
  const [looked, setLooked] = useState<{ turn: string; side: Side } | null>(null);
  const [asked, setAsked] = useState(0);
  const turn = `${t.phase}:${s.clock.done}:${t.toAct}`;
  const target = t.toAct ? t.players.find((id) => id !== t.toAct) : t.last?.at;
  const usual: Side = target === s.ids[1] ? 1 : 0;
  const side = looked?.turn === turn ? looked.side : usual;
  return (
    <div className="bs bs--phone bs--watch" data-look={look}>
      <header className="bs-bar">
        <div className="bs-bar__say" role="status">
          <h2 className="bs-bar__status">{s.lines[0]}</h2>
          <p className="bs-bar__line">{s.lines[1]}</p>
        </div>
        <Clock at={t.phase === 'place' ? t.placeBy : t.actBy} now={now} />
        <SoundButton />
      </header>
      <PublicSea
        t={t}
        s={s}
        rest={side}
        turn={`${turn}:${asked}`}
        onWide={setWide}
        onSide={(to) => setLooked({ turn, side: to })}
      />
      <footer className="bs-dock">
        <div className="bs-fleets">
          {s.ids.map((id, i) => (
            <FleetPanel
              key={id}
              id={id}
              player={s.byId.get(id)}
              title={s.name(id)}
              board={s.boards[id]}
              reactions={reactions}
              active={isActive(t, id, s.caughtUp)}
              current={side === i}
              onSelect={
                wide
                  ? undefined
                  : () => {
                      setAsked(asked + 1);
                      setLooked({ turn, side: i as Side });
                    }
              }
            />
          ))}
        </div>
      </footer>
      {s.moment && (
        <VerdictMoment
          key={s.clock.done}
          outcome={s.moment.outcome}
          title={s.moment.title}
          detail={s.moment.detail}
          ms={1500}
          onDone={s.dismiss}
        />
      )}
    </div>
  );
};

function headline(
  t: BattleshipTableView,
  name: (id: string | null) => string,
  landed: number,
  caughtUp: boolean,
): [string, string] {
  const last = t.log.find((volley) => volley.seq === landed);
  const told = last ? `${name(last.by)} ${volleyLine(last)}` : 'No shots yet';
  if (t.phase === 'place') {
    const waiting = t.players.filter((id) => !t.boards[id]?.ready).map(name);
    return [
      'Placing the fleets',
      waiting.length ? `Waiting for ${waiting.join(' and ')}` : 'Ready',
    ];
  }
  const flying = t.log.find((volley) => volley.seq > landed);
  if (flying) return [`${name(flying.by)} fires`, told];
  if (!caughtUp && last) return [told, ''];
  if (t.phase !== 'fire') return [`${name(t.winner)} sank the whole fleet`, told];
  return [t.salvo > 1 ? `${name(t.toAct)} fires ${t.salvo}` : `${name(t.toAct)} is aiming`, told];
}
