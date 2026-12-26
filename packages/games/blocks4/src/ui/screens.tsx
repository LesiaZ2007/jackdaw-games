'use client';

import {
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  Token,
  useMoment,
  useTheme,
  VerdictMoment,
  type GameUi,
  type ScreenPlayer,
} from '@jackdaw/ui';
import { PIECE_BY_ID, PIECES, pieceBounds, transformCells } from '../pieces';
import {
  checkPlacement,
  getCornerAnchors,
  hasLegalMoveForPiece,
  type Blocks4Action,
  type Blocks4Reveal,
  type Blocks4View,
} from '../rules';
import { FlipIcon, PieceGlyph, RotateIcon, StoneSwatch } from './parts';
import { Laid, nameOf, Room, signed, StillFloor } from './room';
import type { Pose } from './scene';
import './blocks4.css';

type TrayPage = '5' | '4' | '1-3';
const pageOf = (size: number): TrayPage => (size > 3 ? (String(size) as TrayPage) : '1-3');
const PAGES: [TrayPage, string][] = [
  ['5', '5 squares'],
  ['4', '4 squares'],
  ['1-3', '1 to 3'],
];
/** Biggest first: those are the ones to lay early. */
const TRAY = [...PIECES].sort((a, b) => b.size - a.size);

/** The same pose, moved back inside the floor. */
function within(p: Pose, n: number): Pose {
  const { width, height } = pieceBounds(
    transformCells(PIECE_BY_ID[p.id]!.cells, p.rotation, p.flipped),
  );
  return {
    ...p,
    x: Math.max(0, Math.min(n - width, p.x)),
    y: Math.max(0, Math.min(n - height, p.y)),
  };
}
/** The same pose with its middle at a spot on the floor. */
function centered(p: Pose, x: number, y: number, n: number): Pose {
  const { width, height } = pieceBounds(
    transformCells(PIECE_BY_ID[p.id]!.cells, p.rotation, p.flipped),
  );
  return within({ ...p, x: Math.round(x - width / 2), y: Math.round(y - height / 2) }, n);
}

function EndMoment({
  v,
  players,
  me,
  tv,
}: {
  v: Blocks4View;
  players: ScreenPlayer[];
  me?: string;
  tv?: boolean;
}) {
  const [fresh, dismiss] = useMoment(v.over ? 'over' : 'play');
  if (!fresh || !v.over) return null;
  const top = Math.max(...Object.values(v.scores));
  const winners = v.ids.filter((id) => v.scores[id] === top);
  const mine = me ? winners.includes(me) : undefined;
  const title =
    winners.length > 1
      ? `Tied at ${signed(top)}`
      : `${nameOf(players, winners[0]!, me)} ${winners[0] === me ? 'win' : 'wins'}!`;
  return (
    <VerdictMoment
      key={fresh}
      size={tv ? 'tv' : undefined}
      outcome={me ? (winners.length > 1 ? 'draw' : mine ? 'win' : 'loss') : 'reveal'}
      title={title}
      detail={`Final score ${signed(top)}`}
      avatar={players.find((p) => p.id === winners[0])?.avatar}
      ms={2800}
      onDone={dismiss}
    />
  );
}

