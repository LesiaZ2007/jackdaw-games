'use client';

import { useState, type ReactNode } from 'react';
import { SolidBoard, Switches, useFlat } from '@jackdaw/boards/solid';
import type { Reaction } from '@jackdaw/engine';
import { usePrefersReducedMotion, useTheme, type ScreenPlayer } from '@jackdaw/ui';
import type { Position, Side } from '../board';
import type { BackgammonTableView } from '../rules';
import { Log, MatchLine, Who, type Name } from './parts';
import { count, flightsOf, type Flight, type LocKey } from './places';
import { DEEP, HALF, HOME_X, openTables, places, type TablesInput } from './scene';
import { Tables } from './table';

/** What the viewer may do on the board, on their own turn. */
export interface Hand {
  movable: ReadonlySet<LocKey>;
  selected: LocKey | null;
  targets: ReadonlySet<LocKey>;
  /** A place was tapped, or a checker dragged from one to another. */
  onLoc: (key: LocKey, from?: LocKey) => void;
}

export interface BoardProps {
  pos: Position;
  viewer: Side;
  /** Left out for the results: the board as it finished. */
  t?: BackgammonTableView;
  /** Goes up whenever the viewer moves a checker or takes one back. */
  step?: number;
  /** The dice in play, spent ones first. */
  dice?: readonly number[] | null;
  spent?: number;
  flights?: Flight[];
  flightKey?: string | number;
  hand?: Hand;
  numbers?: boolean;
  /** Show the one playing which way they go, and their home. */
  guide?: boolean;
  /** Lies on the board where the viewer's dice land. */
  prompt?: ReactNode;
  label: string;
}

const cubeSide = (t: BackgammonTableView): Side | null =>
  t.cubeOwner === null ? null : t.cubeOwner === t.players[0] ? 0 : 1;

/** The board in 3D over `ground`, or drawn flat. */
function Board({
  ground,
  solid,
  onFail,
  ...b
}: BoardProps & { ground: HTMLElement | null; solid: boolean; onFail: () => void }) {
  const look = useTheme(),
    { pos, viewer, t, hand, dice = null, spent = 0, flights = [], step = 0 } = b;
  const showCube = !!t && t.cubeOn && !t.crawford,
    owner = t ? cubeSide(t) : null;
  if (!solid)
    return (
      <Tables
        guide={b.guide}
        prompt={b.prompt}
        pos={pos}
        viewer={viewer}
        dice={dice}
        diceSide={t?.turn ?? null}
        spent={spent}
        rollKey={t?.last?.seq}
        cube={t?.cube ?? 1}
        cubeOwner={owner}
        showCube={showCube}
        movable={hand?.movable}
        selected={hand?.selected}
        targets={hand?.targets}
        onLoc={hand && ((key) => hand.onLoc(key))}
        flights={flights}
        flightKey={b.flightKey}
        numbers={b.numbers}
        label={b.label}
      />
    );

  const last = t?.last && t.last.game === t.game ? t.last : null,
    // A throw stays where it lies, faded, until the next one.
    old = !dice && last?.dice && (last.kind === 'move' || last.kind === 'blocked') ? last : null,
    lying = old ? (old.dice![0] === old.dice![1] ? [0, 1, 2, 3].map(() => old.dice![0]) : [...old.dice!]) : null; // prettier-ignore
  const offered = t?.phase === 'double' && t.toAct ? (t.toAct === t.players[0] ? 0 : 1) : null;
  const label = (key: LocKey) => {
    const mine = count(pos, key, viewer),
      theirs = count(pos, key, viewer ? 0 : 1),
      n = Number(key.slice(1)),
      name = key === 'bar' ? 'The bar' : key === 'off' ? 'Borne off' : `Point ${viewer ? 25 - n : n}`, // prettier-ignore
      held = hand
        ? [mine && `${mine} of yours`, theirs && `${theirs} of theirs`]
        : [mine && `${mine} near`, theirs && `${theirs} far`];
    if (key === 'off' && hand?.targets.has(key)) return 'Bear off';
    return (
      `${name}: ${held.filter(Boolean).join(', ') || 'empty'}` +
      (hand?.targets.has(key) ? ', move here' : hand?.movable.has(key) ? ', pick up' : '')
    );
  };
  const input: Omit<TablesInput, 'moving'> = {
    pos,
    viewer,
    game: t?.game ?? 0,
    dice: dice ?? lying,
    diceSide: old ? old.side : dice ? (t?.turn ?? null) : null,
    // One that couldn't be played stays clear to see.
    spent: old ? (old.kind === 'blocked' ? 0 : 4) : spent,
    rolled: !!dice,
    cube: showCube
      ? { value: offered === null ? (t.cube === 1 && owner === null ? 64 : t.cube) : t.cube * 2, owner, to: offered } // prettier-ignore
      : null,
    flights,
    movable: [...(hand?.movable ?? [])],
    selected: hand?.selected ?? null,
    targets: [...(hand?.targets ?? [])],
    trail: last?.kind === 'move' ? flightsOf(last).flatMap((f) => (f.hit ? [] : [f.to])) : [],
    revision: (t?.last?.seq ?? 0) * 1000 + (dice ? 500 : 0) + (step % 500),
    guide: !!b.guide,
    dark: look === 'dark',
    flip: false,
  };
  return (
    <SolidBoard
      ground={ground}
      open={openTables}
      half={HALF}
      deep={DEEP}
      input={input}
      spots={places.map((p) => ({ ...p.spot(viewer), label: label(p.key) }))}
      live={hand && ((i) => hand.targets.has(places[i]!.key) || hand.movable.has(places[i]!.key))}
      tap={
        hand &&
        ((i, from) =>
          hand.onLoc(places[i]!.key, from === undefined ? undefined : places[from]!.key))
      }
      onFail={onFail}
    >
      {b.guide && (
        <span className="bgm-home" style={onBoard(HOME_X, 0.62)} aria-hidden="true">
          <i>Your home</i>
        </span>
      )}
      {b.prompt && (
        <div className="bgm-prompt" style={onBoard(HOME_X, 0)}>
          {b.prompt}
        </div>
      )}
    </SolidBoard>
  );
}

