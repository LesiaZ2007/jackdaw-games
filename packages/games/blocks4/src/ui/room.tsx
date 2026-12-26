'use client';

import { useState, type ReactNode } from 'react';
import { SolidBoard, Switches, useFlat } from '@jackdaw/boards/solid';
import { Token, usePrefersReducedMotion, useTheme, type ScreenPlayer } from '@jackdaw/ui';
import type { Coord } from '../pieces';
import type { Blocks4Reveal, Blocks4View, PlacementEntry } from '../rules';
import { PIECE_BY_ID } from '../pieces';
import { MarbleBoard, StoneSwatch, stoneInfo } from './parts';
import { openFloor, type FloorInput, type Pose } from './scene';

export const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

export const nameOf = (players: ScreenPlayer[], id: string, me?: string): string =>
  id === me ? 'You' : (players.find((p) => p.id === id)?.name ?? 'Someone');

/** Squares still to lay while playing; the score once it's settled. */
const standing = (v: Blocks4View, id: string): string => {
  const n = v.scores[id] ?? 0;
  return v.over || n > 0 ? signed(n) : String(-n);
};

/** The players whose score is the best, by seat. */
const best = (ids: readonly string[], scores: Record<string, number>) => {
  const top = Math.max(...ids.map((id) => scores[id] ?? 0));
  return ids.flatMap((id, i) => (scores[id] === top ? [i] : []));
};

export interface Held extends Pose {
  cells: readonly Coord[];
  legal: boolean;
}

/** Whether to show it in 3D, and what to draw that on. */
function useSolid() {
  const calm = usePrefersReducedMotion(),
    flat = useFlat('blocks4'),
    [fails, failed] = useState(0),
    [ground, setGround] = useState<HTMLElement | null>(null);
  const canTurn = !calm && fails < 3,
    solid = canTurn && flat === false;
  return {
    canTurn,
    solid,
    known: flat !== null,
    key: fails,
    ground,
    under: solid && <div className="solid-ground" ref={setGround} aria-hidden="true" />,
    onFail: () => failed((n) => n + 1),
  };
}

type FloorProps = Pick<Blocks4Reveal, 'ids' | 'size' | 'board' | 'stones' | 'scores'> & {
  starts?: readonly Coord[];
  seq?: number;
  seat?: number;
  anchors?: readonly Coord[];
  held?: Held | null;
  last?: PlacementEntry;
  over?: boolean;
};

const NONE: readonly Coord[] = [];

/** The floor in 3D over `ground`, or drawn flat. */
function Floor({
  ground,
  solid,
  onFail,
  ...f
}: FloorProps & { ground: HTMLElement | null; solid: boolean; onFail: () => void }) {
  const look = useTheme(),
    { size, board, stones, starts = NONE, anchors = NONE, held = null, seat = 0 } = f,
    last = f.last?.cells ?? NONE;
  const label = `The floor, ${size} by ${size}. ${stones
    .map((s, i) => `${stoneInfo(s).name}: ${board.filter((o) => o === i).length} squares`)
    .join(', ')}.`;
  if (!solid)
    return (
      <MarbleBoard
        size={size}
        board={board}
        stones={stones}
        starts={starts}
        anchors={anchors}
        dot={stones[seat]}
        ghost={held && { cells: held.cells, legal: held.legal, stone: stones[seat]! }}
        last={last}
        label={label}
      />
    );
  const input: Omit<FloorInput, 'moving'> = {
    size,
    board,
    stones,
    starts,
    seat,
    anchors,
    held,
    last,
    won: f.over ? best(f.ids, f.scores) : [],
    revision: f.seq ?? 0,
    dark: look === 'dark',
    flip: false,
  };
  return (
    <div className="crnst-solid" role="img" aria-label={label}>
      <SolidBoard ground={ground} open={openFloor(size)} input={input} spots={[]} onFail={onFail} />
    </div>
  );
}

/** The floor by itself, in a box of its own shape (the results). */
export function StillFloor({ rv }: { rv: Blocks4Reveal }) {
  const { solid, known, key, ground, under, onFail } = useSolid();
  return (
    <div className="crnst-still">
      {under}
      <div className="crnst-square">
        {known && <Floor key={key} {...rv} seq={1} {...{ solid, ground, onFail }} />}
      </div>
    </div>
  );
}

/** The floor filling the screen, with the players, what's said and the pieces round it. */
export function Room({
  v,
  players,
  me,
  size = 'hand',
  anchors,
  held,
  status,
  onFloor,
  children,
}: {
  v: Blocks4View;
  players: ScreenPlayer[];
  me?: string;
  size?: 'hand' | 'tv';
  anchors?: readonly Coord[];
  held?: Held | null;
  status: string;
  /** Wraps the floor in whatever moves a piece over it. */
  onFloor?: (floor: ReactNode) => ReactNode;
  /** The tray and its buttons, or the last pieces laid. */
  children?: ReactNode;
}) {
  const { canTurn, solid, known, key, ground, under, onFail } = useSolid();
  const floor = known && (
    <Floor
      key={key}
      {...v}
      seat={me ? Math.max(0, v.ids.indexOf(me)) : 0}
      anchors={anchors}
      held={held}
      last={v.log.at(-1)}
      {...{ solid, ground, onFail }}
    />
  );
  return (
    <div className="crnst-room" data-size={size}>
      {under}
      <div className="crnst-lay" data-players={v.ids.length}>
        <ul className="crnst-players" aria-label="Players">
          {v.ids.map((id, i) => {
            const p = players.find((x) => x.id === id);
            return (
              <li
                key={id}
                data-turn={!v.over && v.turn === id}
                data-out={!v.over && !!v.stuck[id]}
                title={v.stuck[id] ? 'No room left' : undefined}
              >
                {p && (
                  <Token
                    avatar={p.avatar}
                    size={size === 'tv' ? 64 : v.ids.length > 3 ? 30 : 34}
                    away={p.online === false}
                  />
                )}
                <span>
                  <b>{nameOf(players, id, me)}</b>
                  <small>
                    <StoneSwatch stone={v.stones[i]!} /> {standing(v, id)}
                    {!v.over && (v.scores[id] ?? 0) <= 0 && <i>left</i>}
                  </small>
                </span>
              </li>
            );
          })}
        </ul>
        <div className="crnst-square">{onFloor ? onFloor(floor) : floor}</div>
        <div className="crnst-say">
          <p role="status" aria-live="polite">
            {status}
          </p>
          {known && <Switches game="blocks4" flat={!solid} canTurn={canTurn} />}
        </div>
        {children}
      </div>
    </div>
  );
}

/** The last pieces laid, newest first. */
export function Laid({
  v,
  players,
  rows,
}: {
  v: Blocks4View;
  players: ScreenPlayer[];
  rows: number;
}) {
  return (
    <ol className="crnst-laid" aria-label="Last pieces">
      {v.log
        .slice(-rows)
        .reverse()
        .map((e) => (
          <li key={e.seq}>
            <StoneSwatch stone={v.stones[e.seat]!} />
            <span>
              {nameOf(players, e.by)} laid the {PIECE_BY_ID[e.pieceId]?.name}, {e.size}{' '}
              {e.size === 1 ? 'square' : 'squares'}
            </span>
          </li>
        ))}
    </ol>
  );
}