export const PlayerScreen: GameUi['PlayerScreen'] = ({ view, me, sendAction, ...props }) => {
  const v = view as Blocks4View;
  const players = props.players as ScreenPlayer[];
  const look = useTheme();
  const mySeat = v.ids.indexOf(me);
  const myStone = v.stones[mySeat] ?? 'porphyry';
  const myTurn = !v.over && v.turn === me;
  const remaining = useMemo(() => new Set(v.remaining[me] ?? []), [v.remaining, me]);

  const [page, setPage] = useState<TrayPage>('5');
  const [picked, setPicked] = useState<Pose | null>(null);
  const [busy, setBusy] = useState(false);
  const floorRef = useRef<HTMLDivElement | null>(null);
  /** The floor held by a finger, and where the piece was when it was taken hold of. */
  const grip = useRef<{ x: number; y: number; from: Pose; moved: boolean } | null>(null);
  const dragged = useRef(false);

  const pose = picked && remaining.has(picked.id) && !v.over ? picked : null;

  const anchors = useMemo(() => {
    if (mySeat < 0 || v.over) return [];
    return getCornerAnchors(v.board, v.size, mySeat, v.starts[mySeat]!, !!v.placedFirst[me]);
  }, [v.board, v.size, v.starts, v.placedFirst, mySeat, me, v.over]);

  const check = useMemo(
    () =>
      pose && mySeat >= 0
        ? checkPlacement(v, mySeat, pose.id, pose.rotation, pose.flipped, pose.x, pose.y)
        : null,
    [v, mySeat, pose],
  );

  /** A piece just picked goes to somewhere it fits, if there is anywhere. */
  const poseFor = (id: string): Pose => {
    const hint = mySeat >= 0 ? hasLegalMoveForPiece(v, mySeat, id, anchors) : null;
    if (hint) return { id, rotation: hint.rotation, flipped: hint.flipped, x: hint.x, y: hint.y };
    const [x, y] = anchors[0] ?? v.starts[mySeat] ?? [v.size / 2, v.size / 2];
    return within({ id, rotation: 0, flipped: false, x, y }, v.size);
  };

  /** Where on the floor a finger is, in squares; it may be past the edge. */
  const onFloor = (clientX: number, clientY: number) => {
    const solid = floorRef.current?.querySelector('.solid-sheet'),
      r = (solid ?? floorRef.current?.querySelector('.crnst-board'))?.getBoundingClientRect();
    if (!r?.width) return null;
    // The flat drawing has a thin border round the squares.
    const rim = solid ? 0 : 0.12,
      all = v.size + 2 * rim;
    return {
      x: ((clientX - r.left) / r.width) * all - rim,
      y: ((clientY - r.top) / r.height) * all - rim,
    };
  };

  // Tap the floor and the piece goes there. Drag anywhere on it and the piece moves along, so the
  // finger needn't cover it. Nothing is sent until Place.
  const floorDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pose || !e.isPrimary || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    grip.current = { x: e.clientX, y: e.clientY, from: pose, moved: false };
  };
  const floorMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = grip.current;
    if (!g) return;
    if (!g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 7) return;
    g.moved = true;
    const a = onFloor(g.x, g.y),
      b = onFloor(e.clientX, e.clientY);
    if (a && b)
      setPicked(
        within(
          { ...g.from, x: g.from.x + Math.round(b.x - a.x), y: g.from.y + Math.round(b.y - a.y) },
          v.size,
        ),
      );
  };
  const floorUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = grip.current;
    grip.current = null;
    if (!g || g.moved) return;
    const at = onFloor(e.clientX, e.clientY);
    if (at) setPicked(centered(g.from, at.x, at.y, v.size));
  };

  // A piece can also be dragged straight out of the tray. It hangs just above a finger.
  const trayDown = (e: ReactPointerEvent<HTMLButtonElement>, id: string) => {
    dragged.current = false;
    if (!e.isPrimary || e.button !== 0) return;
    const { clientX: x0, clientY: y0, pointerId } = e,
      lift = e.pointerType === 'touch' ? 2 : 0,
      base = pose?.id === id ? pose : poseFor(id);
    const move = (m: PointerEvent) => {
      if (m.pointerId !== pointerId) return;
      if (!dragged.current && Math.hypot(m.clientX - x0, m.clientY - y0) < 10) return;
      dragged.current = true;
      const at = onFloor(m.clientX, m.clientY);
      const over = at && at.x > -1 && at.y > -1 && at.x < v.size + 1 && at.y < v.size + 1 + lift;
      setPicked(over ? centered(base, at.x, at.y - lift, v.size) : base);
    };
    const stop = (m: PointerEvent) => {
      if (m.pointerId !== pointerId) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  };

  // Round its middle. Half squares go one way and then back, so four turns end where they began.
  const rotate = () => {
    if (!pose) return;
    const { width, height } = pieceBounds(
        transformCells(PIECE_BY_ID[pose.id]!.cells, pose.rotation, pose.flipped),
      ),
      near = height > width ? Math.floor : Math.ceil;
    setPicked(
      within(
        {
          ...pose,
          rotation: (pose.rotation + 1) % 4,
          x: near(pose.x + (width - height) / 2),
          y: near(pose.y + (height - width) / 2),
        },
        v.size,
      ),
    );
  };
  // Flipped as it looks now: once it's on its side, that's half a turn more.
  const flip = () =>
    pose &&
    setPicked(
      within(
        {
          ...pose,
          flipped: !pose.flipped,
          rotation: pose.rotation % 2 ? (pose.rotation + 2) % 4 : pose.rotation,
        },
        v.size,
      ),
    );

  const place = async () => {
    if (!myTurn || !pose || !check?.legal || busy) return;
    setBusy(true);
    const action: Blocks4Action = {
      type: 'place',
      seq: v.seq,
      pieceId: pose.id,
      rotation: pose.rotation as 0 | 1 | 2 | 3,
      flipped: pose.flipped,
      x: pose.x,
      y: pose.y,
    };
    await sendAction(action);
    setBusy(false);
  };

  const onKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const key = e.key.toLowerCase();
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
      e.key
    ];
    if (!pose || (!step && !['r', 'f', 'enter'].includes(key))) return;
    e.preventDefault();
    if (step) setPicked(within({ ...pose, x: pose.x + step[0]!, y: pose.y + step[1]! }, v.size));
    else if (key === 'r') rotate();
    else if (key === 'f') flip();
    else void place();
  };

  const status = v.over
    ? 'The floor is finished.'
    : v.stuck[me]
      ? 'No room left for your pieces.'
      : pose && check && (myTurn || !check.legal)
        ? check.reason
        : !myTurn
          ? `${nameOf(players, v.turn, me)} to place.`
          : !v.placedFirst[me]
            ? 'Pick a piece to cover your mark.'
            : 'Pick a piece. It has to touch a diamond.';

  // A page with nothing left on it gives way to the next one.
  const left = (p: TrayPage) =>
    PIECES.filter((d) => pageOf(d.size) === p && remaining.has(d.id)).length;
  const shown = left(page) ? page : (PAGES.find(([p]) => left(p))?.[0] ?? page);

  return (
    <div className="crnst crnst--play" data-look={look}>
      <Room
        v={v}
        players={players}
        me={me}
        anchors={myTurn ? anchors : undefined}
        held={pose && check ? { ...pose, cells: check.cells, legal: check.legal } : null}
        status={status}
        onFloor={(floor) => (
          <div
            ref={floorRef}
            className="crnst-grip"
            data-held={!!pose}
            role="group"
            tabIndex={0}
            aria-label="Place on the floor. Arrow keys move the piece, R turns it, F flips it, Enter places it."
            onKeyDown={onKey}
            onPointerDown={floorDown}
            onPointerMove={floorMove}
            onPointerUp={floorUp}
            onPointerCancel={() => (grip.current = null)}
          >
            {floor}
          </div>
        )}
      >
        <div className="crnst-tray">
          <div className="crnst-tabs" role="tablist" aria-label="Piece size">
            {PAGES.map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={shown === key}
                onClick={() => setPage(key)}
              >
                {label} <small>{left(key)}</small>
              </button>
            ))}
          </div>
          <div className="crnst-pieces" data-page={shown} role="group" aria-label="Your pieces">
            {TRAY.map(({ id, name, size }) => {
              const used = !remaining.has(id);
              return (
                <button
                  key={id}
                  type="button"
                  className="crnst-piece"
                  data-page={pageOf(size)}
                  data-used={used}
                  disabled={used || busy || v.over}
                  aria-pressed={pose?.id === id}
                  aria-label={`${name} (${size} ${size === 1 ? 'square' : 'squares'})${used ? ', placed' : ''}`}
                  onPointerDown={(e) => trayDown(e, id)}
                  onClick={() => {
                    if (dragged.current) dragged.current = false;
                    else setPicked(pose?.id === id ? null : poseFor(id));
                  }}
                >
                  <PieceGlyph pieceId={id} stone={myStone} />
                </button>
              );
            })}
          </div>
        </div>
        <div className="crnst-actions" role="group" aria-label="Piece controls">
          <button type="button" disabled={!pose || busy} aria-label="Rotate piece" onClick={rotate}>
            <RotateIcon />
            Turn
          </button>
          <button type="button" disabled={!pose || busy} aria-label="Flip piece" onClick={flip}>
            <FlipIcon />
            Flip
          </button>
          <button
            type="button"
            className="is-place"
            disabled={!myTurn || !check?.legal || busy}
            onClick={() => void place()}
          >
            Place
          </button>
        </div>
      </Room>
      <EndMoment v={v} players={players} me={me} />
    </div>
  );
};

