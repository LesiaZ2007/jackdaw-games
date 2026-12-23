'use client';

import { useEffect, useState } from 'react';
import { Token, type ScreenPlayer } from '@jackdaw/ui';
import { boardCells, GOAL, JUMPS, squareCenter, type Jump } from '../board';
import type { SnakesMove } from '../rules';

const CELL = 100;
const CELLS = boardCells();

/** Normalized anchor offsets within the cropped webp sprites. */
const COBRA_RATIO = 202 / 1176;
const COBRA_HEAD_Y = 31 / 1176;
const COBRA_TAIL_Y = 1173 / 1176;
const COBRA_ANCHOR_X = 93 / 202;

const LADDER_RATIO = 241 / 1189;
const LADDER_TOP_Y = 13 / 1189;
const LADDER_FOOT_Y = 1174 / 1189;
const LADDER_ANCHOR_X = 120 / 241;

function pathTransform(j: Jump) {
  const high = j.kind === 'snake' ? j.from : j.to;
  const low = j.kind === 'snake' ? j.to : j.from;
  const a = squareCenter(high);
  const b = squareCenter(low);
  const ax = a.x * CELL;
  const ay = a.y * CELL;
  const bx = b.x * CELL;
  const by = b.y * CELL;
  const dx = bx - ax;
  const dy = by - ay;
  const dist = Math.hypot(dx, dy);
  const deg = (Math.atan2(dy, dx) * 180) / Math.PI - 90;
  const span = j.kind === 'snake' ? COBRA_TAIL_Y - COBRA_HEAD_Y : LADDER_FOOT_Y - LADDER_TOP_Y;
  const h = dist / span;
  const rawW = h * (j.kind === 'snake' ? COBRA_RATIO : LADDER_RATIO);
  const w = Math.min(72, rawW);
  const anchorX = (j.kind === 'snake' ? COBRA_ANCHOR_X : LADDER_ANCHOR_X) * w;
  const anchorY = (j.kind === 'snake' ? COBRA_HEAD_Y : LADDER_TOP_Y) * h;
  return {
    href: j.kind === 'snake' ? '/games/snakes/cobra.webp' : '/games/snakes/ladder.webp',
    x: -anchorX,
    y: -anchorY,
    w,
    h,
    transform: `translate(${ax.toFixed(1)} ${ay.toFixed(1)}) rotate(${deg.toFixed(2)})`,
  };
}

const JUMP_ART = JUMPS.map((j) => ({ j, ...pathTransform(j) }));

/** Lotus medallion drawn inside square 100 (the summit). */
function SummitLotus() {
  return (
    <svg className="snkpt-lotus" viewBox="0 0 60 60" aria-hidden="true">
      <g fill="none" stroke="var(--snkpt-accent)" strokeWidth="2">
        <path
          d="M30 8C36 18 36 28 30 34C24 28 24 18 30 8Z"
          fill="var(--snkpt-accent)"
          opacity="0.26"
        />
        <path
          d="M30 34C38 22 48 20 52 28C46 34 38 36 30 34Z"
          fill="var(--snkpt-accent)"
          opacity="0.2"
        />
        <path
          d="M30 34C22 22 12 20 8 28C14 34 22 36 30 34Z"
          fill="var(--snkpt-accent)"
          opacity="0.2"
        />
        <path d="M12 40H48M16 45H44M22 50H38" strokeWidth="1.8" opacity="0.7" />
        <circle cx="30" cy="24" r="3" fill="var(--snkpt-accent)" />
      </g>
    </svg>
  );
}

/** Faint painted flower sprig for alternate squares. */
function Sprig() {
  return (
    <svg className="snkpt-sprig" viewBox="0 0 40 40" aria-hidden="true">
      <g fill="var(--snkpt-mark)" opacity="0.09">
        <circle cx="24" cy="22" r="2.2" />
        <circle cx="24" cy="17.5" r="1.9" />
        <circle cx="28.3" cy="21" r="1.9" />
        <circle cx="19.7" cy="21" r="1.9" />
        <circle cx="26.6" cy="25.8" r="1.9" />
        <circle cx="21.4" cy="25.8" r="1.9" />
      </g>
    </svg>
  );
}

