'use client';

import {
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Token, useMoment, VerdictMoment, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import { PIECE_BY_ID, PIECES, pieceBounds, transformCells } from '../pieces';
import {
  checkPlacement,
  getCornerAnchors,
  hasLegalMoveForPiece,
  type Blocks4Action,
  type Blocks4Reveal,
  type Blocks4View,
} from '../rules';
import { FlipIcon, MarbleBoard, PieceGlyph, RotateIcon, stoneInfo, StoneSwatch } from './parts';
import './blocks4.css';

const nameOf = (players: ScreenPlayer[], id: string, me?: string): string =>
  id === me ? 'You' : (players.find((p) => p.id === id)?.name ?? 'Someone');

/** Squares still to lay while playing; the score once it's settled. */
const standing = (v: Blocks4View, id: string): string => {
  const n = v.scores[id] ?? 0;
  return v.over || n > 0 ? signed(n) : `${-n} left`;
};

const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

type TrayPage = '1-3' | '4' | '5';

const PAGE_PIECES: Record<TrayPage, readonly string[]> = {
  '1-3': PIECES.filter((p) => p.size <= 3).map((p) => p.id),
  '4': PIECES.filter((p) => p.size === 4).map((p) => p.id),
  '5': PIECES.filter((p) => p.size === 5).map((p) => p.id),
};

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
  const mySeat = v.ids.indexOf(me);
  const myStone = v.stones[mySeat] ?? 'porphyry';
  const myTurn = !v.over && v.turn === me;
  const remaining = useMemo(() => v.remaining[me] ?? [], [v.remaining, me]);
  const remSet = useMemo(() => new Set(remaining), [remaining]);

  const [page, setPage] = useState<TrayPage>('5');
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [rotation, setRotation] = useState<0 | 1 | 2 | 3>(0);
  const [flipped, setFlipped] = useState(false);
  const [anchor, setAnchor] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);

  const boardWrapRef = useRef<HTMLDivElement | null>(null);
  const dragging = useRef(false);

  const activePiece = pickedId && remSet.has(pickedId) ? pickedId : null;

  const anchors = useMemo(() => {
    if (mySeat < 0 || v.over) return [];
    return getCornerAnchors(v.board, v.size, mySeat, v.starts[mySeat]!, !!v.placedFirst[me]);
  }, [v.board, v.size, v.starts, v.placedFirst, mySeat, me, v.over]);

  const check = useMemo(() => {
    if (!activePiece || mySeat < 0) return null;
    return checkPlacement(v, mySeat, activePiece, rotation, flipped, anchor.x, anchor.y);
  }, [v, mySeat, activePiece, rotation, flipped, anchor]);

  const selectPiece = (pid: string) => {
    if (!remSet.has(pid)) return;
    if (activePiece === pid) {
      setPickedId(null);
      return;
    }
    setPickedId(pid);
    // Smartly drop the preview onto a legal spot for this piece if one exists.
    const hint = mySeat >= 0 ? hasLegalMoveForPiece(v, mySeat, pid, anchors) : null;
    if (hint) {
      setRotation(hint.rotation);
      setFlipped(hint.flipped);
      setAnchor({ x: hint.x, y: hint.y });
    } else {
      setRotation(0);
      setFlipped(false);
      const fallback = anchors[0] ??
        v.starts[mySeat] ?? [Math.floor(v.size / 2), Math.floor(v.size / 2)];
      setAnchor({ x: fallback[0], y: fallback[1] });
    }
  };

  const centerOnSquare = (tx: number, ty: number) => {
    if (!activePiece) return;
    const def = PIECE_BY_ID[activePiece];
    if (!def) return;
    const cells = transformCells(def.cells, rotation, flipped);
    const { width, height } = pieceBounds(cells);
    const nx = Math.max(0, Math.min(v.size - width, tx - Math.floor(width / 2)));
    const ny = Math.max(0, Math.min(v.size - height, ty - Math.floor(height / 2)));
    setAnchor({ x: nx, y: ny });
  };

  const squareFromClient = (clientX: number, clientY: number): { x: number; y: number } | null => {
    // Through the drawing's own scale, which has a border round the squares.
    const el = boardWrapRef.current?.querySelector<SVGSVGElement>('svg.crnst-board');
    const toBoard = el?.getScreenCTM()?.inverse();
    if (!toBoard) return null;
    const at = new DOMPoint(clientX, clientY).matrixTransform(toBoard);
    const x = Math.floor(at.x);
    const y = Math.floor(at.y);
    if (x < 0 || y < 0 || x >= v.size || y >= v.size) return null;
    return { x, y };
  };

  // Tap a square or drag: the piece follows the finger. Nothing is sent until Place.
  const point = (e: ReactPointerEvent<HTMLDivElement>) => {
    const sq = squareFromClient(e.clientX, e.clientY);
    if (sq) centerOnSquare(sq.x, sq.y);
  };
  const onBoardPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!activePiece || (e.pointerType === 'mouse' && e.button !== 0)) return;
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    point(e);
  };
  const onBoardPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragging.current) point(e);
  };
  const onBoardPointerUp = () => {
    dragging.current = false;
  };
  const onBoardKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const key = e.key.toLowerCase();
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
      e.key
    ];
    if (!activePiece || (!step && !['r', 'f', 'enter'].includes(key))) return;
    e.preventDefault();
    if (step) {
      const { width, height } = pieceBounds(
        transformCells(PIECE_BY_ID[activePiece]!.cells, rotation, flipped),
      );
      setAnchor((at) => ({
        x: Math.max(0, Math.min(v.size - width, at.x + step[0]!)),
        y: Math.max(0, Math.min(v.size - height, at.y + step[1]!)),
      }));
    } else if (key === 'r') rotatePiece();
    else if (key === 'f') flipPiece();
    else void confirmPlace();
  };

  const rotatePiece = () => {
    if (!activePiece) return;
    const nextRot = ((rotation + 1) % 4) as 0 | 1 | 2 | 3;
    const cells = transformCells(PIECE_BY_ID[activePiece]!.cells, nextRot, flipped);
    const { width, height } = pieceBounds(cells);
    setRotation(nextRot);
    setAnchor((prev) => ({
      x: Math.max(0, Math.min(v.size - width, prev.x)),
      y: Math.max(0, Math.min(v.size - height, prev.y)),
    }));
  };

  const flipPiece = () => {
    if (!activePiece) return;
    const nextFlip = !flipped;
    const cells = transformCells(PIECE_BY_ID[activePiece]!.cells, rotation, nextFlip);
    const { width, height } = pieceBounds(cells);
    setFlipped(nextFlip);
    setAnchor((prev) => ({
      x: Math.max(0, Math.min(v.size - width, prev.x)),
      y: Math.max(0, Math.min(v.size - height, prev.y)),
    }));
  };

  const confirmPlace = async () => {
    if (!myTurn || !activePiece || !check?.legal || busy) return;
    setBusy(true);
    const action: Blocks4Action = {
      type: 'place',
      seq: v.seq,
      pieceId: activePiece,
      rotation,
      flipped,
      x: anchor.x,
      y: anchor.y,
    };
    const ok = await sendAction(action);
    if (ok) {
      setPickedId(null);
    }
    setBusy(false);
  };

  const statusText = v.over
    ? 'Floor complete.'
    : !myTurn
      ? v.stuck[me]
        ? 'No room left for your pieces.'
        : `${nameOf(players, v.turn, me)} to place.`
      : activePiece && check
        ? check.reason
        : !v.placedFirst[me]
          ? 'Pick a piece to cover your mark.'
          : 'Pick a piece. It has to touch a dot.';

  const pageIds = PAGE_PIECES[page];

  return (
    <div className="crnst crnst--play">
      <header className="crnst-head">
        <span className="crnst-head__stone">
          <StoneSwatch stone={myStone} />
          <strong>{standing(v, me)}</strong>
        </span>
        <span className="crnst-head__status" role="status" aria-live="polite">
          {statusText}
        </span>
      </header>

      <div className="crnst-body">
        <section className="crnst-stage" aria-label="The floor">
          <div
            ref={boardWrapRef}
            className="crnst-board-wrap"
            role="group"
            tabIndex={0}
            aria-label="Place on the floor. Arrow keys move the piece, R turns it, F flips it, Enter places it."
            onKeyDown={onBoardKey}
            onPointerDown={onBoardPointerDown}
            onPointerMove={onBoardPointerMove}
            onPointerUp={onBoardPointerUp}
            onPointerCancel={onBoardPointerUp}
          >
            <MarbleBoard
              size={v.size}
              board={v.board}
              stones={v.stones}
              starts={v.starts}
              anchors={myTurn ? anchors : undefined}
              ghost={
                activePiece && check
                  ? { cells: check.cells, legal: check.legal, stone: myStone }
                  : null
              }
              last={v.log.at(-1)?.cells}
            />
          </div>
        </section>

        <aside className="crnst-panel" aria-label="Players and tray">
          {/* Scoreboard */}
          <ul className="crnst-players" aria-label="Players">
            {v.ids.map((id, i) => {
              const p = players.find((x) => x.id === id);
              const stone = v.stones[i]!;
              const isTurn = !v.over && v.turn === id;
              const isOut = v.stuck[id];
              return (
                <li
                  key={id}
                  className={`crnst-player${isTurn ? ' is-turn' : ''}${isOut ? ' is-out' : ''}`}
                >
                  {p && <Token avatar={p.avatar} size={22} away={p.online === false} />}
                  <StoneSwatch stone={stone} />
                  <span className="crnst-player__name">{nameOf(players, id, me)}</span>
                  <strong className="crnst-player__score">{standing(v, id)}</strong>
                </li>
              );
            })}
          </ul>

          {/* Preview action bar (44px tap targets) */}
          <div className="crnst-actions" role="group" aria-label="Piece controls">
            <button
              type="button"
              className="crnst-act"
              disabled={!activePiece || busy}
              aria-label="Rotate piece"
              onClick={rotatePiece}
            >
              <RotateIcon />
              <span>Turn</span>
            </button>
            <button
              type="button"
              className="crnst-act"
              disabled={!activePiece || busy}
              aria-label="Flip piece"
              onClick={flipPiece}
            >
              <FlipIcon />
              <span>Flip</span>
            </button>
            <button
              type="button"
              className={`crnst-act crnst-act--place${myTurn && check?.legal ? ' is-ready' : ''}`}
              disabled={!myTurn || !check?.legal || busy}
              onClick={() => void confirmPlace()}
            >
              Place
            </button>
            <button
              type="button"
              className="crnst-act crnst-act--clear"
              disabled={!activePiece || busy}
              aria-label="Clear preview"
              onClick={() => setPickedId(null)}
            >
              Clear
            </button>
          </div>

          {/* Size-paged tray (zero scrollbars even at 320x600) */}
          <div className="crnst-tray" aria-label="Your pieces">
            <div className="crnst-tabs" role="tablist" aria-label="Piece size">
              {(
                [
                  ['1-3', '1 to 3'],
                  ['4', '4 squares'],
                  ['5', '5 squares'],
                ] as const
              ).map(([key, label]) => {
                const left = PAGE_PIECES[key].filter((id) => remSet.has(id)).length;
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={page === key}
                    className={`crnst-tab${page === key ? ' is-active' : ''}`}
                    onClick={() => setPage(key)}
                  >
                    {label} <small>({left})</small>
                  </button>
                );
              })}
            </div>
            <div
              className={`crnst-pieces crnst-pieces--${page}`}
              data-page={page}
              role="group"
              aria-label={`Pieces of size ${page}`}
            >
              {pageIds.map((pid) => {
                const used = !remSet.has(pid);
                const selected = activePiece === pid;
                return (
                  <button
                    key={pid}
                    type="button"
                    className={`crnst-piece${selected ? ' is-picked' : ''}${used ? ' is-used' : ''}`}
                    disabled={used || busy}
                    aria-pressed={selected}
                    aria-label={`${PIECE_BY_ID[pid]!.name} (${PIECE_BY_ID[pid]!.size} ${PIECE_BY_ID[pid]!.size === 1 ? 'square' : 'squares'})${used ? ', placed' : ''}`}
                    onClick={() => selectPiece(pid)}
                  >
                    <PieceGlyph pieceId={pid} stone={myStone} />
                  </button>
                );
              })}
            </div>
          </div>
        </aside>
      </div>

      <EndMoment v={v} players={players} me={me} />
    </div>
  );
};

