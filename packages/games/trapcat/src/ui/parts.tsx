import { useRef, type CSSProperties, type MouseEvent } from 'react';
import type { Reaction } from '@jackdaw/engine';
import { PlayerReaction, Token, type ScreenPlayer } from '@jackdaw/ui';
import { cells, col, edge, neighbors, row, x, y } from '../garden';
import { moves, score, type TrapState } from '../rules';

const BOARD_W = 11.5;
const BOARD_H = 9.86;

const tileVariant = (i: number) => (row(i) * 5 + col(i) * 7 + ((i * 3) % 4)) % 3;

export function nameOf(players: ScreenPlayer[], id: string | null | undefined, me?: string) {
  if (!id) return 'The cat';
  if (id === me) return 'You';
  return players.find((p) => p.id === id)?.name ?? 'Player';
}

export function Players({
  v,
  players,
  me,
  reactions = [],
  tv,
  final,
}: {
  v: TrapState;
  players: ScreenPlayer[];
  me?: string;
  reactions?: Reaction[];
  tv?: boolean;
  final?: boolean;
}) {
  const together = v.options.mode === 'together';
  return (
    <div className="trpgt-crew" data-count={v.ids.length} data-together={together}>
      {v.ids.map((id) => {
        const p = players.find((item) => item.id === id);
        const isCat = v.keeper === id;
        const active = !final && !v.done && v.until === null && v.turn === id;
        return (
          <div key={id} className="trpgt-seat" data-active={active} data-cat={isCat}>
            <div className="trpgt-token">
              {p && <Token avatar={p.avatar} size={tv ? 42 : 24} away={!p.online} />}
              <PlayerReaction reactions={reactions} playerId={id} />
            </div>
            <span className="trpgt-name">{nameOf(players, id, me)}</span>
            {!together && (
              <>
                <span className="trpgt-role">{isCat ? 'Cat' : 'Wall'}</span>
                <b className="trpgt-score">{score(v, id)}</b>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function GardenBoard({
  v,
  staged,
  legal,
  isCatTurn,
  onPick,
}: {
  v: TrapState;
  staged: number | null;
  legal: number[];
  isCatTurn?: boolean;
  onPick?: (at: number) => void;
}) {
  const planeRef = useRef<HTMLDivElement>(null);
  const wallSet = new Set(v.walls);
  const legalSet = new Set(legal);
  const prevCat = v.trail.length >= 2 ? v.trail[v.trail.length - 2]! : v.cat;
  const facingLeft = x(v.cat) < x(prevCat);
  const lastWall = v.walls.length > 24 ? v.walls[v.walls.length - 1] : -1;
  const trailSet = new Set(v.trail.slice(0, -1));
  const activeLegal = !!onPick && legal.length > 0;

  function pickNearest(e: MouseEvent<HTMLDivElement>) {
    if (!activeLegal || !planeRef.current) return;
    const buttons = planeRef.current.querySelectorAll<HTMLButtonElement>(
      'button[data-legal="true"]',
    );
    let best: number | null = null;
    let bestDist = Infinity;
    for (const btn of buttons) {
      const rect = btn.getBoundingClientRect();
      const dx = rect.left + rect.width / 2 - e.clientX;
      const dy = rect.top + rect.height / 2 - e.clientY;
      const d = dx * dx + dy * dy;
      if (d < bestDist) {
        bestDist = d;
        best = Number(btn.dataset.at);
      }
    }
    if (best !== null && legalSet.has(best)) onPick(best);
  }

  return (
    <div className="trpgt-stage">
      <div className="trpgt-tilt">
        <div
          ref={planeRef}
          className="trpgt-board"
          data-interactive={activeLegal}
          role="group"
          aria-label="Garden courtyard grid"
          onClick={activeLegal ? pickNearest : undefined}
        >
          {cells.map((i) => {
            const cx = (x(i) / BOARD_W) * 100;
            const cy = (y(i) / BOARD_H) * 100;
            const isWall = wallSet.has(i);
            const isExit = edge(i);
            const isTrail = trailSet.has(i);
            const isLegal = activeLegal && legalSet.has(i);
            const isStaged = staged === i;
            const isLast = i === lastWall;
            const label = isWall
              ? `Row ${row(i) + 1}, tile ${col(i) + 1}, blocked`
              : i === v.cat
                ? `Row ${row(i) + 1}, tile ${col(i) + 1}, cat`
                : isExit
                  ? `Row ${row(i) + 1}, tile ${col(i) + 1}, exit edge`
                  : `Row ${row(i) + 1}, tile ${col(i) + 1}`;
            const style = {
              '--tc-x': `${cx.toFixed(3)}%`,
              '--tc-y': `${cy.toFixed(3)}%`,
              zIndex: row(i) * 2 + (isWall ? 2 : 1),
            } as CSSProperties;

            const className = 'trpgt-hex';
            const attrs = {
              'data-at': i,
              'data-variant': tileVariant(i),
              'data-wall': isWall,
              'data-here': i === v.cat,
              'data-exit': isExit,
              'data-trail': isTrail && !isWall,
              'data-staged': isStaged,
              'data-last': isLast,
              'data-cat-turn': isCatTurn && isStaged,
              'data-legal': isLegal,
              style,
            };

            if (isLegal) {
              return (
                <button
                  key={i}
                  type="button"
                  className={className}
                  aria-label={`${label}${isStaged ? ', staged' : ''}`}
                  aria-pressed={isStaged}
                  onClick={(e) => {
                    e.stopPropagation();
                    onPick(i);
                  }}
                  {...attrs}
                >
                  <span className="trpgt-hex__slab" aria-hidden="true" />
                  <span className="trpgt-hex__face" aria-hidden="true" />
                  {isTrail && <span className="trpgt-paw" aria-hidden="true" />}
                  {isStaged && <span className="trpgt-mark" aria-hidden="true" />}
                </button>
              );
            }

            return (
              <div key={i} className={className} aria-hidden="true" {...attrs}>
                <span className="trpgt-hex__slab" />
                <span className="trpgt-hex__face" />
                {isWall && <span className="trpgt-stone" />}
                {!isWall && isTrail && <span className="trpgt-paw" />}
              </div>
            );
          })}

          <div
            className="trpgt-cat"
            data-flip={facingLeft}
            style={
              {
                '--tc-x': `${((x(v.cat) / BOARD_W) * 100).toFixed(3)}%`,
                '--tc-y': `${((y(v.cat) / BOARD_H) * 100).toFixed(3)}%`,
                zIndex: row(v.cat) * 2 + 4,
              } as CSSProperties
            }
            aria-hidden="true"
          >
            <span className="trpgt-cat__shadow" />
            <img src="/games/trapcat/cat.webp" alt="" draggable={false} />
          </div>
        </div>
      </div>
    </div>
  );
}

export function RoundLedger({
  v,
  players,
  me,
  tv,
}: {
  v: TrapState;
  players: ScreenPlayer[];
  me?: string;
  tv?: boolean;
}) {
  const together = v.options.mode === 'together';
  const last = v.log.at(-1);
  if (together) {
    return (
      <div className={`trpgt-ledger${tv ? ' is-tv' : ''}`}>
        <div>
          <b>{last ? (last.escaped ? 'Escaped' : 'Trapped') : 'Chase'}</b>
          <span>{last ? `${last.moves} stones` : `${moves(v)} stones`}</span>
        </div>
        <div>
          <b>Steps</b>
          <span>{v.trail.length - 1}</span>
        </div>
      </div>
    );
  }
  return (
    <table className={`trpgt-table${tv ? ' is-tv' : ''}`}>
      <thead>
        <tr>
          <th>Round</th>
          <th>Cat</th>
          <th>Outcome</th>
          <th>Walls</th>
        </tr>
      </thead>
      <tbody>
        {v.log.map((r, i) => (
          <tr key={i} data-escaped={r.escaped}>
            <td>{i + 1}</td>
            <td>{nameOf(players, r.keeper, me)}</td>
            <td>{r.escaped ? 'Escaped' : 'Trapped'}</td>
            <td>{r.moves}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function legalTargets(v: TrapState, isCat: boolean): number[] {
  const wallSet = new Set(v.walls);
  if (isCat) return neighbors[v.cat]!.filter((i) => !wallSet.has(i));
  return cells.filter((i) => i !== v.cat && !wallSet.has(i));
}
