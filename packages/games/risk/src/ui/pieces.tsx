'use client';

import { memo, useEffect, useState, type CSSProperties } from 'react';
import { NEUTRAL, type Armies } from '../board';
import type { MapDef, MapId } from '../maps';
import { armyColour, armyOf } from './armies';
import { menFor, type Fight, type Walk } from './battle';
import { project, type Lens } from './camera';
import { Die } from './common';
import { beaten } from '../moments';

/*
 * What stands on the war table: Jacob de Gheyn's soldiers (1607), Ortelius's ship and Olaus
 * Magnus's sea monsters. They are upright pictures placed in the frame, sized as if drawn at two
 * pixels to the map unit and scaled from there.
 */

const art = (pose: 'guard' | 'match' | 'aim', who: string, seats: readonly string[]) =>
  `/games/risk/${pose}-${who === NEUTRAL ? 'neutral' : (armyOf(who, seats) ?? 'neutral')}.webp`;

/** How big a piece stands at a spot. When the whole map is in view they're kept a little larger. */
const sizeAt = (l: Lens, f: number) => {
  const k = l.px / 2;
  return k * Math.min(1.75, Math.max(1, 0.95 / k)) * f;
};

const place = (x: number, y: number, s: number): CSSProperties => ({
  transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${s.toFixed(3)})`,
});

const inFrame = (l: Lens, x: number, y: number, room: number) =>
  x > -room && x < l.w + room && y > -room / 2 && y < l.h + room * 1.5;

/** One to three soldiers at ease, facing the middle of the map. */
const Men = memo(function Men({
  who,
  n,
  seats,
  flip,
  marching = false,
}: {
  who: string;
  n: number;
  seats: readonly string[];
  flip: boolean;
  marching?: boolean;
}) {
  return Array.from({ length: n }, (_, i) => (
    <img
      key={i}
      alt=""
      draggable={false}
      src={art(i % 2 ? 'match' : 'guard', who, seats)}
      className={`rk-man${flip ? ' is-flip' : ''}${marching ? ' is-marching' : ''}`}
      style={{ left: (i - (n - 1) / 2) * 26 - 25, bottom: i % 2 ? -2 : 4, zIndex: i % 2 }}
    />
  ));
});

/** The garrison on every land in sight. */
export function Garrisons({
  map,
  lens: l,
  owner,
  armies,
  seats,
  away,
  size,
  onPick,
}: {
  map: MapDef;
  lens: Lens;
  owner: Record<string, string>;
  armies: Armies;
  seats: readonly string[];
  /** Lands whose soldiers are off at the border. */
  away: readonly string[];
  /** How much bigger than usual they stand while the whole map is in view (the TV). */
  size: number;
  onPick?: (territory: string) => void;
}) {
  return [...map.territories]
    .sort((a, b) => a.label[1] - b.label[1])
    .map((t) => {
      const who = owner[t.id];
      if (!who || away.includes(t.id)) return null;
      const p = project(l, t.label[0], t.label[1]);
      if (!inFrame(l, p.x, p.y, 90)) return null;
      return (
        <div
          key={t.id}
          className="rk-army"
          style={place(p.x, p.y, Math.max(sizeAt(l, p.f), Math.min(size * sizeAt(l, p.f), 0.62)))}
        >
          <Men
            who={who}
            n={menFor(armies[t.id] ?? 0)}
            seats={seats}
            flip={t.label[0] > map.viewBox[0] / 2}
          />
          {onPick && <span className="rk-army__tap" onClick={() => onPick(t.id)} />}
        </div>
      );
    });
}

type Spot = [number, number];

/** Where two armies meet: beside the border, or each at home when the way is long (or wraps). */
export function borderLines(a: Spot, b: Spot): { dir: 1 | -1; from: Spot; to: Spot } {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const far = Math.hypot(dx, dy);
  const right = dx >= 0 ? 1 : -1;
  // Alaska and Kamchatka face each other round the back of the map.
  if (far > 200) return { dir: (Math.abs(dx) > 500 ? -right : right) as 1 | -1, from: a, to: b };
  const gap = Math.min(26, Math.max(20, far * 0.28));
  const [mx, my] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 6];
  // Side by side enough to face each other, but each still on its own side of the border.
  const [ox, oy] = [right * Math.max(16, (gap * Math.abs(dx)) / far), (gap * dy) / far];
  return { dir: right, from: [mx - ox, my - oy], to: [mx + ox, my + oy] };
}

const Puff = ({ x, dir, wait }: { x: number; dir: 1 | -1; wait: number }) => (
  <svg
    viewBox="0 0 46 46"
    className="rk-puff"
    style={{ left: x, '--drift': `${dir * 40}px`, animationDelay: `${wait}ms` } as CSSProperties}
  >
    <circle cx="18" cy="26" r="11" />
    <circle cx="30" cy="22" r="10" />
    <circle cx="23" cy="15" r="9" />
    <path d="M12 27q5 6 10 2M27 27q6 1 8-5M19 14q4-5 9 0" />
  </svg>
);

/** One side drawn up at the border. */
function Line({
  lens: l,
  who,
  seats,
  dir,
  spot,
  home,
  goal,
  start,
  alive,
  volley,
}: {
  lens: Lens;
  who: string;
  seats: readonly string[];
  dir: 1 | -1;
  spot: Spot;
  /** The label of their own land, where they set out from. */
  home: Spot;
  /** Where they march on to after winning. */
  goal: Spot | null;
  start: number;
  alive: number;
  volley: { seq: number; wait: number; times: number } | null;
}) {
  const p = project(l, ...spot);
  const s = sizeAt(l, p.f);
  const off = (to: Spot) => {
    const q = project(l, ...to);
    return [`${(q.x - p.x) / s}px`, `${(q.y - p.y) / s}px`] as const;
  };
  // Only where they set out from matters, so it isn't worked out again as the view comes down.
  const [[hx, hy]] = useState(() => off(home));
  const [gx, gy] = goal ? off(goal) : (['0px', '0px'] as const);
  return (
    <div className="rk-army" style={place(p.x, p.y, s)}>
      <div className="rk-line" style={{ '--hx': hx, '--hy': hy } as CSSProperties}>
        <div
          className={`rk-line__on${goal ? ' is-on' : ''}`}
          style={{ transform: `translate(${gx}, ${gy})` }}
        >
          {Array.from({ length: start }, (_, i) => {
            const left = -26 - dir * i * 21;
            const up = (i % 2) * 9;
            return (
              <div key={i} style={{ position: 'absolute', zIndex: 3 - i, bottom: up }}>
                <div
                  className={`rk-fall${i >= alive ? ' is-dead' : ''}`}
                  style={{ '--f': -dir, left } as CSSProperties}
                >
                  <img
                    key={volley?.seq ?? 0}
                    alt=""
                    draggable={false}
                    src={art('aim', who, seats)}
                    className={`rk-aim${dir < 0 ? ' is-flip' : ''}${goal ? ' is-marching' : volley && i < alive ? ' is-firing' : ''}`}
                    style={
                      {
                        '--k': dir,
                        '--wait': `${(volley?.wait ?? 0) + i * 90}ms`,
                        '--times': volley?.times ?? 1,
                      } as CSSProperties
                    }
                  />
                </div>
                {volley &&
                  i < alive &&
                  Array.from({ length: volley.times }, (_, n) => (
                    <Puff
                      key={`${volley.seq}-${n}`}
                      x={left + (dir > 0 ? 56 : -4)}
                      dir={dir}
                      wait={volley.wait + i * 90 + n * 190}
                    />
                  ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/**
 * Two armies at a border: they line up when the attack is aimed, fire when the dice are thrown,
 * and the beaten fall as the dice settle. Winners march on into the land.
 */
export function Skirmish({
  map,
  lens: l,
  from,
  to,
  fight,
  owner,
  armies,
  seats,
}: {
  map: MapDef;
  lens: Lens;
  from: string;
  to: string;
  fight: Fight | null;
  /** The two lands as they look now (before the throw while the dice are in the air). */
  owner: Record<string, string>;
  armies: Armies;
  seats: readonly string[];
}) {
  const [a, b] = [from, to].map((id) => map.territories.find((t) => t.id === id)!.label) as [
    Spot,
    Spot,
  ];
  const taken = !!fight?.battle.conquered && fight.step !== 'fight';
  const sides: [string, string] = fight?.before.owner ?? [
    owner[from] ?? NEUTRAL,
    owner[to] ?? NEUTRAL,
  ];
  const now: [number, number] = [
    Math.min(3, Math.max(taken ? 1 : 0, (armies[from] ?? 1) - 1)),
    taken ? 0 : Math.min(3, armies[to] ?? 0),
  ];
  // The men who lined up; the first throw waits for them to get there.
  const [start] = useState(now);
  const [first] = useState(fight?.battle.seq ?? null);
  const at = borderLines(a, b);
  const seq = fight?.battle.seq;
  const volley = (after: number) =>
    seq === undefined
      ? null
      : {
          seq,
          wait: (seq === first ? 620 : 120) + after,
          times: fight!.battle.mode === 'blitz' ? 3 : 1,
        };
  const shared = { lens: l, seats };
  return (
    <>
      <Line
        {...shared}
        who={sides[0]}
        dir={at.dir}
        spot={at.from}
        home={a}
        goal={taken ? b : null}
        start={start[0]}
        alive={now[0]}
        volley={volley(0)}
      />
      <Line
        {...shared}
        who={sides[1]}
        dir={-at.dir as 1 | -1}
        spot={at.to}
        home={b}
        goal={null}
        start={start[1]}
        alive={now[1]}
        volley={volley(200)}
      />
    </>
  );
}

const LEG_MS = 620;

/** Armies walking through their own lands. */
export function Marchers({
  map,
  lens: l,
  walk,
  seats,
  onDone,
}: {
  map: MapDef;
  lens: Lens;
  walk: Walk;
  seats: readonly string[];
  onDone: () => void;
}) {
  const [u, setU] = useState(0);
  const legs = walk.path.length - 1;
  useEffect(() => {
    const ms = Math.min(2600, LEG_MS * legs + 200);
    let start = 0;
    let id = requestAnimationFrame(function step(t) {
      start ||= t;
      const k = Math.min(1, (t - start) / ms);
      setU(k);
      if (k < 1) id = requestAnimationFrame(step);
      else onDone();
    });
    return () => cancelAnimationFrame(id);
    // A walk is mounted once for each move (keyed by its id).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const i = Math.min(legs - 1, Math.floor(u * legs));
  const [a, b] = [walk.path[i]!, walk.path[i + 1]!].map(
    (id) => map.territories.find((t) => t.id === id)!.label,
  ) as [Spot, Spot];
  const part = u * legs - i;
  // The way round the back of the map isn't walked across it: they leave one side for the other.
  const wraps = Math.abs(a[0] - b[0]) > 500;
  const on = wraps ? Math.round(part) : part;
  const p = project(l, a[0] + (b[0] - a[0]) * on, a[1] + (b[1] - a[1]) * on);
  return (
    <div className="rk-army" style={{ ...place(p.x, p.y, sizeAt(l, p.f)), zIndex: 1 }}>
      <Men
        who={walk.owner}
        n={menFor(walk.n)}
        seats={seats}
        flip={wraps ? b[0] > a[0] : b[0] < a[0]}
        marching
      />
    </div>
  );
}

/** Open water on each board: [picture, x, waterline, width] in map units. */
type Swimmer = [keyof typeof SHAPE, number, number, number];

/** Height over width. */
const SHAPE = {
  ship: 324 / 524,
  dragon: 163 / 175,
  serpent: 255 / 330,
  ziphius: 233 / 241,
  tusk: 150 / 289,
  hog: 118 / 271,
};

const SEA: Record<MapId, Swimmer[]> = {
  world: [
    ['ship', 60, 158, 84],
    ['ship', 52, 614, 70],
    ['serpent', 404, 382, 58],
    ['dragon', 732, 614, 42],
    ['ziphius', 860, 230, 46],
    ['tusk', 452, 38, 50],
    ['ship', 956, 478, 60],
  ],
  realm: [
    ['ship', 52, 342, 64],
    ['dragon', 316, 30, 38],
    ['serpent', 348, 614, 44],
    ['ship', 764, 486, 54],
  ],
  skerries: [
    ['ship', 52, 54, 74],
    ['serpent', 36, 566, 58],
    ['dragon', 380, 358, 42],
    ['ziphius', 620, 38, 48],
    ['hog', 708, 614, 52],
    ['tusk', 964, 310, 50],
    ['ship', 340, 78, 60],
  ],
  twin: [
    ['ship', 52, 46, 64],
    ['ziphius', 28, 446, 42],
    ['serpent', 396, 606, 44],
    ['hog', 452, 110, 42],
    ['ship', 796, 590, 54],
  ],
};

/** Ships riding at anchor and monsters that come up for a look round. */
export function SeaLife({ map, lens: l }: { map: MapDef; lens: Lens }) {
  return SEA[map.id].map(([kind, x, y, width], i) => {
    const p = project(l, x, y);
    const w = width * l.px * p.f;
    if (!inFrame(l, p.x, p.y, w)) return null;
    const src = `/games/risk/${kind === 'ship' ? 'ship' : `m-${kind}`}.webp`;
    return (
      <div key={i} className="rk-army" style={place(p.x, p.y, w / 100)}>
        <div
          className={kind === 'ship' ? 'rk-boat' : 'rk-beast'}
          style={
            {
              height: 100 * SHAPE[kind],
              '--every': `${11 + ((i * 5) % 7)}s`,
              '--wait': `${-i * 3.7}s`,
            } as CSSProperties
          }
        >
          <img alt="" draggable={false} src={src} />
        </div>
      </div>
    );
  });
}

/** The throw, big on the table: attacker's dice on the left, defender's on the right. */
export function TableDice({ fight, seats }: { fight: Fight; seats: readonly string[] }) {
  const { battle, step } = fight;
  const lost = beaten(battle.attackDice, battle.defendDice);
  const side = (dice: number[], who: string, gone: boolean[], from: number, first: number) => (
    <span className="rk-throw__side">
      {dice.map((face, i) => (
        <Die
          key={`${battle.seq}-${first + i}`}
          i={first + i}
          face={face}
          colour={armyColour(who, seats)}
          lost={gone[i]!}
          roll={battle.seq}
          rolling={step === 'fight'}
          from={from}
        />
      ))}
    </span>
  );
  return (
    <div className="rk-throw" aria-hidden="true">
      {side(battle.attackDice, battle.attacker, lost.attack, -2.4, 0)}
      {side(battle.defendDice, battle.defender, lost.defend, 2.4, battle.attackDice.length)}
    </div>
  );
}
