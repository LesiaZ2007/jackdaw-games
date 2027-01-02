import { memo, useId } from 'react';
import { PIPE_R, RAIL, type HoleDef, type Point, type Rect, type Place } from '../courses';
import { CupHole, upFor } from './solids';

const palette = {
  Lawn: ['#fff9de', '#eb6288', '#865464', '#379e5e'],
  Pier: ['#ff785e', '#ffe6ab', '#943e41', '#1a9e98'],
  Snow: ['#df4239', '#ffb384', '#842f3d', '#4c82bd'],
} as const;
const ink = '#183446';
const path = (points: Point[]) => 'M' + points.map((p) => p.x + ',' + p.y).join('L') + 'Z';
const position = (p: Point, land: boolean) =>
  'translate(' + p.x + ' ' + p.y + ') rotate(' + (land ? -90 : 0) + ')';
const seq = (n: number) => Array.from({ length: n }, (_, i) => i);
const bounds = ({ x, y, w, h }: Rect) => ({ x, y, width: w, height: h });

function Flower({ color }: { color: string }) {
  return (
    <g>
      <path d="M-2 2Q-18 -6 -16 5Q-12 17 0 6Q14 16 17 1Q6 -3 -2 2" fill="#28643d" />
      {seq(5).map((i) => (
        <circle key={i} transform={'rotate(' + 72 * i + ')'} cy="-6" r="5.5" fill={color} />
      ))}
      <circle r="4.5" fill="#f4a62b" />
    </g>
  );
}
function Round({ place }: { place: Place }) {
  return (
    <>
      <circle cx="9" cy="10" r="41" fill={ink} opacity=".28" />
      {place === 'Lawn' ? (
        <>
          <circle r="40" fill="#174e3e" />
          <circle cy="-5" r="38" fill="#287b48" />
          <ellipse cx="-5" cy="-12" rx="32" ry="29" fill="#57a840" />
          <path d="M-34 -9Q-32 -34 -6 -38Q7 -38 12 -32Q-16 -31 -34 -9" fill="#b0d950" />
          <path
            d="M-22 -12l4 4 6-9M6 -21l5 4 5-6M0 6l4 4 7-7"
            fill="none"
            stroke="#96cf48"
            strokeWidth="5"
            strokeLinecap="round"
          />
        </>
      ) : place === 'Pier' ? (
        <>
          <circle r="41" fill="#943331" />
          <circle cy="-4" r="38" fill="#ff593d" />
          <circle
            cy="-7"
            r="29"
            fill="none"
            stroke="#fff6d7"
            strokeWidth="14"
            strokeDasharray="23 22.55"
            transform="rotate(23 0 -7)"
          />
          <circle cy="-7" r="17" fill="#c7332d" />
          <circle cy="-9" r="11" fill="#ffb136" stroke={ink} strokeWidth="4" />
          <path d="M-5 -12q3 -6 9 -3" stroke="#fff" strokeWidth="4" fill="none" />
        </>
      ) : (
        <>
          <circle r="40" fill="#839fc9" />
          <circle cx="-2" cy="-5" r="38" fill="#d9eeff" />
          <circle cx="-8" cy="-10" r="31" fill="#fffeff" />
          <path
            d="M10 17l6 -3m5 -7 2 -5M5 24h3"
            stroke="#a4c1dc"
            strokeWidth="4"
            strokeLinecap="round"
          />
        </>
      )}
    </>
  );
}
function Pine() {
  return (
    <>
      <ellipse cy="25" cx="13" rx="46" ry="28" fill={ink} opacity=".22" />
      <rect x="-8" y="8" width="16" height="38" rx="5" fill="#764238" />
      {[0, 1, 2].map((i) => (
        <g key={i} transform={'translate(0 ' + (21 - i * 26) + ') scale(' + (1 - i * 0.19) + ')'}>
          <path d="M0 -58Q-12 -21 -48 6Q-23 24 0 18Q32 21 48 6Q13 -22 0 -58" fill="#155561" />
          <path
            d="M0 -65Q-13 -23 -45 -1Q-43 10 -26 3Q-10 16 0 6Q15 15 29 3Q47 11 45 -1Q16 -26 0 -65"
            fill="#bad9ef"
          />
          <path
            d="M0 -65Q-13 -23 -45 -1Q-35 7 -22 -6Q-9 5 1 -3Q14 2 23 -4Q7 -21 0 -65"
            fill="#fff"
          />
        </g>
      ))}
    </>
  );
}
function Post() {
  return (
    <>
      <circle r="29" cx="6" cy="10" fill={ink} opacity=".3" />
      <rect x="-25" y="-12" width="50" height="38" rx="13" fill="#76493a" />
      <path d="M-25 5Q0 22 25 5M-25 14Q0 30 25 14" fill="none" stroke="#ffcf87" strokeWidth="6" />
      <ellipse cy="-12" rx="26" ry="19" fill="#dc9257" stroke="#814732" strokeWidth="4" />
      <ellipse cy="-12" rx="14" ry="10" fill="none" stroke="#a96440" strokeWidth="3" />
    </>
  );
}
function Lighthouse() {
  return (
    <>
      <ellipse cx="11" cy="37" rx="51" ry="22" fill={ink} opacity=".24" />
      <path
        d="M-38 34L-24 -45H24L38 34Q3 54 -38 34"
        stroke="#914035"
        strokeWidth="4"
        fill="#fff9e4"
      />
      <path d="M-30 -13Q0 -1 30 -13L34 10Q0 22 -34 10Z" fill="#f24936" />
      <path d="M19 -40L26 39L38 34L24 -45" fill={ink} opacity=".2" />
      <path d="M-9 42V29a9 9 0 0 1 18 0V42" fill={ink} />
      <path d="M-23 -48V-79H23V-48" fill="#ffce51" stroke={ink} strokeWidth="6" />
      <path d="M-9 -77V-49M9 -77V-49M-35 -46H35" stroke={ink} strokeWidth="6" />
      <path d="M-33 -79L0 -102L33 -79Z" fill="#f34f3f" stroke="#973735" strokeWidth="4" />
      <circle cy="-102" r="5" fill={ink} />
    </>
  );
}
function Scenery({ place, first }: { place: Place; first: boolean }) {
  if (place === 'Pier') return first ? <Lighthouse /> : <Post />;
  if (place === 'Snow')
    return (
      <>
        <Pine />
        <g transform="translate(39 32) scale(.55)">
          <Pine />
        </g>
      </>
    );
  return (
    <>
      <Round place="Lawn" />
      {['#fffbe0', '#ff7397', '#fffbe0'].map((color, i) => (
        <g
          key={i}
          transform={'translate(' + (i * 24 - 18) + ' ' + (i === 1 ? 47 : 33) + ') scale(1.16)'}
        >
          <Flower color={color} />
        </g>
      ))}
    </>
  );
}

