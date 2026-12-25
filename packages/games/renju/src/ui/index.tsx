'use client';

import { useEffect, useRef, useState } from 'react';
import { Grid, Table, active, screens, type Screen } from '@jackdaw/boards/ui';
import { seat } from '@jackdaw/boards';
import type { GameUi } from '@jackdaw/ui';
import {
  LETTERS,
  SIZE,
  STAR_POINTS,
  colOf,
  nextColor,
  openingAllows,
  openingPrompt,
  point,
  rowOf,
  seatColor,
  type Color,
  type Renju,
} from '../board';
import { evalBlackMove, foulShort } from '../fouls';
import { helper } from './helper';
import { Thread } from './thread';
import './renju.css';

function BoardLines() {
  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="rnj-board-svg" aria-hidden="true">
      <g stroke="var(--grid)" strokeWidth="0.036">
        {Array.from({ length: SIZE }, (_, j) => (
          <path key={j} d={`M0.5 ${j + 0.5}H${SIZE - 0.5}M${j + 0.5} 0.5V${SIZE - 0.5}`} />
        ))}
      </g>
      {STAR_POINTS.map((i) => (
        <circle key={i} cx={colOf(i) + 0.5} cy={rowOf(i) + 0.5} r="0.11" fill="var(--grid)" />
      ))}
    </svg>
  );
}

function Pearl({ v }: { v: Color }) {
  const dark = v === 1;
  return (
    <svg viewBox="0 0 50 50" className="rnj-pearl" aria-hidden="true">
      {/* Flat contact shadow ellipse (no blur/glow). */}
      <ellipse cx="26" cy="28" rx="20.5" ry="18.5" fill="var(--shadow)" opacity="0.24" />
      <circle
        cx="25"
        cy="24"
        r="20.5"
        fill={dark ? 'var(--pearl-dark)' : 'var(--pearl-light)'}
        stroke={dark ? 'var(--pearl-dark-rim)' : 'var(--pearl-light-rim)'}
        strokeWidth="2.2"
      />
      {/* Flat crescent luster shape (no CSS gradient). */}
      <circle
        cx="18"
        cy="17"
        r="5.6"
        fill={dark ? 'var(--pearl-dark-shine)' : 'var(--pearl-light-shine)'}
        opacity={dark ? '0.52' : '0.9'}
      />
    </svg>
  );
}

