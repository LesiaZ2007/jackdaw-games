import { memo, useId, type ReactNode } from 'react';

/**
 * The Standard: a woven banner hung from a brass-tipped rail, for the outcome moment
 * (`celebrate.tsx`). The hem tells the result without color: raised in the middle for a win, a deep
 * point pulled down by the medal for a loss, level for a draw or a reveal.
 *
 * It is drawn in layers so the cloth can grow with a long name: the rail is fixed to the top, the
 * hem to the bottom, and the weave between them is a repeat. Every layer shares one 366-wide space
 * (x from 12 to 378, center 195). Colors are the `--w1`…`--w5` cloth shades, dark to pale, set per
 * outcome in celebrate.css, and the `--rail-*` metals.
 */
export type Hem = 'raised' | 'point' | 'level';

/** The bottom layer is 100 tall. Where the hem meets the sides, and its height in the middle. */
const HEMS: Record<Hem, { corner: number; middle: number }> = {
  raised: { corner: 66, middle: 42 },
  point: { corner: 14, middle: 76 },
  level: { corner: 82, middle: 82 },
};

const W = {
  ink: 'var(--w1)',
  base: 'var(--w2)',
  face: 'var(--w3)',
  lit: 'var(--w4)',
  pale: 'var(--w5)',
};
const BRASS = 'var(--rail-brass)';
const GLINT = 'var(--rail-glint)';
const IRON = 'var(--rail-iron)';

const Line = ({ d, s, w = 1, dash }: { d: string; s: string; w?: number; dash?: string }) => (
  <path d={d} fill="none" stroke={s} strokeWidth={w} strokeDasharray={dash} />
);

const diamond = (x: number, y: number, w: number, h: number) =>
  `M${x - w} ${y}l${w} ${-h} ${w} ${h} ${-w} ${h}Z`;

/** The same drawing on both sides of the center line. */
function Pair({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <g transform="translate(390 0) scale(-1 1)">{children}</g>
    </>
  );
}

export const Standard = memo(function Standard({ hem }: { hem: Hem }) {
  const id = useId();
  const { corner, middle } = HEMS[hem];
  const edge = `M51 ${corner}L195 ${middle} 339 ${corner}`;
  return (
    <>
      <svg className="jd-standard__rail" viewBox="12 0 366 40" aria-hidden="true">
        <path d="M28 16h334v9H28Z" fill="var(--rail-wood)" stroke={IRON} strokeWidth="1.4" />
        <Line d="M29 18H362" s={BRASS} w={1.6} />
        <Pair>
          <g transform="translate(29 20)">
            <path d="M-13 0L-4 -7H2L6 -4V4L2 7H-4Z" fill={BRASS} stroke={IRON} strokeWidth="1.3" />
            <path d="M-11 0H5L2 6H-4Z" fill="var(--rail-shade)" />
            <Line d="M-9 -1L-3 -5H1" s={GLINT} w={1.3} />
            <path d="M7 -7H14V7H7Z" fill={BRASS} stroke={IRON} strokeWidth="1.3" />
            <Line d="M9 -5V4" s={GLINT} w={1.5} />
          </g>
        </Pair>
      </svg>

      <div className="jd-standard__drop" aria-hidden="true">
        <svg className="jd-standard__hem" viewBox="12 0 366 100">
          {hem === 'raised' ? (
            <Pair>
              <Tassel x={54} y={corner - 2} />
            </Pair>
          ) : (
            <Fringe corner={corner} middle={middle} />
          )}
        </svg>

        <div className={`jd-standard__cloth jd-standard__cloth--${hem}`}>
          <svg
            className="jd-standard__weave"
            viewBox="12 0 366 1200"
            preserveAspectRatio="xMidYMin slice"
          >
            <defs>
              <pattern id={`${id}w`} width="4" height="4" patternUnits="userSpaceOnUse">
                <path d="M0 1H4M1 2V4M3 0V2" stroke={W.pale} opacity=".13" />
              </pattern>
              <pattern
                id={`${id}b`}
                x="54"
                width="25"
                y="6"
                height="44"
                patternUnits="userSpaceOnUse"
              >
                <Stitch y={11} gold={false} />
                <Stitch y={33} gold />
              </pattern>
            </defs>
            <path d="M50 0H340V1200H50Z" fill={W.base} />
            <Pair>
              <path d="M51 0H101L88 1200H51Z" fill={W.ink} opacity=".23" />
              <path d="M54 0H79V1200H54Z" fill={W.ink} />
              <path d="M54 0H79V1200H54Z" fill={`url(#${id}b)`} />
              <Line d="M56 0V1200M77 0V1200" s={BRASS} w={1.3} />
              <Line d="M82 0V1200" s={W.pale} dash="2 3" />
            </Pair>
            <Line d="M50 9H340" s={BRASS} w={1.2} />
            <Line d="M50 12H340" s={W.lit} dash="3 3" />
            <path d="M50 0H340V1200H50Z" fill={`url(#${id}w)`} />
            <Line d="M51 0V1200M339 0V1200" s={W.ink} w={2.5} />
          </svg>
          <svg className="jd-standard__hem" viewBox="12 0 366 100">
            <Line d={edge} s={W.ink} w={23} />
            <Line d={edge} s={BRASS} w={18} />
            <Line d={edge} s={W.base} w={15} />
            <Line d={edge} s={W.pale} w={11} dash="1 4" />
            <Line d={edge} s={W.ink} w={7} />
            <Line d={edge} s={BRASS} w={3} />
          </svg>
        </div>
      </div>

      <svg className="jd-standard__rail" viewBox="12 0 366 40" aria-hidden="true">
        <Pair>
          {[51, 92, 143].map((x, i) => (
            <g key={x} transform={`translate(${x} 20)`}>
              <path
                d={`M0 8V-2Q0 -9 5 -9H${i ? 12 : 23}q4 0 4 6V8`}
                fill={W.face}
                stroke={W.ink}
                strokeWidth="1.3"
              />
              <Line d={`M2 -6h${i ? 12 : 23}M2 3h${i ? 12 : 23}`} s={W.lit} w={2} />
              <Line d="M4 -7V7" s={BRASS} w={1.3} />
            </g>
          ))}
        </Pair>
      </svg>
    </>
  );
});

