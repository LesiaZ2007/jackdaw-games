'use client';

import { useState, type CSSProperties, type ReactNode } from 'react';
import { SolidBoard, Switches, useFlat } from '@jackdaw/boards/solid';
import { Token, usePrefersReducedMotion, useTheme, type ScreenPlayer } from '@jackdaw/ui';
import { HOLES, reachableMoves } from '../board';
import type { StarsTableView } from '../rules';
import { GAP, LONG, WIDE, openStar, spot } from './scene';
import { StarBoard } from './star-board';
import { StoneBadge, stoneOf } from './stones';
import { turned } from './turn';

type Table = Pick<
  StarsTableView,
  'players' | 'board' | 'homePoints' | 'targetPoints' | 'inHome' | 'lastMove' | 'winners'
> & { turn?: string | null; round?: number };

/** Holes are half a gap round, and their rows a little closer than that. */
const SPOTS = HOLES.map((h) => ({ ...spot(h.index), r: GAP / 2, d: GAP * 0.433 }));

/**
 * The star with everyone beside the point they started from, filling whatever it's put in.
 * Whoever's looking has their own point nearest.
 */
export function Star({
  t,
  players,
  me,
  size = 'hand',
  selected = null,
  staged = null,
  onTap,
  replay = false,
  children,
}: {
  t: Table;
  players: ScreenPlayer[];
  me?: string;
  size?: 'hand' | 'tv';
  selected?: number | null;
  staged?: number | null;
  /** A hole was tapped, or a stone dragged from one to another. */
  onTap?: (hole: number, from?: number) => void;
  /** Play the last move out as it first appears (the results). */
  replay?: boolean;
  /** What's said and pressed: laid over the floor beside the star. */
  children?: ReactNode;
}) {
  const calm = usePrefersReducedMotion(),
    flat = useFlat('stars'),
    look = useTheme(),
    [fails, failed] = useState(0),
    [ground, setGround] = useState<HTMLElement | null>(null);
  const canTurn = !calm && fails < 3,
    solid = canTurn && flat === false;

  const seat = me === undefined ? -1 : t.players.indexOf(me),
    v = turned(t, t.homePoints[seat] ?? 0),
    shown = (i: number | null) => (i === null ? undefined : HOLES.findIndex((_, n) => v.real(n) === i)); // prettier-ignore
  const pick = shown(selected),
    to = shown(staged),
    ways = pick === undefined ? new Map<number, number[]>() : reachableMoves(v.board, pick);
  const byId = new Map(players.map((p) => [p.id, p])),
    names = Object.fromEntries(players.map((p) => [p.id, p.name])),
    who = (s: number) => names[t.players[s]!] ?? stoneOf(s).name;
  const live = (i: number) => !!onTap && (v.board[i] === seat || ways.has(i));

  // The results open on the board as it was, then the last move is made.
  const last = v.lastMove,
    [begun, begin] = useState(!replay || !last);
  const board = begun
    ? v.board
    : v.board.map((s, i) => (i === last!.to ? -1 : i === last!.from ? last!.seat : s));
  const owner = (point: number) => {
    const goal = v.targetPoints.indexOf(point);
    return goal >= 0 ? goal : v.homePoints.indexOf(point);
  };
  const label = (i: number) => {
    const s = board[i]!,
      { point } = HOLES[i]!,
      goal = v.targetPoints.indexOf(point),
      home = v.homePoints.indexOf(point);
    return (
      `Hole ${i + 1}` +
      (goal >= 0 ? `, ${who(goal)}’s goal` : home >= 0 ? `, ${who(home)}’s start` : '') +
      `: ${s >= 0 ? who(s) + '’s stone' : 'empty'}` +
      (ways.has(i) ? ', reachable' : '') +
      (i === to ? ', chosen' : '')
    );
  };
  return (
    <div
      className="strmq-star"
      data-look={look}
      data-size={size}
      style={{ '--wide': WIDE * 2, '--long': LONG * 2 } as CSSProperties}
    >
      {solid && <div className="solid-ground" ref={setGround} aria-hidden="true" />}
      <div className="strmq-top">
        {children}
        {flat !== null && !replay && <Switches game="stars" flat={!solid} canTurn={canTurn} />}
      </div>
      <div className="strmq-stage">
        <div className="strmq-board">
          {solid ? (
            <SolidBoard
              key={fails}
              ground={ground}
              open={openStar}
              half={WIDE * GAP}
              deep={LONG * GAP}
              input={{
                board,
                path: begun ? (last?.path ?? []) : [],
                owners: [0, 1, 2, 3, 4, 5].map(owner),
                pick,
                reach: [...ways.keys()],
                to,
                way: to === undefined ? [] : (ways.get(to) ?? []),
                won: begun ? t.winners.map((id) => t.players.indexOf(id)) : [],
                revision: (t.round ?? 0) * 10_000 + (last?.seq ?? 0) + (begun ? 0 : -1),
                dark: look === 'dark',
                flip: false,
              }}
              spots={SPOTS.map((s, i) => ({ ...s, label: label(i) }))}
              last={last?.to}
              live={onTap && live}
              tap={
                onTap &&
                ((i, from) => onTap(v.real(i), from === undefined ? undefined : v.real(from)))
              }
              onFail={() => failed((n) => n + 1)}
            >
              {!begun && <Begin go={() => begin(true)} />}
            </SolidBoard>
          ) : flat === null ? null : (
            <StarBoard
              board={v.board}
              owners={[0, 1, 2, 3, 4, 5].map(owner)}
              ways={ways}
              selected={pick}
              staged={to}
              lastMove={last}
              replay={replay}
              live={live}
              label={label}
              onHoleTap={onTap && ((i) => onTap(v.real(i)))}
            />
          )}
        </div>
        <ol className="strmq-seats" aria-label="Players">
          {t.players.map((id, s) => {
            const p = byId.get(id);
            return (
              <li
                key={id}
                className="strmq-seat"
                data-at={v.homePoints[s]}
                data-turn={t.turn === id || t.winners.includes(id)}
              >
                {p && (
                  <Token
                    avatar={p.avatar}
                    size={size === 'tv' ? 52 : 26}
                    away={p.online === false}
                  />
                )}
                <b>{id === me ? 'You' : who(s)}</b>
                <span>
                  <StoneBadge seat={s} size={size === 'tv' ? 30 : 18} />
                  {t.inHome[id] ?? 0} of 10<i> home</i>
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

/** Makes the results' last move once the star has been seen. */
function Begin({ go }: { go: () => void }) {
  return (
    <i
      className="strmq-begin"
      ref={(el) => {
        if (!el) return;
        const watch = new IntersectionObserver(([e]) => {
          if (e!.isIntersecting) go();
        });
        const wait = setTimeout(() => watch.observe(el), 700);
        return () => {
          clearTimeout(wait);
          watch.disconnect();
        };
      }}
    />
  );
}
