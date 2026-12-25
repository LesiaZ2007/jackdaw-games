'use client';

import { Token, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import { route, WIDTH } from '../geo';
import { miText, type Answer, type WhereaboutsReveal } from '../rules';
import { apart, letter } from './crowd';
import { WorldMap, type Projection } from './map';
import './whereabouts.css';

const closest = (a: Answer, players: ScreenPlayer[]) =>
  players
    .filter((p) => a.guesses[p.id])
    .sort((x, y) => a.guesses[x.id]!.km - a.guesses[y.id]!.km)[0];

/** A departures board: every place, where it was, and who came closest. */
function Board({ rv, players }: { rv: WhereaboutsReveal; players: ScreenPlayer[] }) {
  return (
    <ol className="wha wha-reveal" aria-label="The places">
      {rv.answers.map((a) => {
        const best = closest(a, players);
        return (
          <li key={a.name}>
            <b>{a.name}</b>
            <span>{a.where}</span>
            {best ? (
              <span className="wha-reveal__best" title={best.name}>
                <Token avatar={best.avatar} size={26} />
                {miText(a.guesses[best.id]!.km)}
              </span>
            ) : (
              <span className="wha-reveal__best">No pins</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export const Reveal: NonNullable<GameUi['Reveal']> = ({ result, players }) => (
  <Board rv={result.reveal as WhereaboutsReveal} players={players} />
);
/** How wide a name comes out, near enough to find room for it. */
const wide = (name: string, size: number) => name.length * size * 0.5 + size * 0.5;

/** Every pin of the game on one map: where each place was, and how far off everyone put it. */
function Everywhere({
  rv,
  players,
  p,
}: {
  rv: WhereaboutsReveal;
  players: ScreenPlayer[];
  p: Projection;
}) {
  const unit = p.size.h / 570;
  const size = Math.max(22, Math.min(34, 340 / Math.max(players.length, 1))) * unit;
  // A long game has too many places to say of each who came closest.
  const few = rv.answers.length <= 8;
  const font = (few ? 27 : 22) * unit;
  const small = 22 * unit;
  const marks = rv.answers.map((a) => {
    const best = few ? closest(a, players) : undefined;
    const told = best ? miText(a.guesses[best.id]!.km) : '';
    return {
      ...p.at(a),
      r: 13 * unit,
      best,
      told,
      w: Math.max(wide(a.name, font), best ? wide(told, small) + small * 1.3 : 0),
      h: font * 1.1 + (best ? small * 1.15 : 0),
    };
  });
  const pins = apart(
    rv.answers.flatMap((a, i) =>
      players.flatMap((who) => {
        const g = a.guesses[who.id];
        return g ? [{ ...p.at(g), r: size / 2 + 1, i, who, g }] : [];
      }),
    ),
    marks,
    p.size.w,
    p.size.h,
  );
  const names = letter(marks, pins, p.size.w, p.size.h);
  const ways = rv.answers.flatMap((a) =>
    players.flatMap((who) => {
      const g = a.guesses[who.id];
      if (!g) return [];
      const way = route(a, g);
      const home = way[0]!.x;
      const d = way
        .map((q) => p.px(q, home))
        .map((q) => `${q.x.toFixed(1)} ${q.y.toFixed(1)}`)
        .join('L');
      return [{ id: `${a.name}-${who.id}`, d: `M${d}` }];
    }),
  );
  const world = p.px({ x: WIDTH, y: 0 }, 0).x - p.px({ x: 0, y: 0 }, 0).x;
  return (
    <>
      <svg className="wha-routes" width={p.size.w} height={p.size.h} aria-hidden="true">
        {/* The map goes on round: what leaves on one side comes back on the other. */}
        {ways.map(({ id, d }) =>
          [-world, 0, world].map((by) => (
            <path key={`${id}${by}`} d={d} transform={`translate(${by} 0)`} />
          )),
        )}
      </svg>
      {pins.map(({ x, y, i, who }) => (
        <span
          key={`${i}-${who.id}`}
          className="wha-who"
          style={{ transform: `translate(${x}px, ${y}px) translate(-50%, -50%)` }}
          title={who.name}
        >
          <Token avatar={who.avatar} size={size} />
        </span>
      ))}
      {rv.answers.map((a, i) => (
        <span key={a.name}>
          <span
            className="wha-place"
            style={{ transform: `translate(${marks[i]!.x}px, ${marks[i]!.y}px)` }}
          >
            <svg viewBox="-12 -12 24 24" aria-hidden="true">
              <path d="M-8-8L8 8M8-8L-8 8" />
            </svg>
          </span>
          <b
            className="wha-end__name"
            style={{
              transform: `translate(${names[i]!.x}px, ${names[i]!.y}px)`,
              width: names[i]!.w,
              height: names[i]!.h,
              fontSize: font,
            }}
          >
            {a.name}
            {marks[i]!.best && (
              <span style={{ fontSize: small }}>
                <Token avatar={marks[i]!.best!.avatar} size={small} />
                {marks[i]!.told}
              </span>
            )}
          </b>
        </span>
      ))}
    </>
  );
}

/** The TV's results: the whole map with every place, everyone's pins, and who came closest. */
export const TvReveal: NonNullable<GameUi['TvReveal']> = ({ result, players }) => {
  const rv = result.reveal as WhereaboutsReveal;
  return (
    <div className="wha wha-end">
      <WorldMap label="Every place, and everyone's pins">
        {(p) => <Everywhere rv={rv} players={players} p={p} />}
      </WorldMap>
    </div>
  );
};
