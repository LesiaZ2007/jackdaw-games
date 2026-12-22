'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import {
  Plaque,
  PlayerReaction,
  prefersReducedMotion,
  Token,
  useCountdown,
  useTheme,
  VerdictMoment,
  type GameUi,
  type ScreenPlayer,
} from '@jackdaw/ui';
import {
  aimSquares,
  SHIPS,
  shipOf,
  span,
  touchesFleet,
  type Dir,
  type Placement,
  type ShipId,
} from '../fleet';
import type { BattleshipAction, BattleshipPlayerView, Mark, OwnShip, Wreck } from '../rules';
import { Chart, lastSinking, hullsFromShips, hullsFromWrecks, HULL, ShipArt } from './chart';
import { feltMoment, useArrival, useDelayedFelt } from './motion';
import './battleship.css';

type Draft = Partial<Record<ShipId, { dir: Dir; at: number }>>;

/**
 * Battleship on a phone: one printed chart at a time (both, side by side, on a laptop), the
 * ships in the dock while you place, and a shot that flies into the square you named.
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
  const name = (id: string) => byId.get(id)?.name ?? 'Someone';
  const foe = v.players.find((id) => id !== v.me) ?? v.me;

  const [focus, setFocus] = useState<'fleet' | 'sea'>(v.phase === 'place' ? 'fleet' : 'sea');
  const [dir, setDir] = useState<Dir>('h');
  const [picked, setPicked] = useState<ShipId>('carrier');
  const [draft, setDraft] = useState<Draft>({});
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [salvo, setSalvo] = useState<number[]>([]);
  const [settling, setSettling] = useState<ShipId | null>(null);
  const [aim, setAim] = useState<number | null>(null);

  const seq = v.last?.seq ?? 0;
  const arrived = useArrival(seq);
  const fresh = arrived != null && v.last?.seq === arrived ? v.last : null;
  const [moment, dismiss] = useDelayedFelt(seq, feltMoment(v.last, v.me));

  useEffect(() => {
    if (!settling) return;
    const t = window.setTimeout(() => setSettling(null), prefersReducedMotion() ? 0 : 680);
    return () => window.clearTimeout(t);
  }, [settling]);

  const landedAt = v.last?.at;
  // A shot at you opens your chart; your own shot stays on theirs. Placement keeps yours.
  const focusKey = `${v.phase}:${seq}:${landedAt ?? ''}`;
  const [trackedFocus, setTrackedFocus] = useState(focusKey);
  if (trackedFocus !== focusKey) {
    setTrackedFocus(focusKey);
    if (v.phase === 'place') setFocus('fleet');
    else if (!landedAt) setFocus(v.toAct === v.me ? 'sea' : 'fleet');
    else {
      setFocus(landedAt === v.me ? 'fleet' : 'sea');
      setSalvo([]);
    }
  }

  const placing = v.phase === 'place' && !v.ready;
  // The preview is local. Leaving placement drops it, and it is never part of a view.
  if (!placing && aim !== null) setAim(null);
  const firing = v.phase === 'fire' && v.toAct === v.me && !busy;
  const mine = placing ? draftShips(draft) : v.ships;
  const sinking = fresh?.at === v.me ? fresh.sunk.map((w) => w.id) : [];
  const theirSinking = fresh?.at === foe ? fresh.sunk.map((w) => w.id) : [];

  const lay = (cell: number) => {
    const spec = shipOf(picked);
    const cells = span(cell, dir, spec.len);
    if (!cells) {
      setNote(`${spec.name} hangs off the chart.`);
      return;
    }
    const taken = takenExcept(draft, picked);
    if (cells.some((square) => taken.has(square))) {
      setNote("Ships can't share a square.");
      return;
    }
    if (cells.some((square) => touchesFleet(square, taken))) {
      setNote('Leave a water square between ships.');
      return;
    }
    setDraft({ ...draft, [picked]: { dir, at: cell } });
    setSettling(picked);
    setNote(null);
    const next = SHIPS.find((ship) => ship.id !== picked && !draft[ship.id]);
    if (next) setPicked(next.id);
  };

  const lock = async () => {
    const ships: Placement[] = [];
    for (const spec of SHIPS) {
      const laid = draft[spec.id];
      if (!laid) return;
      ships.push({ id: spec.id, dir: laid.dir, at: laid.at });
    }
    setBusy(true);
    const ok = await sendAction({ type: 'place', ships } satisfies BattleshipAction);
    setBusy(false);
    if (!ok) setNote('That fleet was refused. Move a ship and try again.');
  };

  const fire = async (cell: number) => {
    if (!firing) return;
    if (v.boards[foe]!.cells[cell] !== 'blank') return;
    if (v.salvo <= 1) {
      setBusy(true);
      await sendAction({ type: 'fire', cells: [cell] });
      setBusy(false);
      return;
    }
    setSalvo((prev) => {
      if (prev.includes(cell)) return prev.filter((square) => square !== cell);
      if (prev.length >= v.salvo) return prev;
      return [...prev, cell];
    });
    setNote(null);
  };

  const sendSalvo = async () => {
    if (salvo.length !== v.salvo) return;
    setBusy(true);
    const ok = await sendAction({ type: 'fire', cells: salvo });
    setBusy(false);
    if (ok) setSalvo([]);
  };

  const ready = SHIPS.every((ship) => draft[ship.id]);
  const showFleet = focus === 'fleet';
  const spec = shipOf(picked);
  const preview =
    placing && aim !== null ? aimSquares(aim, dir, spec.len, takenExcept(draft, picked)) : null;
  const ghost = preview
    ? { id: picked, dir, cells: preview.cells, illegal: preview.illegal }
    : null;

  return (
    <div className="bs bs--phone" data-look={look}>
      <header className={v.phase === 'place' ? 'bs-bar bs-bar--place' : 'bs-bar'}>
        <div>
          <h2 className="bs-bar__status">{statusLine(v, name)}</h2>
          {placing && (
            <span>
              {spec.name} · {spec.len} squares · Leave a gap
            </span>
          )}
          {v.winner && <span className="bs-number">{v.boards[v.winner]?.afloat} still afloat</span>}
        </div>
        <Clock at={v.phase === 'place' ? v.placeBy : v.actBy} now={now} />
      </header>

      <ChartTabs
        ids={[v.me, foe]}
        players={byId}
        reactions={reactions}
        me={v.me}
        current={showFleet ? v.me : foe}
        onSelect={(id) => setFocus(id === v.me ? 'fleet' : 'sea')}
        active={(id) => v.toAct === id || (v.phase === 'place' && !v.boards[id]?.ready)}
      />

      <div className="bs-stage">
        <div className="bs-boards">
          <div className={showFleet ? '' : 'is-back'}>
            <Chart
              label="Your fleet"
              decisive={v.winner && v.last?.at === v.me ? lastSinking(v.last.shots) : undefined}
              size="phone"
              cells={v.boards[v.me]?.cells ?? []}
              hulls={hullsFromShips(mine)}
              fresh={fresh?.at === v.me ? fresh : null}
              sinking={sinking}
              settling={settling}
              tally={tallyOf(v.boards[v.me])}
              ghost={ghost}
              onAim={placing ? setAim : undefined}
              interactive={placing}
              onCell={placing ? lay : undefined}
            />
          </div>
          <div className={showFleet ? 'is-back' : ''}>
            <Chart
              label="Their sea"
              target
              decisive={v.winner && v.last?.at === foe ? lastSinking(v.last.shots) : undefined}
              size="phone"
              cells={v.boards[foe]?.cells ?? []}
              hulls={hullsFromWrecks(v.boards[foe]?.wrecks ?? [])}
              fresh={fresh?.at === foe ? fresh : null}
              sinking={theirSinking}
              settling={null}
              tally={tallyOf(v.boards[foe])}
              selected={salvo}
              interactive={firing}
              onCell={firing ? (cell) => void fire(cell) : undefined}
            />
          </div>
        </div>
      </div>

      {note && (
        <p className="bs-note" role="status">
          {note}
        </p>
      )}

      <footer className="bs-dock">
        {placing ? (
          <>
            <div className="bs-ships" role="list" aria-label="Your ships">
              {SHIPS.map((spec) => {
                const laid = Boolean(draft[spec.id]);
                return (
                  <button
                    key={spec.id}
                    type="button"
                    role="listitem"
                    className={`bs-shipbtn${picked === spec.id ? ' is-on' : ''}${laid ? ' is-laid' : ''}`}
                    style={{ '--hull': HULL[spec.id] } as CSSProperties}
                    aria-pressed={picked === spec.id}
                    aria-label={`${spec.name}, ${spec.len} squares${laid ? ', placed' : ''}`}
                    onClick={() => {
                      setPicked(spec.id);
                      const laidShip = draft[spec.id];
                      if (laidShip) setDir(laidShip.dir);
                    }}
                  >
                    <ShipArt id={spec.id} />
                    <span className="bs-shipbtn__name">
                      {spec.name}
                      {laid && <span className="bs-placed"> ✓</span>}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="bs-actions">
              <button
                type="button"
                className="bs-dir"
                aria-pressed={dir === 'h'}
                onClick={() => setDir((d) => (d === 'h' ? 'v' : 'h'))}
              >
                {dir === 'h' ? 'Horizontal' : 'Vertical'}
              </button>
              <Plaque go disabled={!ready || busy} onClick={() => void lock()}>
                Fleet ready
              </Plaque>
            </div>
          </>
        ) : firing && v.salvo > 1 ? (
          <div className="bs-actions">
            <p className="bs-salvo">
              {salvo.length} of {v.salvo} chosen
            </p>
            <Plaque go disabled={salvo.length !== v.salvo || busy} onClick={() => void sendSalvo()}>
              Fire salvo
            </Plaque>
          </div>
        ) : (
          <div className="bs-strips">
            <div className={showFleet ? '' : 'is-back'}>
              <FleetStrip label="Your ships" ships={ownStrip(v)} />
            </div>
            <div className={showFleet ? 'is-back' : ''}>
              <FleetStrip label="Their ships" ships={foeStrip(v.boards[foe]?.wrecks ?? [])} />
            </div>
          </div>
        )}
      </footer>

      {moment && (
        <VerdictMoment
          key={`${v.last?.seq ?? 0}-${moment.title}`}
          outcome={moment.outcome}
          title={moment.title}
          detail={moment.detail}
          ms={moment.outcome === 'reveal' ? 1600 : 2800}
          onDone={dismiss}
        />
      )}
    </div>
  );
};

/** One labeled switch on phones. Both chart owners stay visible on wider tables. */
export function ChartTabs({
  ids,
  players,
  reactions,
  me,
  current,
  onSelect,
  active,
}: {
  ids: string[];
  players: Map<string, ScreenPlayer>;
  reactions: Parameters<typeof PlayerReaction>[0]['reactions'];
  me?: string;
  current: string;
  onSelect: (id: string) => void;
  active: (id: string) => boolean;
}) {
  const items = ids.map((id) => {
    const p = players.get(id);
    const name = p?.name ?? 'Someone';
    const title = me ? (id === me ? 'Your fleet' : 'Their sea') : `${name}’s sea`;
    const token = (
      <span className="bs-name__tok">
        {p && <Token avatar={p.avatar} size={36} />}
        <PlayerReaction reactions={reactions} playerId={id} />
      </span>
    );
    const owner = id === me ? 'You' : name;
    return { id, title, token, owner, active: active(id) };
  });
  return (
    <>
      <div className="bs-names">
        {items.map(({ id, owner, token, active }) => (
          <span key={id} className={active ? 'bs-name is-turn' : 'bs-name'}>
            {token}
            <b>{owner}</b>
          </span>
        ))}
      </div>
      <div className="bs-switch" role="tablist" aria-label="Which chart">
        {items.map(({ id, title, token, owner, active }) => (
          <button
            type="button"
            role="tab"
            key={id}
            aria-label={title}
            aria-selected={current === id}
            onClick={() => onSelect(id)}
            className={active ? 'is-turn' : undefined}
          >
            {token}
            <span className="bs-name__text">
              {me && <b>{owner}</b>}
              <span>{title}</span>
            </span>
          </button>
        ))}
      </div>
    </>
  );
}

