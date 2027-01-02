'use client';
import { createContext, useContext, type ReactNode } from 'react';
import { Shuffle } from '@jackdaw/ui';
import { face, label, suit, type Code, type Play, type Suit } from '..';

export interface Skin {
  back?: ReactNode;
  courts?: (card: Code) => ReactNode;
}
export const DeckSkin = createContext<Skin>({});
const pip = {
  h: 'M0 10C-2 7-11 2-10-5Q-8-12 0-7Q8-12 10-5C11 2 2 7 0 10',
  s: 'M0-11C-3-7-14-1-9 5Q-6 9-1 5L-4 11H4L1 5Q6 9 9 5C14-1 3-7 0-11',
  c: 'M-4-2A5.4 5.4 0 1 1 4-2A5 5 0 1 1 1 5L4 11H-4L-1 5A5 5 0 1 1-4-2',
  d: 'M0-12Q3-5 9 0Q3 5 0 12Q-3 5-9 0Q-3-5 0-12',
};
export function Pip({ kind }: { kind: Suit }) {
  return (
    <svg viewBox="-12 -12 24 24" aria-hidden="true">
      <path fill="currentColor" d={pip[kind]} />
    </svg>
  );
}
// The crown, white mantle and feathered cap distinguish the three silhouettes.
export function Court({ card }: { card: Code }) {
  const king = card[0] === 'K',
    queen = card[0] === 'Q';
  const ink = 'var(--jdck-ink,var(--sable))',
    paper = 'var(--jdck-paper,var(--on-fill))',
    trim = 'var(--jdck-trim,var(--azure))';
  return (
    <g
      stroke={ink}
      strokeWidth="2.2"
      strokeLinejoin="round"
      strokeLinecap="round"
      fill={ink}
      transform={queen ? 'translate(100 0) scale(-1 1)' : undefined}
    >
      <path d="M17 106Q16 84 35 74L43 54Q34 52 21 58Q28 40 44 40C52 22 79 31 79 49L74 65L82 78Q90 89 83 106Z" />
      <path fill={trim} d="M44 40Q30 39 19 56L41 51L48 46Z" />
      <path d="M23 53L43 46" fill="none" />
      <path
        fill={queen ? paper : trim}
        d="M70 38Q87 47 74 65L80 74L69 70L69 79L55 66Q75 64 70 38Z"
      />
      <circle cx="54" cy="44" r="6" fill={paper} />
      <circle cx="53" cy="44" r="2.4" stroke="none" />
      <path
        stroke={paper}
        strokeWidth="1.7"
        fill="none"
        d="M46 37Q53 34 61 38M44 56L49 60M49 54L55 59"
      />
      {king ? (
        <g fill={trim}>
          <path d="M42 33L36 13L52 23L59 8L66 23L82 13L76 34Q57 28 42 33Z" />
          <path d="M42 27Q60 23 77 28" fill="none" />
          <circle cx="59" cy="20" r="3" fill="var(--jdck-red,var(--gules))" />
        </g>
      ) : queen ? (
        <g fill={trim}>
          <path d="M42 34Q43 20 58 13Q74 19 78 34L60 28Z" />
          <path d="M58 11L65 21L58 30L51 21Z" fill="var(--jdck-red,var(--gules))" />
          {[44, 72].map((x) => (
            <circle key={x} cx={x} cy="22" r="4" fill={paper} />
          ))}
        </g>
      ) : (
        <g fill={trim}>
          <path d="M64 28Q62 9 91 8Q88 26 64 28ZM66 26L84 13" fill={paper} />
          <path d="M34 34Q44 12 68 25L80 36Q50 29 34 34Z" />
        </g>
      )}
      <path fill="var(--jdck-red,var(--gules))" d="M15 106Q16 80 34 71L54 94L76 72Q91 77 88 106Z" />
      <path fill={queen ? paper : trim} d="M34 67Q42 75 54 76L77 68L80 76L54 99L28 75Z" />
      <path
        stroke={ink}
        fill="none"
        d="M34 74L54 91L74 75M25 96L31 88L37 98L41 94M69 95L76 88L83 99"
      />
      <circle cx="54" cy="89" r="6.5" fill={paper} />
      <path
        d={pip[suit(card)]}
        transform="translate(54 89) scale(.42)"
        fill="currentColor"
        stroke="none"
      />
      <path d="M15 106H88" strokeWidth="4" />
    </g>
  );
}
function Pips({ card }: { card: Code }) {
  const n = Number(face(card)) || 1;
  const rows = n === 10 || n === 9 ? [28, 56, 84, 112] : n >= 6 ? [28, 70, 112] : [28, 112];
  const middle: Record<number, number[]> = {
    1: [70],
    2: [28, 112],
    3: [28, 70, 112],
    5: [70],
    7: [49],
    8: [49, 91],
    9: [70],
    10: [42, 98],
  };
  const points = [
    ...(middle[n] ?? []).map((y) => [50, y] as const),
    ...(n >= 4 ? rows.flatMap((y) => [33, 67].map((x) => [x, y] as const)) : []),
  ];
  return points.map(([x, y]) => (
    <path
      key={x + '-' + y}
      d={pip[suit(card)]}
      transform={`translate(${x} ${y}) scale(${n === 1 ? 2.35 : n >= 8 ? 0.81 : 1}) rotate(${y > 70 ? 180 : 0})`}
    />
  ));
}
export function Card({
  card,
  back,
  courts,
  from,
  travel = true,
}: Skin & { card?: Code; from?: string; travel?: boolean }) {
  const skin = useContext(DeckSkin);
  return (
    <span
      className="jdck-card"
      data-piece={travel ? card : undefined}
      data-from={from}
      data-red={card && 'hd'.includes(suit(card))}
      role="img"
      aria-label={card ? label(card) : 'Face down'}
    >
      <svg viewBox="0 0 100 140" fill="currentColor" aria-hidden="true">
        {card ? (
          <>
            {['', 'rotate(180 50 70)'].map((transform) => (
              <g key={transform} transform={transform}>
                <text
                  x="14"
                  y="25"
                  textAnchor="middle"
                  fontSize="27"
                  fontWeight="800"
                  textLength={card[0] === 'T' ? 23 : 16}
                  lengthAdjust="spacingAndGlyphs"
                >
                  {face(card)}
                </text>
                <path d={pip[suit(card)]} transform="translate(14 38) scale(.91)" />
              </g>
            ))}
            {'JQK'.includes(card[0]!) ? (
              <g transform="translate(7 6) scale(.84)">
                {(courts ?? skin.courts)?.(card) ?? <Court card={card} />}
              </g>
            ) : (
              <Pips card={card} />
            )}
          </>
        ) : (
          <>
            <rect x="5" y="5" width="90" height="130" rx="4" fill="var(--jdck-back,var(--azure))" />
            {back ?? skin.back ?? (
              <path
                d="M50 12L89 70L50 128L11 70Z M50 33L74 70L50 107L26 70Z"
                fill="none"
                stroke="var(--jdck-paper,var(--on-fill))"
                strokeWidth="3"
              />
            )}
          </>
        )}
      </svg>
    </span>
  );
}
export function Pile({
  count,
  card,
  from,
  fresh,
}: {
  count: number;
  card?: Code;
  from?: string;
  /** Names the deal while nobody has played to it yet: the pack shuffles itself once. */
  fresh?: string;
}) {
  return (
    <span className="jdck-pile" data-piece={card ? undefined : 'stock'}>
      {count > 1 && <i />}
      {count > 0 ? <Card card={card} from={from} /> : <span className="jdck-empty" />}
      {fresh && <Shuffle key={fresh} on card={<Card travel={false} />} />}
    </span>
  );
}
export function Trick({ plays, name }: { plays: Play[]; name: (id: string) => string }) {
  return (
    <div className="jdck-trick">
      {plays.map(({ card, by }) => (
        <span key={by}>
          <Card card={card} from={by} />
          <b>{name(by)}</b>
        </span>
      ))}
    </div>
  );
}