const lookingAt = (v: Blocks4View, players: ScreenPlayer[]) =>
  v.over ? 'The floor is finished.' : `${nameOf(players, v.turn)} to place.`;

export const TvScreen: GameUi['TvScreen'] = ({ tableView, ...props }) => {
  const v = tableView as Blocks4View;
  const players = props.players as ScreenPlayer[];
  const look = useTheme();
  return (
    <div className="crnst crnst-tv" data-look={look}>
      <Room v={v} players={players} size="tv" status={lookingAt(v, players)}>
        <Laid v={v} players={players} rows={7} />
      </Room>
      <EndMoment v={v} players={players} tv />
    </div>
  );
};

export const WatchScreen: NonNullable<GameUi['WatchScreen']> = ({ tableView, players }) => {
  const v = tableView as Blocks4View;
  const ps = players as ScreenPlayer[];
  const look = useTheme();
  return (
    <div className="crnst crnst-watch" data-look={look}>
      <Room v={v} players={ps} status={lookingAt(v, ps)}>
        <Laid v={v} players={ps} rows={6} />
      </Room>
    </div>
  );
};

function FloorReveal({
  rv,
  players,
  tv,
}: {
  rv: Blocks4Reveal;
  players: ScreenPlayer[];
  tv?: boolean;
}) {
  const look = useTheme();
  const order = [...rv.ids].sort((a, b) => (rv.scores[b] ?? 0) - (rv.scores[a] ?? 0));
  return (
    <div className={`crnst crnst-reveal${tv ? ' crnst-reveal--tv' : ''}`} data-look={look}>
      <StillFloor rv={rv} />
      <ul className="crnst-reveal__list">
        {order.map((id) => {
          const p = players.find((x) => x.id === id);
          return (
            <li key={id}>
              {p && <Token avatar={p.avatar} size={tv ? 56 : 32} />}
              <StoneSwatch stone={rv.stones[rv.ids.indexOf(id)]!} />
              <b>{p?.name ?? 'Someone'}</b>
              <span>{rv.squaresLeft[id] ?? 0} left</span>
              <strong>{signed(rv.scores[id] ?? 0)}</strong>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export const Reveal: NonNullable<GameUi['Reveal']> = ({ result, players }) => (
  <FloorReveal rv={result.reveal as Blocks4Reveal} players={players} />
);

export const TvReveal: NonNullable<GameUi['TvReveal']> = ({ result, players }) => (
  <FloorReveal rv={result.reveal as Blocks4Reveal} players={players} tv />
);
