'use client';

import { useCallback, useState, type CSSProperties, type ReactNode } from 'react';
import type { Reaction } from '@jackdaw/engine';
import { PlayerReaction, Token, type ScreenPlayer } from '@jackdaw/ui';
import { sideOf, teamOf, unlogged, type DominoTable, type HandEnd } from '../rules';
import { endCount, lay, pipsOf, type End, type Tile } from '../tiles';
import { snake, type Tip } from './snake';

export const nameOf = (players: ScreenPlayer[], id: string, me?: string): string =>
  id === me ? 'You' : (players.find((p) => p.id === id)?.name ?? 'Someone');
export const listOf = (names: string[]): string =>
  names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

const PIPS: Record<number, number[]> = {
  0: [],
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};
const Half = ({ n }: { n: number }) => (
  <span>
    {PIPS[n]!.map((p) => (
      <i key={p} style={{ gridArea: `${Math.floor(p / 3) + 1} / ${(p % 3) + 1}` }} />
    ))}
  </span>
);
/** A bone tile, the first number on top. */
export const Bone = ({ a, b }: { a: number; b: number }) => (
  <span className="dmcrt-bone" aria-hidden="true">
    <Half n={a} />
    <Half n={b} />
  </span>
);

/** The size of an element, for choosing how wide the line may run. */
function useShape(): [(el: HTMLElement | null) => (() => void) | undefined, number] {
  const [shape, setShape] = useState(1);
  const ref = useCallback((el: HTMLElement | null) => {
    if (!el) return undefined;
    const seen = new ResizeObserver(([e]) => {
      const { width, height } = e!.contentRect;
      if (height) setShape(width / height);
    });
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  return [ref, shape];
}

export function Felt({
  v,
  ghost,
  onEnd,
  children,
}: {
  v: DominoTable;
  /** The tile picked up on this phone, and where it would go. */
  ghost?: { tile: Tile; ends: End[] };
  onEnd?: (end: End) => void;
  children?: ReactNode;
}) {
  const [ref, shape] = useShape();
  const cols = shape > 2.1 ? 26 : shape > 1.45 ? 20 : 14;
  const s = snake(v.line, cols);
  const ghosts = (ghost?.ends ?? []).map((end) => {
    const line = lay(v.line, ghost!.tile, end, '');
    const k = end === 'left' && v.line.length ? 0 : line.length - 1;
    return { end, tile: line[k]!, spot: snake(line, cols).spots[k]!, box: snake(line, cols).box };
  });
  const boxes = [s.box, ...ghosts.map((g) => g.box)];
  const x0 = Math.min(...boxes.map((b) => b.x)),
    x1 = Math.max(...boxes.map((b) => b.x + b.w)),
    y0 = Math.min(...boxes.map((b) => b.y)),
    y1 = Math.max(...boxes.map((b) => b.y + b.h));
  const place = (p: { x: number; y: number }, turn = 0) =>
    ({
      '--x': p.x - (x0 + x1) / 2,
      '--y': p.y - (y0 + y1) / 2,
      '--turn': `${turn}deg`,
    }) as CSSProperties;
  const last = v.note.kind === 'play' ? String([...v.note.tile]) : '';
  const tip = (t: Tip, end: End) => (
    <span
      key={end}
      className="dmcrt-tip"
      style={{ ...place({ x: t.x + t.dx * 0.32, y: t.y }) } as CSSProperties}
      aria-hidden="true"
    />
  );
  return (
    <div className="dmcrt-lid" ref={ref}>
      <div
        className="dmcrt-felt"
        style={{ '--w': x1 - x0 + 1.4, '--h': y1 - y0 + 0.9 } as CSSProperties}
        role="group"
        aria-label={
          v.line.length
            ? `The line: ${v.line.map((t) => `${t.a}-${t.b}`).join(', ')}`
            : 'No tiles down yet'
        }
      >
        {v.line.map((t, i) => {
          const key = String([Math.min(t.a, t.b), Math.max(t.a, t.b)]);
          return (
            <span
              key={key}
              className={`dmcrt-laid${key === last ? ' is-last' : ''}`}
              style={place(s.spots[i]!, s.spots[i]!.turn)}
            >
              <Bone a={t.a} b={t.b} />
            </span>
          );
        })}
        {s.tips && !ghosts.length && !v.pauseUntil && !v.done && (
          <>
            {tip(s.tips.left, 'left')}
            {tip(s.tips.right, 'right')}
          </>
        )}
        {ghosts.map((g) => (
          <button
            key={g.end}
            type="button"
            className="dmcrt-laid is-ghost"
            style={place(g.spot, g.spot.turn)}
            aria-label={`Play ${g.tile.a}-${g.tile.b} at the ${g.end} end`}
            onClick={() => onEnd?.(g.end)}
          >
            <Bone a={g.tile.a} b={g.tile.b} />
          </button>
        ))}
        {!v.line.length && !ghosts.length && <span className="dmcrt-empty" />}
      </div>
      {v.options.rules !== 'block' && (
        <p className="dmcrt-yard">
          <span className="dmcrt-backs" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          {v.yard} left
        </p>
      )}
      {v.options.rules === 'fives' && v.line.length > 0 && (
        <p className="dmcrt-sum">Ends make {endCount(v.line)}</p>
      )}
      {children}
    </div>
  );
}

/** Everyone at the table: tiles still held, and points. Hands lie open once a hand is over. */
export function Crew({
  v,
  players,
  reactions,
  me,
  token,
  open,
}: {
  v: DominoTable;
  players: ScreenPlayer[];
  reactions: Reaction[];
  me?: string;
  token: number;
  open?: HandEnd;
}) {
  const live = !v.pauseUntil && !v.done;
  return (
    <ul
      className={`dmcrt-crew${open ? ' is-open' : ''}`}
      style={{ '--n': v.ids.length } as CSSProperties}
    >
      {v.ids.map((id) => {
        const p = players.find((x) => x.id === id);
        const hand = open?.hands[id];
        const side = sideOf(v, id);
        return (
          <li
            key={id}
            className={`${live && v.turn === id ? 'is-up' : ''}${open?.side === side ? ' is-best' : ''}`}
            data-side={v.options.partners ? side : undefined}
          >
            {p && <Token avatar={p.avatar} size={token} away={p.online === false} />}
            <PlayerReaction reactions={reactions} playerId={id} />
            <span className="dmcrt-who">
              <span>{nameOf(players, id, me)}</span>
              {hand ? (
                <span className="dmcrt-shown" aria-label={`${pipsOf(hand)} pips left`}>
                  {hand.map((t) => (
                    <Bone key={String(t)} a={t[0]} b={t[1]} />
                  ))}
                  <small>{hand.length ? pipsOf(hand) : 'Out'}</small>
                </span>
              ) : (
                <span className="dmcrt-backs" role="img" aria-label={`${v.counts[id]} tiles`}>
                  {v.counts[id]! <= 9 ? (
                    Array.from({ length: v.counts[id]! }, (_, k) => <i key={k} />)
                  ) : (
                    <>
                      <i />
                      <small>× {v.counts[id]}</small>
                    </>
                  )}
                </span>
              )}
            </span>
            <b aria-label={`${v.scores[side]} points`}>{v.scores[side]}</b>
          </li>
        );
      })}
    </ul>
  );
}

/** The score, hand by hand, in columns. */
export function Slate({
  v,
  players,
  me,
}: {
  v: DominoTable;
  players: ScreenPlayer[];
  me?: string;
}) {
  const top = Math.max(...v.scores);
  return (
    <table className="dmcrt-slate">
      <thead>
        <tr>
          <th scope="col">Hand</th>
          {v.scores.map((_, side) => (
            <th scope="col" key={side}>
              {listOf(teamOf(v, side).map((id) => nameOf(players, id, me)))}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {v.log.map((h, i) => (
          <tr key={i}>
            <th scope="row">
              {i + 1}
              {h.blocked && <small> blocked</small>}
            </th>
            {h.scores.map((n, side) => {
              const won = n - (v.log[i - 1]?.scores[side] ?? 0);
              return <td key={side}>{won ? `+${won}` : '·'}</td>;
            })}
          </tr>
        ))}
        {unlogged(v) && (
          <tr>
            <th scope="row">{v.log.length + 1}</th>
            {v.scores.map((n, side) => {
              const won = n - (v.log.at(-1)?.scores[side] ?? 0);
              return <td key={side}>{won ? `+${won}` : '·'}</td>;
            })}
          </tr>
        )}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row">Total</th>
          {v.scores.map((n, side) => (
            <td key={side} className={n === top ? 'is-first' : undefined}>
              {n}
            </td>
          ))}
        </tr>
      </tfoot>
    </table>
  );
}
