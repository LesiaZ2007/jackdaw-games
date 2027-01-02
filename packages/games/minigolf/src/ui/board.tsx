'use client';
import { useEffect, useState, type PointerEventHandler } from 'react';
import type { HoleDef, Point } from '../courses';
import { clockTick } from '../physics';
import { Ground } from './ground';
import { Ball, Flag, Movers, type BallPose } from './solids';

export interface GhostBall extends BallPose {
  id: string;
  tint: string;
  sunk: boolean;
  done: boolean;
  label: string;
}
export interface AimState {
  angle: number;
  power: number;
}
type Pointer = PointerEventHandler<SVGSVGElement>;
interface BoardProps {
  hole: HoleDef;
  landscape: boolean;
  myBall: BallPose | null;
  myBallSunk?: boolean;
  clock: () => number;
  ghosts: GhostBall[];
  aim?: AimState | null;
  onPointerDown?: Pointer;
  onPointerMove?: Pointer;
  onPointerUp?: Pointer;
  onPointerCancel?: Pointer;
}

export function clientToCourse(svg: SVGSVGElement, x: number, y: number, land: boolean): Point {
  // Only differences matter for pullback. A quarter turn takes the tee to the left.
  const scale = svg.getScreenCTM()?.a || 1;
  return land ? { x: y / scale, y: -x / scale } : { x: x / scale, y: y / scale };
}
/** Only which way and how hard, never where it ends up: more dots, and bigger, with power. */
function Dots({ ball, aim }: { ball: Point; aim: AimState }) {
  const rad = (aim.angle * Math.PI) / 1800;
  return (
    <g aria-hidden="true" fill="#fffde2" stroke="#103841" strokeWidth="2">
      {Array.from({ length: 3 + Math.round(aim.power / 20) }, (_, i) => {
        const far = 36 + i * (19 + aim.power * 0.08);
        return (
          <circle
            key={i}
            cx={ball.x + Math.cos(rad) * far}
            cy={ball.y + Math.sin(rad) * far}
            r={(4.5 + aim.power * 0.04) * (1 - i * 0.055)}
          />
        );
      })}
    </g>
  );
}
function Life({ hole }: { hole: HoleDef }) {
  const p = hole.scenery[0]!;
  if (hole.place === 'Pier')
    return (
      <path
        className="mgolf-gull"
        d="M0 0Q30 -24 58 0Q85 -14 117 10Q79 -3 58 15Q33 -9 0 0"
        fill="#10213a"
      />
    );
  if (hole.place === 'Snow')
    return (
      <>
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <circle
            key={i}
            className="mgolf-flake"
            style={{ animationDelay: -i * 2.3 + 's' }}
            cx={(i * 227) % hole.w}
            cy={-40}
            r={i % 2 ? 4 : 6}
            fill="#fff"
          />
        ))}
      </>
    );
  return (
    <g transform={'translate(' + p.x + ' ' + p.y + ')'}>
      <g className="mgolf-fly">
        <path
          d="M0 0C-29 -30 -28 6 -12 3Q-15 20 0 8Q16 20 12 3C28 6 29 -30 0 0"
          fill="#ffd13c"
          stroke="#713930"
          strokeWidth="3"
        />
        <path d="M0 -6V10" stroke="#493025" strokeWidth="4" />
      </g>
    </g>
  );
}

export function Board({
  hole,
  landscape,
  myBall,
  myBallSunk,
  clock,
  ghosts,
  aim,
  ...handlers
}: BoardProps) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!hole.movers.length) return;
    const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0,
      timer = 0;
    const run = () => {
      setTick(clockTick(clock()));
      if (quiet) timer = window.setTimeout(run, 200);
      else frame = requestAnimationFrame(run);
    };
    frame = requestAnimationFrame(run);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [clock, hole]);
  const vb = landscape ? '0 0 ' + hole.h + ' ' + hole.w : '0 0 ' + hole.w + ' ' + hole.h;
  const turn = landscape ? 'translate(' + hole.h + ' 0) rotate(90)' : undefined;
  const dropping = (p: BallPose) => !!p.sink && p.x === hole.cup.x && p.y === hole.cup.y;
  return (
    <>
      <svg className="mgolf-ground" viewBox={vb} aria-hidden="true">
        <g transform={turn}>
          <Ground hole={hole} landscape={landscape} />
        </g>
      </svg>
      <svg
        className="mgolf-board"
        viewBox={vb}
        role="img"
        aria-label={hole.place + ' · ' + hole.name + ', par ' + hole.par}
        {...handlers}
        onContextMenu={(e) => e.preventDefault()}
      >
        <g transform={turn}>
          <Life hole={hole} />
          <Movers hole={hole} landscape={landscape} tick={tick} />
          <Flag
            cup={hole.cup}
            landscape={landscape}
            hop={!!(myBall && dropping(myBall)) || ghosts.some(dropping)}
          />
          {ghosts.map((g) =>
            g.sunk ? null : (
              <Ball key={g.id} pose={g} ring={g.tint} landscape={landscape} faint={!!myBall} />
            ),
          )}
          {myBall && !myBallSunk && (
            <>
              {aim && <Dots ball={myBall} aim={aim} />}
              <Ball pose={myBall} landscape={landscape} />
            </>
          )}
        </g>
      </svg>
    </>
  );
}
