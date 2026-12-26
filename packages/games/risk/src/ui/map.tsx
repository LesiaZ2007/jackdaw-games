'use client';

import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { useSimpleView } from '@jackdaw/ui';
import { NEUTRAL, type Armies, type Owner } from '../board';
import type { MapDef } from '../maps';
import type { Battle } from '../rules';
import { armyColour } from './armies';
import { useAction, useSame } from './battle';
import { Board, Raised, type Flood } from './board';
import { extent, project, reach, type Lens, type Sheet } from './camera';
import { SeaDecor } from './decor';
import { ink, onLight } from './ink';
import { shortName } from './names';
import { borderLines, Garrisons, Marchers, SeaLife, Skirmish, TableDice } from './pieces';
import './risk.css';
import { useView } from './view';

export interface RiskMapProps {
  map: MapDef;
  owner: Owner;
  armies: Armies;
  /** The players in seat order: each seat's armies have their own color. */
  seats: readonly string[];
  /** The territory picked (drawn raised). */
  selected?: string | null;
  /** Territories you can pick next (outlined); everything else dims while there are some. */
  targets?: readonly string[];
  /** Armies staged on the phone but not sent yet, shown as "+n". */
  staged?: Record<string, number>;
  /** The last battle: a new one is acted out on the table. */
  battle?: Battle | null;
  /** An attack picked but not thrown yet: the armies line up at the border. */
  aim?: { from: string; to: string } | null;
  onPick?: (territory: string) => void;
  /**
   * Pinch, drag and wheel zoom (phones and laptops). It opens filling the frame (on a portrait
   * phone you pan sideways); "Whole map" shows all of it. Without it, the whole map always fits.
   */
  zoomable?: boolean;
  /**
   * Fog of war: territories missing from `owner` are out of sight, drawn as a hatched mist with no
   * soldiers and no army roundel (their names still show).
   */
  fog?: boolean;
  /** The screen floats its panel over the map's left side when the map is wide. */
  panel?: boolean;
  /** Always show names (the TV, the results). */
  names?: boolean;
  /** Roundels this many times their phone size (the TV, seen from the sofa); names grow less. */
  scale?: number;
  /** How far the board leans back, in degrees. */
  tilt?: number;
  className?: string;
}

/** "Northwest Territory" on two lines, so long names don't run into their neighbors. */
function nameLines(name: string): string[] {
  const words = name.split(' ');
  if (name.length < 11 || words.length < 2) return [name];
  let best = 1;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' ').length;
    const b = words.slice(i).join(' ').length;
    const was = Math.max(words.slice(0, best).join(' ').length, words.slice(best).join(' ').length);
    if (Math.max(a, b) < was) best = i;
  }
  return [words.slice(0, best).join(' '), words.slice(best).join(' ')];
}

/** Lettered above their roundels on the TV, where a neighbor's would cover the name below. */
const NAME_ABOVE = new Set(['great-britain', 'iceland', 'yakutsk', 'eastern-australia']);

const NONE: readonly string[] = [];

/**
 * A land's army roundel and its name, drawn round its own middle. The view only moves it, so the
 * browser never sets its letters again while the map slides about.
 */
const Roundel = memo(function Roundel({
  id,
  name,
  slide,
  lift,
  font,
  r,
  colour,
  armies,
  extra,
  onPick,
}: {
  id: string;
  /** Its lines, or null when names aren't lettered. */
  name: string | null;
  /** How far the name is moved sideways to stay in the frame. */
  slide: number;
  /** How far below the middle the name stands. */
  lift: number;
  font: number;
  r: number;
  /** Null when it's out of sight: no roundel, only the name lettered faintly over the mist. */
  colour: string | null;
  armies: number;
  extra: number;
  onPick?: (territory: string) => void;
}) {
  const letters = name !== null && (
    <text x={slide} y={lift} className="rk-name" fontSize={font}>
      {name.split('\n').map((line, i) => (
        <tspan key={i} x={slide} dy={i ? '1.05em' : 0}>
          {line}
        </tspan>
      ))}
    </text>
  );
  if (colour === null)
    return letters ? (
      <g className="rk-roundel is-fog" onClick={() => onPick?.(id)}>
        {letters}
      </g>
    ) : null;
  return (
    <g className="rk-roundel" data-roundel={id} onClick={() => onPick?.(id)}>
      <circle r={r} style={{ fill: colour }} />
      <text dy="0.36em" fontSize={r * 1.15}>
        {armies + extra}
      </text>
      {extra > 0 && (
        <text x={r * 1.1} y={-r * 0.9} className="rk-roundel__extra" fontSize={r}>
          +{extra}
        </text>
      )}
      {letters}
    </g>
  );
});