/** Animates the most recent move square by square, then along the ladder or snake path. */
function useAnimatedPositions(
  target: Record<string, number>,
  lastMove: SnakesMove | null,
): { shown: Record<string, number>; traveling: Jump | null } {
  const [anim, setAnim] = useState<{
    seq: number;
    pos: Record<string, number>;
    traveling: Jump | null;
  } | null>(null);

  // A move that was already made when this screen opened isn't walked again.
  const [opened] = useState(lastMove?.seq);

  useEffect(() => {
    if (!lastMove || lastMove.seq === opened) return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const timers: ReturnType<typeof setTimeout>[] = [];
    const base = { ...target, [lastMove.playerId]: lastMove.from };
    timers.push(setTimeout(() => setAnim({ seq: lastMove.seq, pos: base, traveling: null }), 0));

    lastMove.walk.forEach((sq, idx) => {
      timers.push(
        setTimeout(
          () => {
            setAnim((prev) => ({
              seq: lastMove.seq,
              pos: { ...(prev?.seq === lastMove.seq ? prev.pos : base), [lastMove.playerId]: sq },
              traveling: null,
            }));
          },
          (idx + 1) * 145,
        ),
      );
    });

    const walkEnd = (lastMove.walk.length + 1) * 145;
    if (lastMove.jump) {
      const jump = lastMove.jump;
      timers.push(
        setTimeout(() => {
          setAnim((prev) => ({
            seq: lastMove.seq,
            pos: prev?.seq === lastMove.seq ? prev.pos : base,
            traveling: jump,
          }));
        }, walkEnd),
      );
      timers.push(setTimeout(() => setAnim(null), walkEnd + 240));
    } else {
      timers.push(setTimeout(() => setAnim(null), walkEnd));
    }

    return () => {
      for (const t of timers) clearTimeout(t);
    };
    // Only restart animation when a new move sequence number arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastMove?.seq]);

  if (anim && lastMove && anim.seq === lastMove.seq) {
    return { shown: anim.pos, traveling: anim.traveling };
  }
  return { shown: target, traveling: lastMove?.jump ?? null };
}

/** Fan-out offsets inside a square so every sharing animal Token remains clearly visible. */
function shareOffset(idx: number, count: number): { dx: number; dy: number; sizePct: number } {
  if (count <= 1) return { dx: 0, dy: 8, sizePct: 5.8 };
  if (count === 2) return { dx: idx === 0 ? -18 : 18, dy: 10, sizePct: 4.8 };
  if (count === 3) {
    const pos = [
      [-18, 20],
      [18, 20],
      [0, -10],
    ][idx]!;
    return { dx: pos[0]!, dy: pos[1]!, sizePct: 4.4 };
  }
  if (count <= 4) {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    return { dx: col === 0 ? -19 : 19, dy: row === 0 ? -8 : 22, sizePct: 4.1 };
  }
  const col = idx % 4;
  const row = Math.floor(idx / 4);
  return { dx: -27 + col * 18, dy: row === 0 ? -8 : 22, sizePct: 3.3 };
}

export function Board({
  players,
  roster,
  positions,
  lastMove,
  turn,
  route,
  label = 'Snakes and Ladders board, squares 1 to 100',
}: {
  players: readonly string[];
  roster: ScreenPlayer[];
  positions: Record<string, number>;
  lastMove: SnakesMove | null;
  turn?: string | null;
  route?: readonly number[];
  label?: string;
}) {
  const { shown, traveling } = useAnimatedPositions(positions, lastMove);
  const byId = new Map(roster.map((p) => [p.id, p]));

  const bySquare = new Map<number, string[]>();
  for (const id of players) {
    const sq = shown[id] ?? 0;
    if (sq < 1 || sq > GOAL) continue;
    const list = bySquare.get(sq) ?? [];
    list.push(id);
    bySquare.set(sq, list);
  }

  const routePath =
    route && route.length > 1
      ? route
          .filter((sq) => sq >= 1 && sq <= GOAL)
          .map((sq, i) => {
            const c = squareCenter(sq);
            return `${i === 0 ? 'M' : 'L'}${(c.x * CELL).toFixed(1)} ${(c.y * CELL).toFixed(1)}`;
          })
          .join(' ')
      : null;

  return (
    <div className="snkpt-frame">
      <span className="snkpt-corner snkpt-corner--tl" aria-hidden="true" />
      <span className="snkpt-corner snkpt-corner--tr" aria-hidden="true" />
      <span className="snkpt-corner snkpt-corner--bl" aria-hidden="true" />
      <span className="snkpt-corner snkpt-corner--br" aria-hidden="true" />

      <div className="snkpt-board" role="region" aria-label={label}>
        {/* Layer 0: ruled painted squares + faint sprigs + lotus medallion on 100 */}
        <div className="snkpt-grid" aria-hidden="true">
          {CELLS.map((sq, i) => {
            const row = Math.floor(i / 10);
            const col = i % 10;
            const alt = (row + col) % 2 === 1;
            const jump = JUMPS.find((j) => j.from === sq);
            return (
              <div
                key={sq}
                className={`snkpt-sq${alt ? ' is-alt' : ''}${sq === GOAL ? ' is-goal' : ''}${jump ? ` is-${jump.kind}` : ''}`}
              >
                {sq === GOAL ? <SummitLotus /> : alt && !jump ? <Sprig /> : null}
              </div>
            );
          })}
        </div>

        {/* Layer 1: weathered bamboo ladders and muted cobras */}
        <svg className="snkpt-paths" viewBox="0 0 1000 1000" aria-hidden="true">
          {routePath && (
            <path
              d={routePath}
              fill="none"
              stroke="var(--snkpt-accent)"
              strokeWidth="12"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="18 14"
              opacity="0.72"
            />
          )}
          {JUMP_ART.map(({ j, href, x, y, w, h, transform }) => {
            const isActive = traveling?.from === j.from || lastMove?.jump?.from === j.from;
            return (
              <g
                key={j.from}
                transform={transform}
                className={`snkpt-path${isActive ? ' is-active' : ''}`}
              >
                <image href={href} x={x} y={y} width={w} height={h} preserveAspectRatio="none" />
              </g>
            );
          })}
        </svg>

        {/* Layer 2: square numbers (always upper-left on a small backing patch above art) */}
        <div className="snkpt-nums" aria-hidden="true">
          {CELLS.map((sq, i) => {
            const row = Math.floor(i / 10);
            const col = i % 10;
            const alt = (row + col) % 2 === 1;
            const jump = JUMPS.find((j) => j.from === sq);
            return (
              <div
                key={sq}
                className={`snkpt-numcell${alt ? ' is-alt' : ''}${sq === GOAL ? ' is-goal' : ''}${jump ? ` is-${jump.kind}` : ''}`}
              >
                <span className="snkpt-sq__num">{sq}</span>
                {jump && <span className="snkpt-sq__moral">{jump.label}</span>}
              </div>
            );
          })}
        </div>

        {/* Layer 3: animal Tokens fanned out so everyone sharing a square stays visible */}
        <div className="snkpt-tokens" role="list" aria-label="Player positions">
          {players.map((id) => {
            const p = byId.get(id);
            const sq = shown[id] ?? 0;
            if (sq < 1 || sq > GOAL) {
              return (
                <span key={id} role="listitem" className="snkpt-sr">
                  {p?.name ?? 'Player'} waiting to enter square 1
                </span>
              );
            }
            const group = bySquare.get(sq) ?? [id];
            const idx = group.indexOf(id);
            const off = shareOffset(idx, group.length);
            const c = squareCenter(sq);
            const left = ((c.x * CELL + off.dx) / 1000) * 100;
            const top = ((c.y * CELL + off.dy) / 1000) * 100;
            return (
              <div
                key={id}
                role="listitem"
                aria-label={`${p?.name ?? 'Player'} on square ${sq}`}
                className={`snkpt-piece${turn === id ? ' is-turn' : ''}`}
                style={{
                  left: `${left}%`,
                  top: `${top}%`,
                  width: `${off.sizePct}%`,
                  height: `${off.sizePct}%`,
                }}
              >
                {p && <Token avatar={p.avatar} away={p.online === false} />}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