function Game(screen: Screen<Renju>) {
  const { tableView: t, sendAction: send, me } = screen;
  const p = t.p;
  const wrapRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);

  const [ghost, setGhost] = useState<number | undefined>();
  const [shake, setShake] = useState(0);
  const [droppedSeq, setDroppedSeq] = useState(p.moves);
  const [liftedWin, setLiftedWin] = useState(false);
  const [seenPly, setSeenPly] = useState(t.ply);
  const [fresh, setFresh] = useState(false);

  if (seenPly !== t.ply) {
    setSeenPly(t.ply);
    setGhost(undefined);
    if (p.moves === 0 && t.ply === 0) setFresh(true);
    // A move taken back: the next pearl drops again.
    if (p.moves < droppedSeq) setDroppedSeq(p.moves);
  }

  useEffect(() => {
    const host = wrapRef.current;
    if (!host) return;
    gridRef.current = host.querySelector('.jdduel-grid');
    if (gridRef.current && p.winLine && p.winLine.length > 0) {
      gridRef.current.dataset.winColor = String(p.cells[p.winLine[0]!] ?? 1);
    } else if (gridRef.current) {
      delete gridRef.current.dataset.winColor;
    }
  });

  const mine = active(screen);
  const turnC = nextColor(p);
  const showFouls = p.showFouls && p.swapStage === 'play' && turnC === 1;
  const forbiddenSet = new Set(p.forbidden);

  const lastEval =
    ghost !== undefined && turnC === 1 && p.swapStage === 'play'
      ? evalBlackMove(p.cells, ghost)
      : 'legal';
  const foulGhost =
    ghost !== undefined && lastEval !== 'legal' && lastEval !== 'win' ? lastEval : null;
  const isFoulGhost = foulGhost !== null;
  const isOpeningBlocked = ghost !== undefined && turnC !== null && !openingAllows(p, ghost);
  const canPlace =
    ghost !== undefined &&
    turnC !== null &&
    p.cells[ghost] === 0 &&
    !isFoulGhost &&
    !isOpeningBlocked;

  function triggerShake() {
    setShake((n) => n + 1);
  }

  function tap(i: number) {
    if (turnC === null || p.cells[i] !== 0) return;
    const blackFoul = p.swapStage === 'play' && turnC === 1 ? evalBlackMove(p.cells, i) : 'legal';
    const illegalFoul = blackFoul !== 'legal' && blackFoul !== 'win';
    const openBlocked = !openingAllows(p, i);

    if (i === ghost && !illegalFoul && !openBlocked) {
      void send?.({ type: 'move', to: i });
      setGhost(undefined);
    } else {
      setGhost(i);
      if (illegalFoul || openBlocked) triggerShake();
    }
  }

  const lastRound = t.rounds.at(-1);
  const outcome: 'win' | 'loss' | 'draw' | undefined = t.pauseUntil
    ? !lastRound?.winner
      ? 'draw'
      : me && t.ids.includes(me)
        ? t.ids[seat(lastRound.winner)] === me
          ? 'win'
          : 'loss'
        : 'win'
    : undefined;

  const lastColor = p.last !== undefined ? (p.cells[p.last.to] as Color | 0) : 0;
  const hideDropped = !outcome && p.last !== undefined && lastColor !== 0 && droppedSeq < p.moves;
  const winSet = new Set(liftedWin && outcome && outcome !== 'draw' ? (p.winLine ?? []) : []);

  const s0Color = seatColor(p, 1);
  const s1Color = seatColor(p, -1);
  const [blackCount, whiteCount] = p.counts;

  const statusText = foulGhost
    ? `Forbidden: ${foulShort(foulGhost)}`
    : isOpeningBlocked
      ? (openingPrompt(p) ?? 'Outside opening square')
      : (openingPrompt(p) ?? (p.passes ? 'Passed' : undefined));

  const lens = (i: number) => (
    <>
      <div>
        {Array.from({ length: 9 }, (_, k) => {
          const x = colOf(i) + (k % 3) - 1;
          const y = rowOf(i) + Math.floor(k / 3) - 1;
          const ok = x >= 0 && x < SIZE && y >= 0 && y < SIZE;
          const j = y * SIZE + x;
          const v = ok ? (p.cells[j] as Color | 0) : 0;
          const foul = ok && showFouls && forbiddenSet.has(j);
          return (
            <span key={k}>
              {v ? (
                <Pearl v={v} />
              ) : foul ? (
                <span className="rnj-foul">×</span>
              ) : (
                k === 4 && turnC && <Pearl v={turnC} />
              )}
            </span>
          );
        })}
      </div>
      {point(i)}
    </>
  );

  const swapControls =
    mine && (p.swapStage === 'choose1' || p.swapStage === 'choose2') ? (
      <>
        <button onClick={() => send?.({ type: 'agree' })}>Play Black</button>
        <button onClick={() => send?.({ type: 'pass' })}>Play White</button>
      </>
    ) : null;

  return (
    <Table
      screen={screen}
      world="rnj"
      shape={1}
      sides={[
        {
          name: s0Color === 1 ? 'Black' : 'White',
          mark: <Pearl v={s0Color} />,
          score: s0Color === 1 ? blackCount : whiteCount,
        },
        {
          name: s1Color === 1 ? 'Black' : 'White',
          mark: <Pearl v={s1Color} />,
          score: s1Color === 1 ? blackCount : whiteCount,
        },
      ]}
      status={statusText}
      extra={
        <>
          <p className="rnj-terms">
            {p.opening} opening · {p.showFouls ? 'Fouls marked' : 'Fouls not marked'}
          </p>
          {foulGhost && ghost !== undefined && (
            <p className="rnj-foul-note">
              Black cannot play {point(ghost)} ({foulShort(foulGhost)})
            </p>
          )}
          {t.log.length > 0 && (
            <div className="rnj-moves" aria-label="Recent moves">
              {t.log.slice(-8).map((entry, idx) => (
                <span key={`${t.log.length - idx}-${entry}`}>{entry}</span>
              ))}
            </div>
          )}
        </>
      }
      controls={
        swapControls ??
        (mine && (
          <>
            <button disabled={!canPlace} onClick={() => ghost !== undefined && tap(ghost)}>
              Place {ghost !== undefined ? point(ghost) : ''}
            </button>
            {p.swapStage === 'play' && (
              <button onClick={() => send?.({ type: 'pass' })}>Pass</button>
            )}
          </>
        ))
      }
    >
      <div
        ref={wrapRef}
        className="rnj-tray-wrap"
        data-outcome={outcome}
        data-fresh={fresh}
        onAnimationEnd={() => setFresh(false)}
      >
        <Grid
          w={SIZE}
          p={p}
          revision={p.moves}
          selected={mine ? ghost : undefined}
          letters={LETTERS}
          art={<BoardLines />}
          tap={mine && turnC !== null ? tap : undefined}
          loupe={mine && turnC !== null ? lens : undefined}
          label={(i) =>
            p.cells[i] === 1
              ? 'black'
              : p.cells[i] === -1
                ? 'white'
                : showFouls && forbiddenSet.has(i)
                  ? 'forbidden'
                  : 'empty'
          }
          paint={({ i, v, selected }) => {
            if (v === 1 || v === -1) {
              const hidden = (hideDropped && p.last?.to === i) || winSet.has(i);
              return (
                <span className={hidden ? 'rnj-pearl-slot rnj-pearl-hidden' : 'rnj-pearl-slot'}>
                  <Pearl v={v} />
                </span>
              );
            }
            const foul = showFouls && forbiddenSet.has(i);
            if (selected && turnC !== null) {
              return (
                <span
                  key={shake}
                  className="rnj-ghost"
                  data-shake={isFoulGhost || isOpeningBlocked}
                >
                  {foul ? <span className="rnj-foul">×</span> : <Pearl v={turnC} />}
                </span>
              );
            }
            if (foul) {
              return (
                <span className="rnj-foul" aria-hidden="true">
                  ×
                </span>
              );
            }
            return null;
          }}
        />
        <Thread
          gridRef={gridRef}
          lastMove={
            p.last && lastColor !== 0
              ? { to: p.last.to, color: lastColor, seq: p.moves }
              : undefined
          }
          threats={p.threats}
          winLine={p.winLine}
          outcome={outcome}
          seq={p.moves + (outcome ? 1000 : 0)}
          onDropDone={(doneSeq) => setDroppedSeq(doneSeq)}
          onLiftChange={(lifted) => setLiftedWin(lifted)}
        />
      </div>
    </Table>
  );
}