/** Who attacked where, in the simplified view: from one roundel to the edge of the other. */
function Arrow({
  ends,
  round,
  r,
  colour,
}: {
  ends: { x: number; y: number }[];
  /** The width of the world when the way leads off one side of it and back in at the other. */
  round: number;
  r: number;
  colour: string;
}) {
  const [a, b] = ends as [{ x: number; y: number }, { x: number; y: number }];
  const over = round && (a.x < b.x ? round : -round);
  const ways = over
    ? [
        [a, { x: b.x - over, y: b.y }],
        [{ x: a.x + over, y: a.y }, b],
      ]
    : [[a, b]];
  return ways.map(([from, to], i) => {
    const far = Math.hypot(to!.x - from!.x, to!.y - from!.y) || 1;
    const [ux, uy] = [(to!.x - from!.x) / far, (to!.y - from!.y) / far];
    const [x, y] = [to!.x - ux * (r + 3), to!.y - uy * (r + 3)];
    const [bx, by] = [x - ux * 12, y - uy * 12];
    const d = `M${from!.x} ${from!.y}L${bx} ${by}M${x} ${y}L${bx - uy * 7} ${by + ux * 7}L${bx + uy * 7} ${by - ux * 7}Z`;
    return (
      <g key={i} className="rk-arrow">
        <path d={d} />
        <path d={d} style={{ stroke: colour, fill: colour }} />
      </g>
    );
  });
}

/** How wide one tile of the engraved sea is, in map units. */
const SEA_TILE = 170;

/** One drawing of the board: the sea's ornaments, the lands inked on a canvas, and what's tapped. */
function Print({
  map,
  sheet,
  lands,
  raised,
}: {
  map: MapDef;
  sheet: Sheet;
  /** What's inked: a new one is a new inking, which is slow. */
  lands: ReactNode;
  raised?: ReactNode;
}) {
  const { x0, y0, x1, y1, px } = sheet;
  const canvas = useRef<HTMLCanvasElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const draw = useCallback(() => {
    if (canvas.current && svg.current) ink(canvas.current, svg.current, { x0, y0, x1, y1, px });
  }, [x0, y0, x1, y1, px]);
  // Before the page is painted: a drawing in a new place always has its lands.
  useLayoutEffect(draw, [draw, lands]);
  useEffect(() => onLight(draw), [draw]);
  const box = {
    viewBox: `${x0} ${y0} ${x1 - x0} ${y1 - y0}`,
    preserveAspectRatio: 'none',
  };
  return (
    <>
      <svg {...box} aria-hidden="true">
        <SeaDecor map={map} />
      </svg>
      <canvas ref={canvas} />
      <svg
        {...box}
        ref={svg}
        style={
          {
            '--px': px,
            '--soft': Math.sqrt(px),
            '--cliff': `${Math.min(11, 9 / Math.sqrt(px))}px`,
          } as CSSProperties
        }
      >
        {lands}
        {raised}
      </svg>
    </>
  );
}

/** The board's plane covers the frame exactly, however it leans. A sheet lies on it. */
function Laid({
  lens: l,
  map,
  sheet,
  opacity,
  under,
  lands,
  raised,
}: {
  lens: Lens;
  map: MapDef;
  sheet: Sheet;
  opacity?: number;
  under?: boolean;
  lands: ReactNode;
  raised?: ReactNode;
}) {
  const r = reach(l);
  const { x0, y0, x1, y1, px } = sheet;
  // The drawing itself stays put while the view moves; only this transform changes.
  const drawing = useMemo(
    () => <Print map={map} sheet={{ x0, y0, x1, y1, px }} lands={lands} raised={raised} />,
    [map, x0, y0, x1, y1, px, lands, raised],
  );
  return (
    <div
      className={`rk-drawing${under ? ' rk-drawing--under' : ''}`}
      style={{
        width: (x1 - x0) * px,
        height: (y1 - y0) * px,
        opacity,
        visibility: opacity === 0 ? 'hidden' : undefined,
        backgroundSize: SEA_TILE * px,
        backgroundPosition: `${-x0 * px}px ${-y0 * px}px`,
        transform: `translate(${(x0 - l.cx) * l.px + r.half}px, ${(y0 - l.cy) * l.px - r.top}px) scale(${l.px / px})`,
      }}
    >
      {drawing}
    </div>
  );
}

/**
 * The war table: the board tipped back in an open sea, every territory in its owner's army color,
 * with soldiers standing on it and an army roundel at their feet. Battles are acted out at the
 * border, and the view flies down to watch. Roundels and names keep the same size on screen
 * whatever the zoom.
 */
