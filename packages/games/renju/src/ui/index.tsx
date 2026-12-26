'use client';

import { useRef, useState, type CSSProperties } from 'react';
import { Grid, Table, active, screens, type Screen } from '@jackdaw/boards/ui';
import { seat } from '@jackdaw/boards';
import { SolidBoard, Switches, crossing, useFlat } from '@jackdaw/boards/solid';
import { usePrefersReducedMotion, useTheme, type GameUi } from '@jackdaw/ui';
import {
  LETTERS,
  SIZE,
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
import { Dragon, flight } from './dragon';
import { Inlay, Pearl } from './pearls';
import { PearlStage } from './scene';
import './renju.css';

const open = (canvas: HTMLCanvasElement, onView: () => void) => new PearlStage(canvas, onView);

/** How a pearl a square or two away moves when another lands: pushed off, then back. */
function nudge(i: number, to: number | undefined) {
  if (to === undefined || i === to) return null;
  const x = colOf(i) - colOf(to);
  const y = rowOf(i) - rowOf(to);
  const far = Math.hypot(x, y);
  if (far > 2.3) return null;
  return {
    '--nx': `${Math.round((x / far) * (16 / far))}%`,
    '--ny': `${Math.round((y / far) * (16 / far))}%`,
    '--wait': `${Math.round(200 + far * 34)}ms`,
  } as CSSProperties;
}

function Game(screen: Screen<Renju>) {
  const { tableView: t, sendAction: send, me } = screen;
  const p = t.p;
  const gridRef = useRef<HTMLDivElement | null>(null);

  const [ghost, setGhost] = useState<number | undefined>();
  const [shake, setShake] = useState(0);
  const [seen, setSeen] = useState(t.ply);
  if (seen !== t.ply) {
    setSeen(t.ply);
    setGhost(undefined);
  }

  const mine = active(screen);
  // The board in 3D, unless this device chose the flat one, asked for less, or can't draw it.
  const calm = usePrefersReducedMotion();
  const flat = useFlat('renju');
  const dark = useTheme() === 'dark';
  const [fails, failed] = useState(0);
  const [ground, setGround] = useState<HTMLElement | null>(null);
  const canTurn = !calm && fails < 3;
  const solid = canTurn && flat === false;
  const over = !!t.pauseUntil || !!screen.result;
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

  const way = t.pauseUntil && p.winLine && p.winLine.length > 4 ? flight(p.winLine) : null;
  const strung = way?.line ?? p.threats.flat();

  const s0Color = seatColor(p, 1);
  const s1Color = seatColor(p, -1);
  const [blackCount, whiteCount] = p.counts;

  const label = (i: number) =>
    p.cells[i] === 1
      ? 'black'
      : p.cells[i] === -1
        ? 'white'
        : showFouls && forbiddenSet.has(i)
          ? 'forbidden'
          : 'empty';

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
      art={solid && <div className="solid-ground" ref={setGround} aria-hidden="true" />}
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
          {!screen.result && flat !== null && (
            <Switches game="renju" flat={!solid} canTurn={canTurn} />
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
        className="rnj-tray"
        data-outcome={outcome}
        data-won={!!way}
        data-still={!!screen.result}
        ref={(el) => {
          gridRef.current = el?.querySelector<HTMLDivElement>('.jdduel-grid, .solid-sheet') ?? null;
        }}
      >
        {solid ? (
          <SolidBoard
            key={fails}
            ground={ground}
            open={open}
            input={{
              cells: p.cells,
              turn: turnC ?? 1,
              last: p.last?.to,
              pick: mine && turnC !== null ? ghost : undefined,
              barred: isFoulGhost || isOpeningBlocked,
              shake,
              fouls: over || !showFouls ? [] : p.forbidden,
              cords: way ? [way.line] : over ? [] : p.threats,
              faded: way ? p.cells.flatMap((v, i) => (v && !way.line.includes(i) ? [i] : [])) : [],
              lit: way,
              won: [],
              revision:
                t.ply +
                1000 * (t.rounds.length - (over && t.rounds.length ? 1 : 0)) +
                (over ? 0.5 : 0),
              over,
              dark,
              flip: false,
            }}
            spots={p.cells.map((_, i) => ({
              ...crossing(i, SIZE),
              r: 4 / SIZE,
              label: `${point(i)} ${label(i)}`,
            }))}
            last={p.last?.to}
            tap={mine && turnC !== null ? tap : undefined}
            loupe={mine && turnC !== null ? lens : undefined}
            onFail={() => failed((n) => n + 1)}
          />
        ) : flat === null ? null : (
          <Grid
            w={SIZE}
            p={p}
            revision={p.moves}
            selected={mine ? ghost : undefined}
            letters={LETTERS}
            art={
              <Inlay
                threats={t.pauseUntil ? [] : p.threats}
                won={way?.line}
                litAt={screen.result ? [] : (way?.litAt ?? [])}
              />
            }
            tap={mine && turnC !== null ? tap : undefined}
            loupe={mine && turnC !== null ? lens : undefined}
            label={label}
            paint={({ i, v, moving, selected }) => {
              if (v === 1 || v === -1) {
                const push = nudge(i, p.last?.to);
                const order = strung.indexOf(i);
                return (
                  <span
                    key={push ? p.moves : 'still'}
                    className="rnj-slot"
                    data-drop={moving || undefined}
                    data-nudge={!!push || undefined}
                    data-strung={order >= 0 || undefined}
                    style={
                      order >= 0
                        ? ({ ...push, '--k': order % 5 } as CSSProperties)
                        : (push ?? undefined)
                    }
                  >
                    <i className="rnj-shadow" />
                    <i className="rnj-ring" />
                    <span className="rnj-ball">
                      <Pearl v={v} tint={i} />
                    </span>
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
        )}
        {way && !screen.result && <Dragon gridRef={gridRef} way={way} />}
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
      'Connect five pearls on a red lacquer tray, and the dragon comes for them. Black moves first under the three forbidden rules, while White plays freely.',
    pictures: [
      {
        src: '/games/renju/phone.webp',
        alt: 'Renju on a phone: black and white pearls on a red lacquer tray, laid on dragon silk.',
      },
      {
        src: '/games/renju/desktop.webp',
        alt: 'Renju on a laptop: black and white pearls on a red lacquer tray, laid on dragon silk.',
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
      'Traditional Renju rules. The tray is cut from The Peach Blossom Spring, a 14th-century lacquer screen inlaid with mother-of-pearl. The cloth, and the dragon that flies off it, are from Dragons Chasing Flaming Pearls, a silk tapestry from the 13th century or earlier. Both are in the Cleveland Museum of Art, CC0.',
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