export const TvScreen: GameUi['TvScreen'] = ({ tableView, ...props }) => {
  const v = tableView as Blocks4View;
  const players = props.players as ScreenPlayer[];

  return (
    <div className="crnst crnst-tv">
      <div className="crnst-tv__board">
        <MarbleBoard
          size={v.size}
          board={v.board}
          stones={v.stones}
          starts={v.starts}
          last={v.log.at(-1)?.cells}
        />
      </div>
      <aside className="crnst-tv__side">
        <h2>Cornerstones</h2>
        <p className="crnst-tv__status">
          {v.over ? 'Floor complete' : `${nameOf(players, v.turn)} to place`}
        </p>
        <ul className="crnst-tv__scores">
          {v.ids.map((id, i) => {
            const p = players.find((x) => x.id === id);
            const stone = v.stones[i]!;
            return (
              <li
                key={id}
                className={`${v.turn === id && !v.over ? 'is-turn' : ''}${v.stuck[id] ? ' is-out' : ''}`}
              >
                {p && <Token avatar={p.avatar} size={46} />}
                <StoneSwatch stone={stone} />
                <span className="crnst-tv__name">
                  {nameOf(players, id)}
                  <small>{stoneInfo(stone).name}</small>
                </span>
                <strong>{standing(v, id)}</strong>
              </li>
            );
          })}
        </ul>
      </aside>
      <EndMoment v={v} players={players} tv />
    </div>
  );
};