export function RiskMap({
  map,
  owner: ownerNow,
  armies: armiesNow,
  seats: seatsNow,
  selected,
  targets: targetsNow = NONE,
  staged = {},
  battle = null,
  aim = null,
  onPick,
  zoomable = false,
  panel = false,
  fog = false,
  names = false,
  scale = 1,
  tilt = 38,
  className,
}: RiskMapProps) {
  const uid = useId().replace(/:/g, '');
  const box = useRef<HTMLDivElement>(null);
  // Lying flat, with no soldiers, ships or flights: an arrow says who attacked where instead.
  const simple = useSimpleView();
  const { fight, walk, endWalk, shown } = useAction(map, battle, ownerNow, armiesNow);
  const { armies } = shown;
  const owner = useSame(shown.owner);
  const seats = useSame(seatsNow);
  const targets = useSame(targetsNow);
  const labelOf = (id: string) => map.territories.find((t) => t.id === id)!.label;

  // The border everyone's looking at: the fight on the table, or the attack being aimed.
  const front = fight ? { from: fight.battle.from, to: fight.battle.to } : aim;
  const lands = useMemo(() => extent(map.territories), [map]);
  const view = useView(box, map.viewBox, lands, {
    tilt: simple ? 0 : tilt,
    zoomable,
    panel,
    goal: simple ? null : front && [labelOf(front.from), labelOf(front.to)],
  });
  const l = view.lens;

  // Keep the picked territory in the frame (it can be picked off-screen from the dock's names).
  // Adjusted while rendering (React's pattern for "a prop changed"), once per pick.
  const [followed, setFollowed] = useState<string | null>(null);
  if ((selected ?? null) !== followed) {
    setFollowed(selected ?? null);
    if (selected) view.show(labelOf(selected));
  }

  // The board only hears about a pick through a function that never changes, so it can sit still.
  const picked = useRef(onPick);
  useLayoutEffect(() => {
    picked.current = onPick;
  });
  const { dragged } = view;
  const pick = useCallback((t: string) => !dragged() && picked.current?.(t), [dragged]);
  const tap = onPick ? pick : undefined;

  const marching = !!fight?.battle.conquered && fight.step === 'march';
  const raised = front ? [front.from, front.to] : selected ? [selected] : NONE;
  const [ups, setUps] = useState(raised);
  if (raised.join() !== ups.join()) setUps(raised);
  const [flood, setFlood] = useState<Flood | null>(null);
  if (marching !== !!flood) {
    if (!marching || !front) setFlood(null);
    else {
      const [a, b] = [labelOf(front.from), labelOf(front.to)];
      const at = borderLines(a, b);
      setFlood({ land: front.to, was: fight!.before.owner[1], at: at.to === b ? b : at.from });
    }
  }

  const r = reach(l);
  const { sheet, under } = view;
  // Far from the size it was drawn at, the sharp drawing fades away and the one under it shows.
  const clear = Math.max(0, Math.min(1, (l.px / sheet.px - 0.35) / 0.3));
  const sharpBoard = useMemo(
    () => (
      <Board
        map={map}
        owner={owner}
        seats={seats}
        selected={selected}
        targets={targets}
        fog={fog}
        onPick={tap}
      />
    ),
    [map, owner, seats, selected, targets, fog, tap],
  );
  const lifted = useMemo(
    () => (
      <Raised
        map={map}
        owner={owner}
        seats={seats}
        raised={ups}
        flood={flood}
        fog={fog}
        uid={uid}
      />
    ),
    [map, owner, seats, ups, flood, fog, uid],
  );
  const [late, lateSelected, lateTargets] = [
    useDeferredValue(owner),
    useDeferredValue(selected),
    useDeferredValue(targets),
  ];
  const softBoard = useMemo(
    () => (
      <Board
        map={map}
        owner={late}
        seats={seats}
        selected={lateSelected}
        targets={lateTargets}
        fog={fog}
      />
    ),
    [map, late, seats, lateSelected, lateTargets, fog],
  );

  // Roundels about 22px across on screen, names about 11px tall, whatever the zoom. On the TV
  // the roundels grow with `scale` and the names reach about 17px (readable across a room),
  // shortened and kept apart by the paper halo around each name.
  // (They grow in steps: a new size is new letters.)
  const grown = Math.round(Math.min(1, Math.max(0.72, l.px / 0.62)) * 20) / 20;
  const R = 11 * (scale > 1 ? scale * 0.86 : 1) * grown;
  const font = scale > 1 ? 10.5 * scale : 11;
  const lettered = names || l.px > 1.15;
  const linesOf = (name: string) => nameLines(scale > 1 ? shortName(name) : name);
  // A name near the edge of the frame slides in so its letters aren't cut off by it.
  const nameX = (x: number, lines: string[]) => {
    const half = Math.max(...lines.map((s) => s.length)) * font * 0.36;
    return Math.max(half, Math.min(x, l.w - half));
  };

  const spots = map.territories.map((t) => ({ t, p: project(l, ...t.label) }));
  const settled = simple ? battle : fight && fight.step !== 'fight' ? fight.battle : null;
  const arrow = simple ? (aim ?? battle) : null;
  const losses: [string, number][] = settled
    ? [
        [settled.from, settled.attackerLost],
        [settled.to, settled.defenderLost],
      ]
    : [];

  return (
    <div
      className={`rk-map ${zoomable ? 'rk-map--zoom' : ''} ${className ?? ''}`}
      style={{ '--side': `${view.side}px` } as CSSProperties}
    >
      <div className="rk-view" ref={box} {...view.gestures}>
        <div
          className="rk-plane"
          style={{
            left: l.w / 2 - r.half,
            top: l.h / 2 + r.top,
            width: 2 * r.half,
            height: r.bottom - r.top,
            transformOrigin: `${r.half}px ${-r.top}px`,
            transform: `perspective(${l.eye}px) rotateX(${l.tilt}deg)`,
          }}
        >
          <div aria-hidden="true">
            <Laid lens={l} map={map} sheet={under} under lands={softBoard} />
          </div>
          <div role={onPick ? 'group' : 'img'} aria-label={`Map of ${map.name}`}>
            <Laid
              lens={l}
              map={map}
              sheet={sheet}
              opacity={clear}
              lands={sharpBoard}
              raised={lifted}
            />
          </div>
        </div>
        <div className="rk-pieces" aria-hidden="true">
          {!simple && <SeaLife map={map} lens={l} />}
          {!simple && (
            <Garrisons
              map={map}
              lens={l}
              owner={owner}
              armies={armies}
              seats={seats}
              // The winners stand in the land they took once the line is gone.
              size={scale > 1 ? 1.25 : 1}
              away={front ? [front.from, front.to] : NONE}
              onPick={tap}
            />
          )}
          {walk && !simple && (
            <Marchers key={walk.id} map={map} lens={l} walk={walk} seats={seats} onDone={endWalk} />
          )}
          {front && !simple && (
            <Skirmish
              key={`${front.from}-${front.to}`}
              map={map}
              lens={l}
              from={front.from}
              to={front.to}
              fight={fight}
              owner={owner}
              armies={armies}
              seats={seats}
            />
          )}
        </div>
        <svg className="rk-counts" aria-hidden="true">
          {arrow && (
            <Arrow
              ends={[labelOf(arrow.from), labelOf(arrow.to)].map(([x, y]) => project(l, x, y))}
              // Alaska and Kamchatka attack each other round the back of the map.
              round={
                Math.abs(labelOf(arrow.from)[0] - labelOf(arrow.to)[0]) > 500
                  ? map.viewBox[0] * l.px
                  : 0
              }
              r={R}
              colour={armyColour(
                arrow === battle ? battle.attacker : (owner[arrow.from] ?? NEUTRAL),
                seats,
              )}
            />
          )}
          {spots.map(({ t, p }) => {
            const lines = linesOf(t.name);
            const hidden = fog && !(t.id in owner);
            const lift = hidden
              ? font * 0.36
              : scale > 1 && NAME_ABOVE.has(t.id)
                ? -R - font * (1.05 * lines.length - 0.65)
                : R + font * 1.05;
            return (
              <g key={t.id} transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`}>
                <Roundel
                  id={t.id}
                  name={lettered && p.x >= 0 && p.x <= l.w ? lines.join('\n') : null}
                  slide={Math.round(nameX(p.x, lines) - p.x)}
                  lift={lift}
                  font={font}
                  r={R}
                  colour={hidden ? null : armyColour(owner[t.id] ?? NEUTRAL, seats)}
                  armies={armies[t.id] ?? 0}
                  extra={staged[t.id] ?? 0}
                  onPick={tap}
                />
              </g>
            );
          })}
          {losses.map(([id, n]) => {
            const p = project(l, ...labelOf(id));
            return n > 0 ? (
              <text
                key={`${settled!.seq}-${id}`}
                x={p.x + R * 1.2}
                y={p.y - R}
                className="rk-lost"
                fontSize={R * 1.9}
              >
                −{n}
              </text>
            ) : null;
          })}
        </svg>
        {fight && <TableDice key={fight.run} fight={fight} seats={seats} />}
      </div>
      {zoomable && (
        <button type="button" className="rk-map__whole" onClick={view.toggle}>
          {view.isWhole ? 'Closer' : 'Whole map'}
        </button>
      )}
    </div>
  );
}