function tallyOf(board: { afloat: number; wrecks: readonly unknown[] } | undefined) {
  return { afloat: board?.afloat ?? 5, sunk: board?.wrecks.length ?? 0 };
}

function takenExcept(draft: Draft, picked: ShipId): Set<number> {
  const taken = new Set<number>();
  for (const spec of SHIPS) {
    if (spec.id === picked) continue;
    const laid = draft[spec.id];
    if (!laid) continue;
    for (const square of span(laid.at, laid.dir, spec.len) ?? []) taken.add(square);
  }
  return taken;
}

function draftShips(draft: Draft): OwnShip[] {
  const ships: OwnShip[] = [];
  for (const spec of SHIPS) {
    const laid = draft[spec.id];
    if (!laid) continue;
    const cells = span(laid.at, laid.dir, spec.len);
    if (!cells) continue;
    ships.push({ id: spec.id, name: spec.name, dir: laid.dir, cells, hits: 0, sunk: false });
  }
  return ships;
}

function statusLine(v: BattleshipPlayerView, name: (id: string) => string) {
  const foe = v.players.find((id) => id !== v.me);
  if (v.phase === 'show' || v.phase === 'over') {
    return v.winner === v.me ? 'You sunk the fleet' : `${name(v.winner ?? '')} sunk the fleet`;
  }
  if (v.phase === 'place') {
    if (!v.ready) return 'Lay your fleet';
    return foe && !v.boards[foe]?.ready ? `Waiting for ${name(foe)}` : 'Both fleets are placed';
  }
  if (v.toAct === v.me)
    return v.salvo > 1 ? (
      <>
        Choose <span className="bs-number">{v.salvo}</span> squares
      </>
    ) : (
      'Your shot'
    );
  return v.toAct ? `${name(v.toAct)} is aiming` : 'Hold on';
}

