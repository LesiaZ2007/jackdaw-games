import type { ReactNode } from 'react';
import { seatName } from '@jackdaw/cards/ui';
import { Tally, type ScreenPlayer } from '@jackdaw/ui';

/** Repeatable scatter, so the server and every phone draw the same country. */
const wobble = (i: number, k: number) => ((Math.sin(i * 127.1 + k * 311.7) * 43758.5453) % 1) * 0.5;

const peaks = [
  [40, 150, 118],
  [190, 95, 150],
  [345, 160, 105],
  [480, 70, 170],
  [650, 140, 125],
  [790, 105, 140],
  [930, 165, 100],
].flatMap(([x, y, w]) => [
  [x!, y!, w!],
  [x! + 1000, y!, w!],
]);
/** One peak: a sunlit face, a shaded face and a jagged snow cap that follows both. */
function Peak({ x, y, w }: { x: number; y: number; w: number }) {
  const at = (side: number, f: number) => [x + side * w * f, y + (300 - y) * f] as const;
  const [l1, l2, r1, r2] = [at(-1, 0.27), at(-1, 0.17), at(1, 0.3), at(1, 0.2)];
  return (
    <g>
      <path
        className="o8-lit"
        d={`M${x} ${y}L${x - w} 300H${x + w * 0.2}L${x - w * 0.08} ${y + 92}L${x + w * 0.07} ${y + 50}Z`}
      />
      <path
        className="o8-shade"
        d={`M${x} ${y}L${x + w} 300H${x + w * 0.2}L${x - w * 0.08} ${y + 92}L${x + w * 0.07} ${y + 50}Z`}
      />
      <path
        className="o8-snow"
        d={`M${x} ${y}L${l1}L${l2[0] + 8} ${l2[1] + 4}L${x - w * 0.05} ${y + 58}L${x + w * 0.05} ${y + 34}Z`}
      />
      <path
        className="o8-ice"
        d={`M${x} ${y}L${r1}L${r2[0] - 4} ${r2[1] + 2}L${x + w * 0.1} ${y + 52}L${x + w * 0.05} ${y + 34}Z`}
      />
    </g>
  );
}
const ridge = (base: number, height: number, k: number) => {
  const points = Array.from({ length: 21 }, (_, i) => {
    const n = i % 20;
    return `${i * 50} ${base - height * (0.5 + wobble(n, k))}`;
  });
  const second = points.slice(1).map((p) => `${Number(p.split(' ')[0]) + 1000} ${p.split(' ')[1]}`);
  return `M${[...points, ...second].join('L')}V320H0Z`;
};
const pines = Array.from({ length: 46 }, (_, i) => {
  const x = i * 21.7 + wobble(i, 3) * 26;
  const h = 34 + wobble(i, 5) * 44;
  return [x, x + 1000].map((at) => {
    const tier = (top: number, half: number) =>
      `M${at} ${304 - h + top}L${at + half} ${304 - h + top + h * 0.42}H${at - half}Z`;
    return tier(0, h * 0.17) + tier(h * 0.22, h * 0.24) + tier(h * 0.48, h * 0.31);
  });
})
  .flat()
  .join('');

export function Country() {
  return (
    <>
      <svg className="o8-sky" viewBox="0 0 1000 300" preserveAspectRatio="xMidYMax slice">
        <circle className="o8-sun" r="58" />
        <circle className="o8-bite" r="50" />
        {[
          [120, 60, 150],
          [610, 44, 210],
          [360, 92, 120],
          [830, 82, 130],
        ].map(([x, y, w]) => (
          <path
            key={x}
            className="o8-cloud"
            d={`M${x} ${y}h${w}a7 7 0 0 1 0 14h-${w! * 0.4}a6 6 0 0 0 0 12h${w! * 0.2}a6 6 0 0 1 0 12h-${w! * 0.55}a6 6 0 0 1 0-12h${w! * 0.05}a6 6 0 0 0 0-12h-${w! * 0.3}a7 7 0 0 1 0-14`}
          />
        ))}
      </svg>
      {(
        [
          ['far', peaks.map(([x, y, w]) => <Peak key={x} x={x!} y={y!} w={w!} />)],
          ['mid', <path key="m" className="o8-hill" d={ridge(280, 70, 1)} />],
          [
            'near',
            [
              <path key="n" className="o8-wood" d={ridge(306, 34, 2)} />,
              <path key="p" className="o8-wood" d={pines} />,
            ],
          ],
        ] as [string, ReactNode][]
      ).map(([layer, art]) => (
        <div key={layer} className={'o8-layer o8-' + layer}>
          <svg viewBox="0 0 2000 300">{art}</svg>
        </div>
      ))}
    </>
  );
}

/** The table as a train: a car each, a lit window per card, and an engine at the end play runs to. */
export function Train({
  ids,
  players,
  me,
  counts,
  scores,
  turn,
  step,
}: {
  ids: string[];
  players: ScreenPlayer[];
  me?: string;
  counts: Record<string, number>;
  scores?: Record<string, number>;
  turn?: string;
  step: number;
}) {
  return (
    <div className="jdck-seats o8-train" data-step={step} data-long={ids.length > 5}>
      {ids.map((id) => (
        <div
          key={id}
          className="o8-car"
          data-piece={id}
          data-count={id === me ? undefined : counts[id]}
          data-active={turn === id}
        >
          <div className="o8-windows" aria-hidden="true">
            {Array.from({ length: Math.min(10, Math.max(5, counts[id]!)) }, (_, i) => (
              <i key={i} data-lit={i < counts[id]!} />
            ))}
          </div>
          <b>
            <Tally value={counts[id]!} />
          </b>
          <span>{seatName(players, id, me)}</span>
          {scores && <small>{scores[id]} pts</small>}
        </div>
      ))}
      <svg
        key={step}
        className="o8-engine"
        viewBox="0 0 60 60"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path className="o8-body" d="M0 0H14Q44 2 58 38V60H0Z" />
        <path className="o8-glass" d="M8 10H18Q34 13 42 28H8Z" />
        <path className="o8-stripe" d="M0 38H58V47H0Z" />
        <circle className="o8-lamp" cx="50" cy="52" r="3.4" />
      </svg>
    </div>
  );
}
