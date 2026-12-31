'use client';

import { useRef, useState } from 'react';
import {
  Plaque,
  PlayerReaction,
  Token,
  useTheme,
  VerdictMoment,
  type GameUi,
  type ScreenPlayer,
} from '@jackdaw/ui';
import {
  aimSquares,
  cellName,
  SHIPS,
  shipOf,
  span,
  blocked,
  type Dir,
  type Placement,
  type ShipId,
} from '../fleet';
import type { BattleshipAction, BattleshipPlayerView, LaidShip } from '../rules';
import { bowAt, type Side } from './camera';
import { Clock, FleetPanel, ShipArt } from './fleets';
import { sinkingMoment } from './moments';
import type { SeaTable } from './sea';
import { rewind } from './shown';
import { SeaBoard, SoundButton, useSeaClock, volleyLine, type Held, type SeaHand } from './table';
import './battleship.css';

type Draft = Partial<Record<ShipId, { dir: Dir; at: number }>>;

/**
 * Battleship in the hand: both seas on one table. A phone rests on the sea that matters and
 * scrolls to the other; wider screens show the two side by side.
 */
export const PlayerScreen: GameUi['PlayerScreen'] = ({
  view,
  sendAction,
  now,
  reactions,
  ...props
}) => {
  const v = view as BattleshipPlayerView;
  const look = useTheme();
  const players = props.players as ScreenPlayer[];
  const byId = new Map(players.map((p) => [p.id, p]));
  const name = (id: string | null) => (id && byId.get(id)?.name) || 'Someone';
  const foe = v.players.find((id) => id !== v.me) ?? v.me;

  const [dir, setDir] = useState<Dir>('h');
  const [picked, setPicked] = useState<ShipId>('carrier');
  const [draft, setDraft] = useState<Draft>({});
  const [held, setHeld] = useState<Held | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [salvo, setSalvo] = useState<number[]>([]);
  const [aim, setAim] = useState<number | null>(null);
  const [wide, setWide] = useState(false);
  const [felt, setFelt] = useState(v.last?.seq ?? 0);
  const tableRef = useRef<SeaTable | null>(null);

  const seq = v.last?.seq ?? 0;
  const clock = useSeaClock(seq);
  const caughtUp = clock.done >= seq;
  const boards = rewind(v.boards, v.log, clock.landed);

  const placing = v.phase === 'place' && !v.ready;
  const myTurn = v.phase === 'fire' && v.toAct === v.me && caughtUp;
  const firing = myTurn && !busy;

  // The sea to rest on: yours to place ships and while they aim, theirs for your shot. A tap on
  // a fleet or a scroll looks at the other until the turn moves on.
  const turn = `${v.phase}:${v.ready}:${clock.done}:${v.toAct}`;
  const [looked, setLooked] = useState<{ turn: string; side: Side } | null>(null);
  const [asked, setAsked] = useState(0);
  const usual: Side =
    v.phase === 'fire' ? (myTurn ? 1 : 0) : v.phase === 'place' ? 0 : v.last?.at === v.me ? 0 : 1;
  const chosen = looked?.turn === turn ? looked : null;
  const side = chosen?.side ?? usual;

  const laid = placing ? draftShips(draft) : v.ships;
  const grip = placing ? held : null;
  const over = grip
    ? aimSquares(grip.at, grip.dir, shipOf(grip.id).len, takenExcept(draft, grip.id), v.touching)
    : null;

  const lay = (id: ShipId, way: Dir, at: number) => {
    const spec = shipOf(id);
    const cells = span(at, way, spec.len);
    if (!cells) {
      setNote(`${spec.name} hangs off the chart.`);
      return;
    }
    if (cells.some((square) => blocked(square, takenExcept(draft, id), v.touching))) {
      setNote(v.touching ? 'Ships can’t share a square.' : 'Leave a water square between ships.');
      return;
    }
    const next = { ...draft, [id]: { dir: way, at } };
    setDraft(next);
    setNote(null);
    setPicked(SHIPS.find((ship) => !next[ship.id])?.id ?? id);
  };

  /** Turns a ship already on the water about the square it's held by, or its middle. */
  const turnShip = (id: ShipId, cell?: number) => {
    const at = draft[id];
    if (!at) return;
    const { len } = shipOf(id);
    const cells = span(at.at, at.dir, len) ?? [];
    const grab = Math.max(0, cell === undefined ? len >> 1 : cells.indexOf(cell));
    const pivot = cells[grab] ?? at.at;
    const way: Dir = at.dir === 'h' ? 'v' : 'h';
    const spot: [number, number] = [(pivot % 10) + 0.5, Math.floor(pivot / 10) + 0.5];
    setDir(way);
    lay(id, way, bowAt(spot, way, len, grab));
  };

  const lock = async () => {
    const ships: Placement[] = SHIPS.flatMap(({ id }) => {
      const at = draft[id];
      return at ? [{ id, ...at }] : [];
    });
    setBusy(true);
    const ok = await sendAction({ type: 'place', ships } satisfies BattleshipAction);
    setBusy(false);
    if (!ok) setNote('That fleet was refused. Move a ship and try again.');
  };

  const send = async (cells: number[]) => {
    setBusy(true);
    setAim(null);
    tableRef.current?.call(cells);
    const ok = await sendAction({ type: 'fire', cells } satisfies BattleshipAction);
    setBusy(false);
    if (ok) setSalvo([]);
    else tableRef.current?.recall();
  };

  const fire = (cell: number) => {
    if (!firing || v.boards[foe]?.cells[cell] !== 'blank') return;
    if (v.salvo <= 1) {
      void send([cell]);
      return;
    }
    setSalvo((prev) => {
      if (prev.includes(cell)) return prev.filter((square) => square !== cell);
      return prev.length >= v.salvo ? prev : [...prev, cell];
    });
  };

  const hand: SeaHand | null = placing
    ? {
        kind: 'place',
        ship: picked,
        dir,
        laid,
        onHold: (next) => {
          if (next?.lifted) setNote(null);
          if (next?.id !== held?.id || next?.at !== held?.at || next?.lifted !== held?.lifted)
            setHeld(next);
        },
        onLay: lay,
        onTurn: turnShip,
      }
    : firing
      ? { kind: 'fire', onAim: setAim, onFire: fire }
      : null;

  const aimed = firing && aim !== null && v.boards[foe]?.cells[aim] === 'blank' ? aim : null;
  const [title, line] = headline(v, {
    name,
    aimed,
    landed: clock.landed,
    busy,
    caughtUp,
    ship: picked,
    draft,
  });
  const lost = v.log.find((volley) => volley.seq === clock.done);
  const moment = clock.done > felt ? sinkingMoment(lost, v.me) : null;
  const ready = SHIPS.every((ship) => draft[ship.id]);

  return (
    <div className="bs bs--phone" data-look={look}>
      <header className="bs-bar">
        <div className="bs-bar__say" role="status">
          <h2 className="bs-bar__status">{title}</h2>
          <p className={note && placing ? 'bs-bar__line is-note' : 'bs-bar__line'}>
            {(placing && note) || line}
          </p>
        </div>
        {v.phase === 'place' &&
          v.players.map((id) => (
            <span key={id} className={v.boards[id]?.ready ? 'bs-crew is-ready' : 'bs-crew'}>
              {byId.get(id) && <Token avatar={byId.get(id)!.avatar} size={36} />}
              <PlayerReaction reactions={reactions} playerId={id} />
            </span>
          ))}
        <Clock at={v.phase === 'place' ? v.placeBy : v.actBy} now={now} />
        <SoundButton />
      </header>

      <SeaBoard
        tableRef={tableRef}
        names={['Your sea', `${name(foe)}’s sea`]}
        hand={hand}
        onLanded={clock.onLanded}
        onDone={clock.onDone}
        onWide={setWide}
        onSide={(to) => setLooked({ turn, side: to })}
        scene={{
          ids: [v.me, foe],
          boards: v.boards,
          ships: { [v.me]: laid },
          log: v.log,
          seq,
          me: v.me,
          rest: side,
          key: `${turn}:${asked}`,
          picked: salvo,
          held:
            grip && over
              ? {
                  id: grip.id,
                  dir: grip.dir,
                  cells: over.cells,
                  illegal: over.illegal,
                  lifted: grip.lifted,
                }
              : null,
        }}
      />

      <footer className="bs-dock">
        {placing ? (
          <>
            <div className="bs-ships" role="group" aria-label="Your ships">
              {SHIPS.map((spec) => (
                <button
                  key={spec.id}
                  type="button"
                  className={`bs-shipbtn${draft[spec.id] ? ' is-laid' : ''}`}
                  aria-pressed={picked === spec.id}
                  aria-label={`${spec.name}, ${spec.len} squares${draft[spec.id] ? ', placed' : ''}`}
                  onClick={() => {
                    setPicked(spec.id);
                    setDir(draft[spec.id]?.dir ?? dir);
                  }}
                >
                  <ShipArt id={spec.id} />
                  <span>{spec.name}</span>
                </button>
              ))}
            </div>
            <div className="bs-actions">
              <button
                type="button"
                className="bs-dir"
                onClick={() =>
                  draft[picked] ? turnShip(picked) : setDir((d) => (d === 'h' ? 'v' : 'h'))
                }
              >
                Turn ship
              </button>
              <Plaque go disabled={!ready || busy} onClick={() => void lock()}>
                Fleet ready
              </Plaque>
            </div>
          </>
        ) : (
          <>
            {v.firing === 'salvo' && v.phase === 'fire' && (
              <div className="bs-actions">
                <p className="bs-salvo">
                  {firing ? `${salvo.length} of ${v.salvo} chosen` : 'Salvo'}
                </p>
                <Plaque
                  go
                  disabled={!firing || salvo.length !== v.salvo}
                  onClick={() => void send(salvo)}
                >
                  Fire salvo
                </Plaque>
              </div>
            )}
            <div className="bs-fleets">
              {([v.me, foe] as const).map((id, i) => (
                <FleetPanel
                  key={id}
                  id={id}
                  player={byId.get(id)}
                  title={id === v.me ? 'Your fleet' : name(id)}
                  board={boards[id]}
                  ships={id === v.me ? v.ships : undefined}
                  reactions={reactions}
                  active={v.toAct === id && caughtUp}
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
          </>
        )}
      </footer>

      {moment && (
        <VerdictMoment
          key={clock.done}
          outcome={moment.outcome}
          title={moment.title}
          detail={moment.detail}
          ms={1500}
          onDone={() => setFelt(clock.done)}
        />
      )}
    </div>
  );
};

function takenExcept(draft: Draft, picked: ShipId): Set<number> {
  return new Set(
    draftShips(draft)
      .filter((ship) => ship.id !== picked)
      .flatMap((ship) => ship.cells),
  );
}

function draftShips(draft: Draft): LaidShip[] {
  return SHIPS.flatMap(({ id, len }) => {
    const at = draft[id];
    const cells = at && span(at.at, at.dir, len);
    return cells ? [{ id, dir: at.dir, cells }] : [];
  });
}

/** Two short lines, always two, so the table under them never changes size. */
function headline(
  v: BattleshipPlayerView,
  s: {
    name: (id: string | null) => string;
    aimed: number | null;
    landed: number;
    busy: boolean;
    caughtUp: boolean;
    ship: ShipId;
    draft: Draft;
  },
): [string, string] {
  const who = (id: string) => (id === v.me ? 'You' : s.name(id));
  const last = v.log.find((volley) => volley.seq === s.landed);
  const told = last ? `${who(last.by)} ${volleyLine(last)}` : 'No shots yet';
  if (v.phase === 'place') {
    const foe = v.players.find((id) => id !== v.me) ?? v.me;
    if (v.ready) return ['Fleet ready', `Waiting for ${s.name(foe)}`];
    const all = SHIPS.every((ship) => s.draft[ship.id]);
    return all
      ? ['Fleet laid', 'Drag a ship to move it, tap to turn it']
      : [`Place your ${shipOf(s.ship).name.toLowerCase()}`, 'Drag to place, tap a ship to turn it'];
  }
  const flying = v.log.find((volley) => volley.seq > s.landed);
  if (flying || (s.busy && v.toAct === v.me))
    return [flying && flying.by !== v.me ? `${s.name(flying.by)} fires` : 'Firing', told];
  if (!s.caughtUp && last) return [told, ''];
  if (v.phase !== 'fire')
    return [
      v.winner === v.me ? 'You sank the whole fleet' : `${s.name(v.winner)} sank your fleet`,
      told,
    ];
  if (v.toAct !== v.me) return [`${s.name(v.toAct)} is aiming`, told];
  if (s.aimed !== null) return [`Aiming at ${cellName(s.aimed)}`, told];
  return [v.salvo > 1 ? `Choose ${v.salvo} squares` : 'Your shot', told];
}