export const Ground = memo(function Ground({
  hole,
  landscape,
}: {
  hole: HoleDef;
  landscape: boolean;
}) {
  const uid = useId();
  const url = (key: string) => 'url(#' + uid + key + ')';
  const [paint, cap, side, turf] = palette[hole.place];
  const up = upFor(landscape);
  const shape = path(hole.outline) + (hole.island ? path(hole.island) : '');
  const rails =
    shape +
    hole.walls
      .slice(hole.outline.length + (hole.island?.length ?? 0))
      .map((w) => 'M' + w.x1 + ' ' + w.y1 + 'L' + w.x2 + ' ' + w.y2)
      .join('');
  return (
    <>
      <defs>
        <pattern id={uid + 't'} width="256" height="256" patternUnits="userSpaceOnUse">
          <rect width="256" height="256" fill={turf} />
          <image
            href={'/games/minigolf/turf-' + hole.place.toLowerCase() + '.webp'}
            width="256"
            height="256"
          />
          <rect width="256" height="256" className="mgolf-night" />
        </pattern>
        <pattern id={uid + 'sea'} width="108" height="88" patternUnits="userSpaceOnUse">
          <rect width="108" height="88" fill="var(--mg-sea)" />
          <path
            d="M5 21q10 -10 20 0t20 0M51 65q11 -10 22 0t22 0"
            stroke="#a8eaff"
            strokeWidth="4"
            fill="none"
            strokeLinecap="round"
            opacity=".74"
          />
          <path d="M74 15h17M17 52h12" stroke="#58ccfa" strokeWidth="6" strokeLinecap="round" />
        </pattern>
        <pattern
          id={uid + 'ice'}
          width="150"
          height="150"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(36)"
        >
          <rect width="150" height="150" fill="#89d9f6" fillOpacity=".83" />
          <path d="M27 0V150M95 0V150" stroke="#e3feff" strokeWidth="21" opacity=".55" />
          <path d="M49 0V150M126 0V150" stroke="#fff" strokeWidth="6" opacity=".75" />
        </pattern>
        <clipPath id={uid + 'play'}>
          <path d={shape} clipRule="evenodd" />
        </clipPath>
      </defs>
      {hole.scenery.map((p, i) => (
        <g
          key={i}
          transform={
            position(p, landscape) + ' scale(' + (hole.place === 'Pier' && !i ? 0.72 : 0.88) + ')'
          }
        >
          <Scenery place={hole.place} first={!i} />
        </g>
      ))}
      <path d={shape} fillRule="evenodd" fill={url('t')} />
      <g clipPath={url('play')}>
        {hole.terrace && (
          <>
            <rect width={hole.w} height={hole.terrace} fill="#f5ffb0" opacity=".16" />
            <path
              d={'M0 ' + hole.terrace + 'H' + hole.w}
              stroke="#124455"
              strokeWidth="15"
              opacity=".52"
            />
            <path d={'M0 ' + (hole.terrace - 6) + 'H' + hole.w} stroke="#fffbdc" strokeWidth="4" />
          </>
        )}
        {hole.bowl && (
          <g transform={position(hole.cup, landscape)}>
            {[1, 0.78, 0.56, 0.34].map((scale) => (
              <circle
                key={scale}
                r={hole.bowl! * scale}
                fill="#18367a"
                fillOpacity=".14"
                stroke="#c0f8ff"
                strokeOpacity=".68"
                strokeWidth="3"
              />
            ))}
            {seq(8).map((i) => (
              <path
                key={i}
                d={'M-9 ' + (13 - hole.bowl!) + 'l9 11 9 -11'}
                transform={'rotate(' + 45 * i + ')'}
                stroke="white"
                strokeWidth="4"
                fill="none"
              />
            ))}
          </g>
        )}
        {hole.ice.map((a, i) => (
          <rect key={i} {...bounds(a)} rx="14" fill={url('ice')} stroke="#edffff" strokeWidth="4" />
        ))}
        {hole.slopes.map((a, i) => (
          <g key={i}>
            <rect
              {...bounds(a)}
              rx="9"
              fill={a.boost ? '#ffb32f' : '#c0feda'}
              fillOpacity={a.boost ? 1 : 0.38}
              stroke={a.boost ? '#96422a' : '#e4ffe6'}
              strokeWidth="4"
            />
            <g
              transform={
                'translate(' +
                (a.x + a.w / 2) +
                ' ' +
                (a.y + a.h / 2) +
                ') rotate(' +
                (Math.atan2(a.ay, a.ax) * 180) / Math.PI +
                ')'
              }
            >
              {[-1, 0, 1].map((k) => (
                <path
                  key={k}
                  d="M-8 -26L9 0 -8 26"
                  transform={'translate(' + k * 24 + ' 0)'}
                  fill="none"
                  stroke={a.boost ? '#b24221' : '#144e55'}
                  strokeWidth={a.boost ? 11 : 7}
                  strokeLinejoin="round"
                />
              ))}
            </g>
          </g>
        ))}
        {hole.rough.map((a, i) => {
          const cols = Math.round(a.w / 36),
            rows = Math.round(a.h / 34);
          return (
            <g key={i}>
              <rect {...bounds(a)} rx="15" fill="#675038" stroke="#77402f" strokeWidth="5" />
              {seq(cols * rows).map((j) => (
                <g
                  key={j}
                  transform={position(
                    {
                      x: a.x + (((j % cols) + 0.5) * a.w) / cols,
                      y: a.y + ((Math.floor(j / cols) + 0.5) * a.h) / rows,
                    },
                    landscape,
                  )}
                >
                  <Flower color={['#ff80a1', '#fff6c1', '#ffbd39'][(j + i) % 3]!} />
                </g>
              ))}
            </g>
          );
        })}
        <g stroke="#104f74" strokeWidth="6" fill={url('sea')}>
          {hole.water.map((a, i) => (
            <rect key={i} {...bounds(a)} />
          ))}
          {hole.waterCircles.map((c, i) => (
            <circle key={i} cx={c.x} cy={c.y} r={c.r} />
          ))}
        </g>
        {hole.bridge && (
          <g transform={'translate(' + hole.bridge.x + ' ' + hole.bridge.y + ')'}>
            {seq(9).map((i) => (
              <rect
                key={i}
                y={i * 22}
                width={hole.bridge!.w}
                height="22"
                fill={i % 2 ? '#edab63' : '#ffce85'}
                stroke="#905736"
                strokeWidth="3"
              />
            ))}
          </g>
        )}
        {hole.pipe &&
          [hole.pipe.entry, hole.pipe.exit].map((p, i) => (
            <g key={i} transform={'translate(' + p.x + ' ' + p.y + ')'}>
              <circle r={PIPE_R + 8} transform={up(5, 7)} fill={ink} opacity=".4" />
              <circle r={PIPE_R + 5} fill="#13293d" stroke="#ffb435" strokeWidth="13" />
              <circle r={PIPE_R + 9} stroke="#fff7b7" strokeWidth="3" fill="none" />
              <path
                d="M-16 4L0 -10L16 4"
                transform={i ? 'translate(0 -58)' : ''}
                stroke={i ? '#fff' : '#ffbd39'}
                strokeWidth="9"
                fill="none"
              />
            </g>
          ))}
      </g>
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path
          d={rails}
          stroke={ink}
          opacity=".32"
          strokeWidth={2 * RAIL + 6}
          transform={up(6, 8)}
        />
        <path d={rails} stroke={side} strokeWidth={2 * RAIL + 4} />
        <path d={rails} stroke={side} strokeWidth={2 * RAIL + 4} transform={up(0, -6)} />
        <path d={rails} stroke={paint} strokeWidth={2 * RAIL} transform={up(0, -7)} />
        <path d={rails} stroke={cap} strokeWidth="5" transform={up(0, -9)} />
        <circle
          cx={hole.tee.x}
          cy={hole.tee.y}
          r="29"
          stroke="#fff"
          strokeWidth="3"
          strokeDasharray="12 6"
          opacity=".8"
        />
      </g>
      {hole.bumpers.map((b, i) => (
        <g key={i} transform={position(b, landscape) + ' scale(' + b.r / 40 + ')'}>
          <Round place={hole.place} />
        </g>
      ))}
      <CupHole cup={hole.cup} landscape={landscape} id={uid + 'cup'} />
    </>
  );
});