/** One stepped diamond of the border, worked in thread or in gold. */
function Stitch({ y, gold }: { y: number; gold: boolean }) {
  return (
    <g transform={`translate(12.5 ${y})`}>
      <path
        d="M0 -10H2V-7H5V-4H8V4H5V7H2V10H-2V7H-5V4H-8V-4H-5V-7H-2V-10Z"
        fill={gold ? BRASS : W.lit}
      />
      <path d={diamond(0, 0, 6, 7)} fill={W.base} />
      <path d={diamond(0, 0, 3.5, 4.5)} fill={gold ? W.pale : GLINT} />
      <path d={diamond(6, -9, 1.6, 2) + diamond(-6, -9, 1.6, 2)} fill={W.pale} />
    </g>
  );
}

/** Cut threads along the hem, a little uneven, every third one gold. */
function Fringe({ corner, middle }: { corner: number; middle: number }) {
  const threads = { cloth: '', clothLit: '', gold: '', goldLit: '' };
  for (let i = 0; i < 72; i++) {
    const x = 53 + i * 4;
    const top = middle + ((corner - middle) * Math.abs(195 - x)) / 144;
    const long = (i % 6 < 3 ? 12 : 8) + (i % 2);
    const at = top.toFixed(1);
    const thread = `M${x} ${at}v${long}`;
    const light = `M${x - 0.7} ${at}v${long}`;
    if (i % 3) {
      threads.cloth += thread;
      threads.clothLit += light;
    } else {
      threads.gold += thread;
      threads.goldLit += light;
    }
  }
  return (
    <>
      <Line d={threads.cloth} s={W.base} w={3} />
      <Line d={threads.gold} s={BRASS} w={3} />
      <Line d={threads.clothLit} s={W.lit} w={0.75} />
      <Line d={threads.goldLit} s={GLINT} w={0.75} />
    </>
  );
}

function Tassel({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className="jd-standard__tassel">
        <Line d="M0 -4V12" s={W.ink} w={3} />
        <circle cy="5" r="3.8" fill={BRASS} stroke={IRON} />
        <path d="M-3 9L-6 29Q0 32 6 29L3 9Z" fill={W.base} stroke={W.ink} />
        <Line d="M-1 11L-3 29M2 11L3 29M0 12V29" s={W.lit} />
        <Line d="M-4 10H4" s={GLINT} w={2} />
        <Line d="M-3 8H3" s={IRON} w={1.5} />
      </g>
    </g>
  );
}

/** The brass medal the player's token (or a game's emblem) sits in. */
export function Medal({ children }: { children: ReactNode }) {
  return (
    <div className="jd-standard__medal" aria-hidden="true">
      <svg viewBox="-33 -33 66 66">
        <circle r="31" cy="1.5" fill={IRON} />
        <circle r="31" fill={BRASS} stroke={IRON} strokeWidth="1.5" />
        <circle r="28" fill={W.ink} stroke={GLINT} />
      </svg>
      <span className="jd-verdict__face">{children}</span>
    </div>
  );
}
