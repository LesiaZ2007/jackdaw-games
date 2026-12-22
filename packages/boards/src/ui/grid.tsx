'use client';
import { useRef, useState, type PointerEvent, type ReactNode, type CSSProperties } from 'react';
import { coord, type Board } from '../index';

interface Grip {
  id: number;
  from: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  over: number;
}
export interface Cell {
  i: number;
  v: number;
  moving: boolean;
  selected: boolean;
}
export function Grid({
  p,
  w,
  h = w,
  flip = false,
  selected,
  paint,
  art,
  dragPiece,
  tap,
  label,
  letters,
  loupe,
  revision,
  companion,
}: {
  p: Board;
  w: number;
  h?: number;
  flip?: boolean;
  selected?: number;
  paint: (cell: Cell) => ReactNode;
  art?: ReactNode;
  dragPiece?: (from: number) => ReactNode;
  tap?: (to: number, from?: number) => void;
  label?: (i: number) => string;
  letters?: string;
  loupe?: (i: number) => ReactNode;
  revision: number;
  companion?: { from: number; to: number };
}) {
  const [drag, set] = useState<Grip | null>(null),
    [seen, setSeen] = useState(revision),
    [animate, motion] = useState(false);
  if (revision !== seen) {
    setSeen(revision);
    motion(revision > seen);
    set(null);
  }
  const board = useRef<HTMLDivElement>(null);
  const map = (i: number) => (flip ? p.cells.length - 1 - i : i);
  function at(e: PointerEvent) {
    const r = board.current!.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) * w) / r.width),
      y = Math.floor(((e.clientY - r.top) * h) / r.height);
    return x >= 0 && x < w && y >= 0 && y < h ? map(y * w + x) : -1;
  }
  const last = p.last;
  const x = (i: number) => map(i) % w,
    y = (i: number) => Math.floor(map(i) / w);
  const lens = drag?.over ?? selected;
  const grip = drag && Math.hypot(drag.dx, drag.dy) > 5;
  return (
    <div className="jdduel-frame" style={{ '--cols': w, '--rows': h } as CSSProperties}>
      <div
        className="jdduel-grid"
        role="group"
        aria-label="Board"
        ref={board}
        onPointerDown={(e) => {
          if (!tap || !e.isPrimary || e.button !== 0) return;
          const from = at(e);
          if (from < 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          set({ id: e.pointerId, from, x: e.clientX, y: e.clientY, dx: 0, dy: 0, over: from });
        }}
        onPointerMove={(e) => {
          if (drag?.id === e.pointerId)
            set({ ...drag, over: at(e), dx: e.clientX - drag.x, dy: e.clientY - drag.y });
        }}
        onPointerCancel={() => set(null)}
        onLostPointerCapture={() => set(null)}
        onPointerUp={(e) => {
          if (!drag || drag.id !== e.pointerId) return;
          const i = at(e);
          set(null);
          if (i >= 0) tap?.(i, i !== drag.from ? drag.from : undefined);
        }}
      >
        {art}
        {p.cells.map((_, k) => {
          const i = map(k),
            v = p.cells[i]!,
            target = i === last?.to,
            from = i === companion?.to ? companion.from : last?.from;
          const moving = animate && (target || i === companion?.to);
          const props = {
            '--dx': from === undefined ? '0%' : (x(from) - x(i)) * 100 + '%',
            '--dy': from === undefined ? '-75%' : (y(from) - y(i)) * 100 + '%',
            '--fall': -(y(i) + 1) * 100 + '%',
          } as CSSProperties;
          const square = coord(i, w, h, letters);
          return (
            <button
              key={i}
              className="jdduel-cell"
              style={props}
              aria-label={square + ' ' + (label?.(i) ?? '')}
              tabIndex={tap && k === 0 ? 0 : -1}
              data-trace={target ? 'to' : i === last?.from ? 'from' : undefined}
              data-focus={i === selected || i === drag?.over}
              data-lift={!!grip && drag.from === i && !!dragPiece?.(i)}
              onClick={(e) => {
                if (!e.detail) tap?.(i);
              }}
              onKeyDown={(e) => {
                const d: Record<string, number> = {
                  ArrowUp: -w,
                  ArrowDown: w,
                  ArrowLeft: -1,
                  ArrowRight: 1,
                };
                if (d[e.key]) {
                  e.preventDefault();
                  if (
                    (e.key === 'ArrowLeft' && k % w === 0) ||
                    (e.key === 'ArrowRight' && k % w === w - 1)
                  )
                    return;
                  board.current?.querySelectorAll('button')[k + d[e.key]!]?.focus();
                }
              }}
            >
              {k % w === 0 && <span className="jdduel-rank">{square.slice(1)}</span>}
              {k >= w * (h - 1) && <span className="jdduel-file">{square[0]}</span>}
              <span className={'jdduel-piece' + (moving ? ' jdduel-travel' : '')}>
                {paint({ i, v, moving, selected: i === selected })}
              </span>
            </button>
          );
        })}
        {grip && (
          <span
            className="jdduel-hand"
            style={{
              left: (x(drag.from) * 100) / w + '%',
              top: (y(drag.from) * 100) / h + '%',
              transform: 'translate(' + drag.dx + 'px,' + drag.dy + 'px)',
            }}
          >
            {dragPiece?.(drag.from)}
          </span>
        )}
        {loupe && lens !== undefined && lens >= 0 && (
          <div className="jdduel-lens" style={x(lens) >= w / 2 ? { left: 0 } : { right: 0 }}>
            {loupe(lens)}
          </div>
        )}
      </div>
    </div>
  );
}
