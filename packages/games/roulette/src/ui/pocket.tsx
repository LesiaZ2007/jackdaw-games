import { Burst, Token, type ScreenPlayer } from '@jackdaw/ui';
import { pocketColor, WHEEL_ORDER } from '../rules';
import { f, flat, wedge } from './wheel';

/*
 * The result of a spin: a slice of the wheel slides past and stops, the ball drops, and the pocket
 * it chose rises out of the rim in its own color. Who sits on the rim says how it went for you:
 * the king when you're up, the one losing his hold when you're down.
 */
const CX = 220;
const CY = 640;
const STEP = 10.6;
const RIM = 462;
const OUT = 446;
const IN = 356;
const SINK = 312;
const SPREAD = 26.3;

export type Fate = 'win' | 'loss' | 'draw' | 'reveal';

const INK = { red: 'madder', black: 'slate', green: 'zero' } as const;
const WORD = { red: 'Red', black: 'Black', green: 'Zero' } as const;

export function PocketResult({
  pocket,
  fate,
  line,
  note,
  player,
  tv,
}: {
  pocket: number;
  fate: Fate;
  /** What it did to the chips: "+35 chips". */
  line: string;
  note?: string;
  player?: ScreenPlayer;
  tv?: boolean;
}) {
  const color = pocketColor(pocket);
  const at = WHEEL_ORDER.indexOf(pocket);
  const n = WHEEL_ORDER.length;
  // Enough neighbors, in the wheel's real order, to slide past before it stops.
  const near = Array.from({ length: 13 }, (_, i) => i - 9);
  const [bx, by] = flat((IN + SINK) / 2 + 2, 0);
  return (
    <div className="rlt-pocket" data-fate={fate} data-tv={tv || undefined} role="status">
      <h2 className="sr-only">
        {color === 'green' ? 'Zero' : `${pocket} ${WORD[color]}`}. {line}
      </h2>
      <div className="rlt-pocket__wheel">
        {fate === 'win' && <Burst />}
        <svg
          viewBox={fate === 'win' || fate === 'loss' ? '0 0 440 366' : '0 158 440 208'}
          aria-hidden="true"
        >
          <defs>
            <clipPath id="rlt-pocket-fan">
              <path d={wedge(SINK - 12, OUT, -SPREAD, SPREAD)} />
            </clipPath>
          </defs>
          {fate === 'win' && (
            <image
              className="rlt-pocket__rider"
              href="/games/roulette/reign.webp"
              x={CX - 88}
              y="-2"
              width="176"
              height="186"
            />
          )}
          <g transform={`translate(${CX} ${CY})`}>
            <path
              d={wedge(SINK - 26, RIM, -SPREAD - 1.6, SPREAD + 1.6)}
              className="rlt-pocket__wood"
            />
            <g clipPath="url(#rlt-pocket-fan)">
              <g className="rlt-pocket__turn">
                {near.map((d) => {
                  const num = WHEEL_ORDER[(((at + d) % n) + n) % n]!;
                  const [tx, ty] = flat((OUT + IN) / 2, d * STEP);
                  const a = (d - 0.5) * STEP;
                  const b = (d + 0.5) * STEP;
                  return (
                    <g key={d}>
                      <path
                        d={wedge(SINK - 14, IN, a, b)}
                        className={`rlt-floor is-${INK[pocketColor(num)]}`}
                      />
                      <path
                        d={wedge(IN, OUT, a, b)}
                        className={`rlt-cell is-${INK[pocketColor(num)]}`}
                      />
                      <text
                        transform={`translate(${f(tx)} ${f(ty)}) rotate(${f(d * STEP)})`}
                        textAnchor="middle"
                        dominantBaseline="central"
                        className="rlt-num"
                      >
                        {num}
                      </text>
                    </g>
                  );
                })}
              </g>
            </g>
            <g className="rlt-pocket__up">
              <path
                d={wedge(IN - 8, OUT + 22, -STEP * 0.72, STEP * 0.72)}
                className={`rlt-cell is-${INK[color]}`}
              />
              <path
                d={wedge(IN - 1, OUT + 15, -STEP * 0.64, STEP * 0.64)}
                className="rlt-pocket__line"
              />
              <text
                y={-(OUT + IN) / 2 - (color === 'green' ? 6 : 18)}
                textAnchor="middle"
                dominantBaseline="central"
                className="rlt-pocket__num"
              >
                {pocket}
              </text>
              {color !== 'green' && (
                <text y={-IN - 13} textAnchor="middle" className="rlt-pocket__word">
                  {WORD[color]}
                </text>
              )}
            </g>
            <g transform={`translate(${f(bx)} ${f(by)})`}>
              <g className="rlt-pocket__ball">
                <circle r="15" className="rlt-ball" />
                <circle cx="-4.5" cy="-5" r="3.4" className="rlt-ball__glint" />
              </g>
            </g>
          </g>
          {fate === 'loss' && (
            <image
              className="rlt-pocket__rider is-falling"
              href="/games/roulette/fall.webp"
              x="286"
              y="42"
              width="150"
              height="150"
            />
          )}
        </svg>
      </div>
      <p className="rlt-pocket__line-text">
        {player && <Token avatar={player.avatar} size={tv ? 76 : 44} />}
        <b>{line}</b>
      </p>
      {note && <p className="rlt-pocket__note">{note}</p>}
    </div>
  );
}