function Clock({ at, now }: { at: number | null; now: () => number }) {
  const left = useCountdown(at, now);
  if (left === null) return null;
  const m = Math.floor(left / 60);
  const s = String(left % 60).padStart(2, '0');
  return (
    <span className={left <= 10 ? 'bs-clock is-low' : 'bs-clock'} role="timer">
      {m}:{s}
    </span>
  );
}

export { Clock };

interface StripShip {
  id: ShipId;
  name: string;
  /** One entry per square of the ship, true where it was hit. */
  pips: boolean[];
  sunk: boolean;
}

/** Your ships, with every hit they've taken. */
function ownStrip(v: BattleshipPlayerView): StripShip[] {
  const marks: readonly Mark[] = v.boards[v.me]?.cells ?? [];
  return v.ships.map((ship) => ({
    id: ship.id,
    name: ship.name,
    pips: ship.cells.map((cell) => marks[cell] === 'hit' || marks[cell] === 'sunk'),
    sunk: ship.sunk,
  }));
}

/** Their ships: you only learn which ones are sunk, so a ship still afloat shows no hits. */
function foeStrip(wrecks: readonly Wreck[]): StripShip[] {
  const sunk = new Set(wrecks.map((w) => w.id));
  return SHIPS.map((spec) => ({
    id: spec.id,
    name: spec.name,
    pips: Array.from({ length: spec.len }, () => sunk.has(spec.id)),
    sunk: sunk.has(spec.id),
  }));
}

/** Each ship drawn to scale, with a square for each of its squares, red where it was hit. */
function FleetStrip({ label, ships }: { label: string; ships: StripShip[] }) {
  if (ships.length === 0) return null;
  return (
    <ul className="bs-strip" aria-label={label}>
      {ships.map((ship) => {
        const hits = ship.pips.filter(Boolean).length;
        return (
          <li
            key={ship.id}
            className={ship.sunk ? 'is-sunk' : ''}
            style={{ '--hull': HULL[ship.id] } as CSSProperties}
            aria-label={`${ship.name}, ${ship.sunk ? 'sunk' : hits ? `${hits} hit` : 'afloat'}`}
          >
            <ShipArt id={ship.id} />
            <span className="bs-strip__pips" aria-hidden="true">
              {ship.pips.map((hit, i) => (
                <span key={i} className={hit ? 'is-hit' : ''} />
              ))}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