export const WatchScreen: NonNullable<GameUi['WatchScreen']> = ({ tableView, players }) => {
  const v = tableView as Blocks4View;
  const ps = players as ScreenPlayer[];
  return (
    <div className="crnst crnst-watch">
      <header className="crnst-head">
        <span className="crnst-head__status">
          {v.over ? 'Floor complete.' : `${nameOf(ps, v.turn)} to place.`}
        </span>
      </header>
      <div className="crnst-stage">
        <div className="crnst-board-wrap">
          <MarbleBoard
            size={v.size}
            board={v.board}
            stones={v.stones}
            starts={v.starts}
            last={v.log.at(-1)?.cells}
          />
        </div>
      </div>
      <ul className="crnst-players crnst-players--watch">
        {v.ids.map((id, i) => {
          const p = ps.find((x) => x.id === id);
          return (
            <li key={id} className={`crnst-player${v.turn === id && !v.over ? ' is-turn' : ''}`}>
              {p && <Token avatar={p.avatar} size={22} />}
              <StoneSwatch stone={v.stones[i]!} />
              <span className="crnst-player__name">{nameOf(ps, id)}</span>
              <strong className="crnst-player__score">{standing(v, id)}</strong>
            </li>
          );
        })}
      </ul>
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
  const order = [...rv.ids].sort((a, b) => (rv.scores[b] ?? 0) - (rv.scores[a] ?? 0));
  return (
    <div className={`crnst crnst-reveal${tv ? ' crnst-reveal--tv' : ''}`}>
      <div className="crnst-reveal__board">
        <MarbleBoard size={rv.size} board={rv.board} stones={rv.stones} />
      </div>
      <ul className="crnst-reveal__list">
        {order.map((id) => {
          const p = players.find((x) => x.id === id);
          const seat = rv.ids.indexOf(id);
          return (
            <li key={id}>
              {p && <Token avatar={p.avatar} size={tv ? 42 : 26} />}
              <StoneSwatch stone={rv.stones[seat]!} />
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