const onBoard = (x: number, z: number) => ({
  left: `${50 + (x / HALF) * 50}%`,
  top: `${50 + (z / DEEP) * 50}%`,
});

/** Whether to show it in 3D, and what to draw that on. */
function useSolid() {
  const calm = usePrefersReducedMotion(),
    flat = useFlat('backgammon'),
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

/** The board by itself, in a box of its own shape (the results). */
export function StillBoard(props: BoardProps) {
  const { solid, known, key, ground, under, onFail } = useSolid();
  return (
    <div className="bgm-still">
      {under}
      {known && <Board key={key} {...props} {...{ solid, ground, onFail }} />}
    </div>
  );
}

/** The board filling the screen, each player beside their own side of it. */
export function Room({
  t,
  players,
  name,
  reactions,
  size = 'hand',
  you = false,
  rows = 6,
  children,
  ...board
}: BoardProps & {
  t: BackgammonTableView;
  players: ReadonlyMap<string, ScreenPlayer>;
  name: Name;
  reactions: Reaction[];
  size?: 'hand' | 'tv';
  /** The near side is the one looking. */
  you?: boolean;
  /** How many of the last moves to list, where there's room. */
  rows?: number;
  /** What's said and pressed. */
  children: ReactNode;
}) {
  const { canTurn, solid, known, key, ground, under, onFail } = useSolid(),
    near = board.viewer,
    who = (side: Side) => (
      <Who
        t={t}
        side={side}
        player={players.get(t.players[side])}
        reactions={reactions}
        name={name}
        you={you && side === near}
        size={size}
      />
    );
  return (
    <div className="bgm-room" data-size={size}>
      {under}
      <div className="bgm-lay">
        <div className="bgm-far">
          {who(near ? 0 : 1)}
          {known && <Switches game="backgammon" flat={!solid} canTurn={canTurn} />}
        </div>
        <div className="bgm-board">
          {known && <Board key={key} t={t} {...board} {...{ solid, ground, onFail }} />}
        </div>
        <div className="bgm-near">
          {who(near)}
          <MatchLine t={t} />
        </div>
        <div className="bgm-moves">
          <Log t={t} name={name} rows={rows} />
        </div>
        <div className="bgm-act">{children}</div>
      </div>
    </div>
  );
}