export const renjuUi: GameUi = {
  helper,
  ...screens(Game),
  art: { band: 'vert', field: 'semee', glyph: 'pearls' },
  about: {
    description:
      'Connect five pearls along a mother-of-pearl lacquer tray. Black moves first under the three forbidden rules, while White plays freely.',
    pictures: [
      {
        src: '/games/renju/phone.webp',
        alt: 'Renju on a phone: black and white pearls on a red lacquer tray, with a thread through four in a row.',
      },
      {
        src: '/games/renju/desktop.webp',
        alt: 'Renju on a laptop: black and white pearls on a red lacquer tray over a tapestry of dragons.',
        desktop: true,
      },
    ],
    steps: [
      'Black moves first. Tap an empty crossing once to preview with the magnifier, then tap again or confirm to drop a pearl.',
      'Black wins only with an exact line of five. Overlines (six or more), double-fours, and double-threes are forbidden for Black unless the same move completes an exact five.',
      'White wins with five or more pearls in a row and has no forbidden moves.',
      'Choose Free, Pro, or Swap2 openings in the lobby. Pass twice in a row or fill the board to end in a draw.',
    ],
    credit:
      'Traditional Renju rules. The tray is cut from The Peach Blossom Spring, a 14th-century lacquer screen inlaid with mother-of-pearl. The cloth is Dragons Chasing Flaming Pearls, a silk tapestry from the 13th century or earlier. Both are in the Cleveland Museum of Art, CC0.',
  },
  optionHelp: {
    opening: {
      Free: 'No placement restrictions on the opening moves.',
      Pro: 'Black opens at H8, White plays inside G7–I9, Black plays outside F6–J10.',
      Swap2: 'Seat one places three stones. Seat two chooses a color or adds two more stones.',
    },
    showFouls: 'Marks Black’s forbidden crossings (overline, 4-4, 3-3) on Black’s turn.',
  },
};
