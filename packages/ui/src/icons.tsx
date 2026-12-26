import type { ReactNode, SVGProps } from 'react';

/**
 * Line icons in the house style (2.2–3.4 rounded strokes in currentColor), the game emblems,
 * and the bird mark.
 */
type IconProps = SVGProps<SVGSVGElement> & { size?: number | string };

function svg(viewBox: string, children: ReactNode, { size, ...rest }: IconProps) {
  return (
    <svg
      viewBox={viewBox}
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  );
}

const stroke = (w: number) => ({
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: w,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
});

/**
 * The Jackdaw mark: "Black bird" by OpenMoji (openmoji.org), line variant, CC BY-SA 4.0.
 * Lines take the current color, so it is ink by day and cream in dark mode. Pass a heavier
 * `weight` when drawing it small.
 */
export function BirdMark({ weight = 2.2, ...props }: IconProps & { weight?: number }) {
  return svg(
    '7 10 56 56',
    <>
      <g {...stroke(weight)}>
        <path d="M32.625 55.625 L37 54" />
        <path d="m31.625,40.875s8.375-1.875,11.375-11.875" />
        <path d="m41,22s3-9,11-4c0,0,8.25.75,8.625,3.375,0,0-7.625,1.625-9.625,5.625s3,7-5.125,15.625c0,0-3.875,4.375-9.875,4.375l-1,2,2,5,6,1" />
        <path d="m10.125,46.875s24.875-22.875,32.875-21.875,2,13.25-5.5,17.625-27.375,4.25-27.375,4.25Z" />
      </g>
      <circle cx="49.6" cy="20.6" r="1.7" fill="currentColor" />
    </>,
    { className: 'jd-mark', ...props },
  );
}

export const Icon = {
  people: (p: IconProps) =>
    svg(
      '0 0 24 24',
      <g {...stroke(2.2)}>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20c.8-4 3.3-6 6.5-6s5.7 2 6.5 6M16 4.8a3.5 3.5 0 0 1 0 6.4M18.5 14.5c1.6.9 2.6 2.7 3 5.5" />
      </g>,
      p,
    ),
  clock: (p: IconProps) =>
    svg(
      '0 0 24 24',
      <g {...stroke(2.2)}>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3.5 2" />
      </g>,
      p,
    ),
  tv: (p: IconProps) =>
    svg(
      '0 0 24 24',
      <g {...stroke(2.2)}>
        <rect x="3" y="5" width="18" height="12" rx="1" />
        <path d="M8 21h8M12 17v4" />
      </g>,
      p,
    ),
  chat: (p: IconProps) =>
    svg('0 0 24 24', <path d="M4 5h16v11H10l-5 4v-4H4z" {...stroke(2.2)} />, p),
  share: (p: IconProps) =>
    svg(
      '0 0 24 24',
      <g {...stroke(2.2)}>
        <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z" />
        <path d="M14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2" />
      </g>,
      p,
    ),
  stats: (p: IconProps) =>
    svg(
      '0 0 24 24',
      <g {...stroke(2.2)}>
        <path d="M5 3h11l3 3v15H5z" />
        <path d="M8 9h8M8 13h8M8 17h5" />
      </g>,
      p,
    ),
  back: (p: IconProps) => svg('0 0 24 24', <path d="M15 5l-7 7 7 7" {...stroke(2.4)} />, p),
  close: (p: IconProps) => svg('0 0 24 24', <path d="M6 6l12 12M18 6L6 18" {...stroke(2.4)} />, p),
  down: (p: IconProps) => svg('0 0 24 24', <path d="M6 9l6 6 6-6" {...stroke(2.4)} />, p),
  plus: (p: IconProps) => svg('0 0 24 24', <path d="M12 5v14M5 12h14" {...stroke(2.4)} />, p),
  copy: (p: IconProps) =>
    svg(
      '0 0 24 24',
      <g {...stroke(2.2)}>
        <rect x="8" y="8" width="12" height="12" />
        <path d="M16 8V4H4v12h4" />
      </g>,
      p,
    ),
  edit: (p: IconProps) =>
    svg(
      '0 0 24 24',
      <g {...stroke(2.4)}>
        <path d="M4 20l1-5L15.5 4.5l4 4L9 19z" />
        <path d="M13 7l4 4" />
      </g>,
      p,
    ),
  /** Host badge: a crown */
  host: (p: IconProps) =>
    svg('0 0 32 32', <path d="M6 24L7.5 10l5.5 7 3-9 3 9 5.5-7L26 24z" {...stroke(2.8)} />, p),
  fleuron: (p: IconProps) =>
    svg(
      '0 0 22 22',
      <g {...stroke(1.6)}>
        <path d="M3 19V9c0-3 3-6 6-6h10" />
        <path d="M7 15c0-4 4-8 8-8" />
        <circle cx="11" cy="11" r="1.6" fill="currentColor" />
      </g>,
      p,
    ),
};

/** Game emblems, drawn on 64×64. A game's box lid shows one of these. */
export const GLYPHS: Record<string, ReactNode> = {
  aviary: (
    <g {...stroke(3)}>
      <path d="M8 54h48v5H8zM13 54Q35 47 33 28L19 34L6 38Q8 22 20 19L23 7L30 14L42 5L40 14Q57 22 51 54M29 46Q42 40 45 28M11 29L19 26" />
      <circle cx="26" cy="21" r="1.7" fill="currentColor" />
    </g>
  ),
  stones: (
    <g {...stroke(2.6)}>
      <path d="M6 6H58V58H6ZM6 19H23M41 19H58M6 32H10M28 32H58M6 45H36M54 45H58M19 6V23M19 41V58M32 6V10M32 28V58M45 6V36M45 54V58" />
      <circle cx="32" cy="19" r="8" />
      <circle cx="19" cy="32" r="8" fill="currentColor" />
      <circle cx="45" cy="45" r="8" fill="currentColor" />
    </g>
  ),
  pits: (
    <g {...stroke(2.8)}>
      <rect x="3" y="15" width="58" height="34" rx="8" />
      <ellipse cx="10.5" cy="32" rx="3.5" ry="10" fill="currentColor" />
      <ellipse cx="53.5" cy="32" rx="3.5" ry="10" />
      <circle cx="22" cy="25" r="4" fill="currentColor" />
      <circle cx="32" cy="25" r="4" />
      <circle cx="42" cy="25" r="4" fill="currentColor" />
      <circle cx="22" cy="39" r="4" />
      <circle cx="32" cy="39" r="4" fill="currentColor" />
      <circle cx="42" cy="39" r="4" />
    </g>
  ),
  twins: (
    <g {...stroke(3)}>
      <path d="M4 8H29V48H4ZM35 16H60V56H35Z" />
      <path fill="currentColor" d="M16.5 18L23 28L16.5 38L10 28ZM47.5 26L54 36L47.5 46L41 36Z" />
    </g>
  ),
  tabby: (
    <g {...stroke(3)}>
      <path d="M10 31L9 7L24 18Q32 16 40 18L55 7L54 31C64 62 0 62 10 31ZM28 41L32 44L36 41M32 18V26M24 19L26 24M40 19L38 24M2 38L18 41M46 41L62 38M3 47L17 45M47 45L61 47" />
      <path
        fill="currentColor"
        d="M19 31Q25 30 25 35Q20 36 19 31ZM45 31Q39 30 39 35Q44 36 45 31Z"
      />
    </g>
  ),
  domino: (
    <g {...stroke(3)}>
      <path d="M20 5H44V59H20ZM20 32H44" />
      <g fill="currentColor" stroke="none">
        <circle cx="26" cy="12" r="3" />
        <circle cx="38" cy="25" r="3" />
        <circle cx="32" cy="18.5" r="3" />
        <circle cx="26" cy="39" r="3" />
        <circle cx="38" cy="39" r="3" />
        <circle cx="26" cy="52" r="3" />
        <circle cx="38" cy="52" r="3" />
        <circle cx="32" cy="45.5" r="3" />
      </g>
    </g>
  ),
  twentyone: (
    <g {...stroke(3)}>
      <path d="M8 12H34V50H8Z" transform="rotate(-9 21 31)" />
      <path d="M30 14H56V54H30Z" fill="var(--glyph-ground, none)" />
      <path
        d="M43 23Q52 31 52 36Q52 41 47 41Q45 41 44 39L46 46H40L42 39Q41 41 39 41Q34 41 34 36Q34 31 43 23Z"
        fill="currentColor"
        stroke="none"
      />
    </g>
  ),
  cutter: (
    <g {...stroke(3)}>
      <path d="M30 4V47M28 9L9 42H28ZM33 12Q48 24 56 42H33" />
      <path d="M5 48H59Q54 58 44 58H16Q8 58 5 48Z" fill="currentColor" />
    </g>
  ),
  digits: (
    <g {...stroke(3)}>
      <path d="M5 5H59V59H5ZM23 5V59M41 5V59M5 23H59M5 41H59" />
      <path
        d="M12 11L15 9V19M28 11Q32 7 35 11Q35 14 28 19H36M46 9H53L49 13Q54 14 52 18Q49 20 46 18M34 27L29 34H36M34 31V38"
        strokeWidth="2.4"
      />
    </g>
  ),
  nine: (
    <g {...stroke(3)}>
      <path d="M23 5V59M41 5V59M5 23H59M5 41H59" />
      <path d="M8 8L18 18M18 8L8 18M46 46L56 56M56 46L46 56" />
      <circle cx="32" cy="32" r="5.5" />
      <circle cx="51" cy="13" r="5" />
    </g>
  ),
  eclipse: (
    <g {...stroke(3)}>
      <circle cx="32" cy="32" r="21" />
      <path d="M32 11A21 21 0 0 0 32 53Q9 33 32 11Z" fill="currentColor" />
      <path d="M32 3V7M32 57V61M3 32H7M57 32H61M12 12L15 15M49 49L52 52M12 52L15 49M52 12L49 15M40 21L42 28L49 30L42 32L40 39L38 32L31 30L38 28Z" />
    </g>
  ),
  rack: (
    <g {...stroke(2.7)}>
      <path d="M5 5H59V59H5ZM3 59H61" />
      {Array.from({ length: 16 }, (_, i) => (
        <circle
          key={i}
          cx={12.5 + (i % 4) * 13}
          cy={12.5 + Math.floor(i / 4) * 13}
          r="4.2"
          fill={i % 5 === 0 ? 'currentColor' : 'none'}
        />
      ))}
    </g>
  ),
  avalon: (
    <g {...stroke(3.4)}>
      <path d="M32 5l3.2 5V38h-6.4V10z" />
      <path d="M22 38h20M32 38v7" />
      <circle cx="32" cy="47.5" r="2.6" />
      <path d="M8 51c4-3 8-3 12 0s8 3 12 0 8-3 12 0 8 3 12 0M14 58c3-2.2 6-2.2 9 0s6 2.2 9 0 6-2.2 9 0 6 2.2 9 0" />
    </g>
  ),
  ballot: (
    <g {...stroke(3.4)}>
      <path d="M10 30h44v26H10zM20 30V10h24v20M26 18h12M26 24h8M24 38h16" />
    </g>
  ),
  grid: (
    <g {...stroke(3.4)}>
      <path d="M8 8h14v14H8zM25 8h14v14H25zM42 8h14v14H42zM8 25h14v14H8zM42 25h14v14H42zM8 42h14v14H8zM25 42h14v14H25zM42 42h14v14H42z" />
      <path d="M25 25h14v14H25z" fill="currentColor" />
    </g>
  ),
  rps: (
    <g {...stroke(3.4)}>
      <circle cx="20" cy="22" r="10" />
      <path d="M38 12h16v20H38z" />
      <path d="M24 40l20 16M24 56l20-16" />
      <circle cx="21" cy="40" r="4" />
      <circle cx="21" cy="56" r="4" />
    </g>
  ),
  cards: (
    <g {...stroke(3.4)}>
      <path d="M12 16l18-6 10 30-18 6z" />
      <path d="M30 12h20v34H30" />
      <path d="M40 22c-4 4-7 6-7 9a3.5 3.5 0 0 0 7 0 3.5 3.5 0 0 0 7 0c0-3-3-5-7-9zM40 34v5" />
      <path d="M8 56h48" />
    </g>
  ),
  crossword: (
    <g {...stroke(3.4)}>
      <path d="M8 8h48v48H8zM8 24h48M8 40h48M24 8v48M40 8v48" />
      <path d="M40 8h16v16H40zM8 40h16v16H8z" fill="currentColor" />
      <path d="M12 20l4-8 4 8M13 17h6M29 46h6M32 43v8" strokeWidth={2} />
    </g>
  ),
  tiles: (
    <g {...stroke(3.4)}>
      <path d="M8 18h22v22H8zM34 24h22v22H34z" />
      <path d="M13 34l6-12 6 12M15 30h8M40 30h8l-8 10h8" />
      <circle cx="26" cy="36" r="1.2" fill="currentColor" />
      <path d="M8 50h48" />
    </g>
  ),
  dial: (
    <g {...stroke(3.4)}>
      <path d="M8 46a24 24 0 0 1 48 0" />
      <path d="M32 46l12-16" />
      <circle cx="32" cy="46" r="3" />
    </g>
  ),
  /** A block of metal type, its letter cut in relief (Inkling). */
  letter: (
    <g {...stroke(3.4)}>
      <path d="M12 8h32v36H12zM44 8l8 8v36H20l-8-8M44 44l8 8" />
      <path d="M20 36l8-20 8 20M23 29h10" />
    </g>
  ),
  /** Three mountains with the sun behind (Three Peaks). */
  summit: (
    <g {...stroke(3.4)}>
      <path d="M4 50l14-22 8 11 10-19 9 17 6-8 9 21M31 29l5 5 5-5" />
      <circle cx="50" cy="14" r="5" />
    </g>
  ),
  /** An octopus, from the fish mosaic at Pompeii (Fish). */
  octopus: (
    <g {...stroke(3.2)}>
      <path d="M20 34c-6-14 0-26 12-26s18 12 12 26" />
      <path d="M20 34c-3 7-12 4-12-2M44 34c3 7 12 4 12-2" />
      <path d="M23 36c0 10-6 17-14 14M41 36c0 10 6 17 14 14M29 38c1 10-1 16-7 19M35 38c-1 10 1 16 7 19" />
      <circle cx="27" cy="27" r="2.4" fill="currentColor" stroke="none" />
      <circle cx="37" cy="27" r="2.4" fill="currentColor" stroke="none" />
    </g>
  ),
  /** A fish printed in profile with a small seal square (Go Fish). */
  gyotaku: (
    <g {...stroke(3.2)}>
      <path d="M8 32c8-12 24-16 36-8l12-10v36L44 40c-12 8-28 4-36-8z" />
      <path d="M22 24c4 5 4 11 0 16M30 22c3 6 3 14 0 20" />
      <circle cx="17" cy="30" r="2" fill="currentColor" stroke="none" />
      <rect x="46" y="46" width="10" height="10" fill="currentColor" stroke="none" />
    </g>
  ),
  /** A stepped limestone pyramid with a lotus line below (Pyramid). */
  pyramid: (
    <g {...stroke(3.2)}>
      <path d="M32 8L6 52h52L32 8z" />
      <path d="M21 26h22M14 39h36M32 8v44" />
      <path d="M8 58h48" />
    </g>
  ),
  /** A stone arch with its keystone (Keystone). */
  arch: (
    <g {...stroke(3.4)}>
      <path d="M6 56V34a26 26 0 0 1 52 0v22H44V34a12 12 0 0 0-24 0v22zM6 36h14M44 36h14M13 16l10 10M51 16L41 26" />
      <path d="M26 4h12l-3 20h-6z" fill="currentColor" />
    </g>
  ),
  /** Two routes flown to one place (Whereabouts). */
  route: (
    <g {...stroke(3.4)}>
      <path d="M10 46C16 22 30 14 43 20M53 52C56 40 54 31 49 25" />
      <circle cx="46" cy="21" r="5" />
      <path d="M10 46h.1M53 52h.1" strokeWidth="8" />
    </g>
  ),
  /** The chart's mark for danger, off a coast (Soundings). */
  sounding: (
    <g {...stroke(3.4)}>
      <circle cx="39" cy="25" r="15" strokeDasharray="4.4 5" />
      <path d="M32 25h14M39 18v14" />
      <path d="M6 30c7 1 5 9 12 11s7 9 15 9 12 5 24 5" />
    </g>
  ),
  /** A crow on a wire (Scarecrow). */
  crow: (
    <g {...stroke(3.4)}>
      <path d="M8 18l10-3c2-5 11-6 14 1 2 6 8 9 14 15l9 11-13-4c-8 3-17 1-20-6-2-5-2-9-4-13z" />
      <path d="M29 39l-3 13M36 40l1 12M6 53h52M23 17h.1" />
    </g>
  ),
  /** A chest of four drawers, one pulled out (Four of a Kind). */
  drawers: (
    <g {...stroke(3.4)}>
      <path d="M10 8h44v44H10zM10 30h44M32 8v22M14 52v5M50 52v5" />
      <path d="M36 33h14v13H36zM18 38h8M18 19h6M40 19h6M40 40h6" />
    </g>
  ),
  /** A quill pen writing a line, its feather cut in barbs (Fictionary). */
  quill: (
    <g {...stroke(3.4)}>
      <path d="M14 50C18 30 32 14 54 8c-4 20-18 34-36 38" />
      <path d="M14 50l22-24M30 26l6 1M24 33l6 1M40 19l5 1" />
      <path d="M10 56h20" />
    </g>
  ),
  /** An open pop-up book with a sign standing up out of it (Slapstick). */
  popup: (
    <g {...stroke(3.4)}>
      <path d="M6 46l26 8 26-8M6 46v6l26 8 26-8v-6M18 8h28v20H18zM32 28v24" />
      <path d="M25 15h14M25 21h9M12 40l8 6M52 40l-8 6" />
    </g>
  ),
  /** Two cards fanned, the front one with a Reverse's arrows (UNO). */
  uno: (
    <g {...stroke(3.4)}>
      <path d="M10 18l16-6 10 28-16 6z" />
      <path d="M30 12h22v34H30z" />
      <path d="M35 27a6 6 0 0 1 10.5-3M47 31a6 6 0 0 1-10.5 3M46 19.5l-.5 4.5-4.4-.9M36 38.5l.5-4.5 4.4.9" />
      <path d="M8 56h48" />
    </g>
  ),
  /** A playing card with one corner lifted and an eye on it (Cambio). */
  peek: (
    <g {...stroke(3.4)}>
      <path d="M12 6h26l12 12v32H12z" />
      <path d="M38 6v12h12" />
      <path d="M18 36c4-6 10-9 14-9s10 3 14 9c-4 6-10 9-14 9s-10-3-14-9z" />
      <circle cx="32" cy="36" r="3.2" fill="currentColor" />
      <path d="M8 58h48" />
    </g>
  ),
  /** A speckled egg with a crack across it (Buzzard). */
  egg: (
    <g {...stroke(3)}>
      <path d="M32 5C20 5 11 24 11 38a21 21 0 0 0 42 0C53 24 44 5 32 5Z" />
      <path d="M11 37l8 5 6-8 7 9 7-9 6 8 8-5" />
      <path d="M27 17h1M36 14h1M35 24h1M24 26h1M28 52h1M38 50h1" strokeWidth="5" />
    </g>
  ),
  /** An arched bridge on two posts, a spade over it (Bridge). */
  bridge: (
    <g {...stroke(3)}>
      <path d="M4 44Q32 24 60 44M4 52Q32 32 60 52M18 45V60M46 45V60M11 40V47M25 35V41M39 35V41M53 40V47" />
      <path
        d="M32 4C28 10 18 14 22 20Q26 24 31 20L28 26H36L33 20Q38 24 42 20C46 14 36 10 32 4Z"
        fill="currentColor"
        stroke="none"
      />
    </g>
  ),
  hearts: (
    <g {...stroke(3)}>
      <path d="M31 53C16 42 5 33 5 22a14 14 0 0 1 26-7 14 14 0 0 1 26 7C57 33 46 42 31 53Z" />
      <path d="M32 20a12 12 0 1 0 10 17A15 15 0 0 1 32 20Z" />
    </g>
  ),
  durak: (
    <g {...stroke(3)}>
      <path d="M32 57V33M32 51Q8 50 6 33Q26 32 32 51Q38 32 58 33Q56 50 32 51ZM32 33Q13 33 10 9L24 19L32 5L40 19L54 9Q51 33 32 33Z" />
      <circle cx="32" cy="25" r="4" />
    </g>
  ),
  eights: (
    <g {...stroke(3)}>
      <path d="M15 6H49V58H15ZM5 24V40M59 24V40" />
      <circle cx="32" cy="23" r="8" />
      <circle cx="32" cy="40" r="9" />
    </g>
  ),
  /** A column of cards fanned down, an ace beside it (Solitaire). */
  patience: (
    <g {...stroke(3.4)}>
      <path d="M8 8h18v8M8 16h18v8M8 24h18v24H8z" />
      <path d="M8 8v40" />
      <path d="M34 14h22v32H34z" />
      <path d="M45 21l-6 16M45 21l6 16M41.5 31h7" />
      <path d="M8 56h48" />
    </g>
  ),
  /** Two war banners crossed (Risk). */
  banners: (
    <g {...stroke(3.4)}>
      <path d="M14 58L46 8M50 58L18 8" />
      <path d="M45 11l14 2-6 5 6 6-21-1M19 11l-14 2 6 5-6 6 21-1" />
      <path d="M8 58h48" />
    </g>
  ),
  /** A warship in profile, for Battleship's chart. */
  ship: (
    <g {...stroke(3.4)}>
      <path d="M8 40h46l-7 8H16z" />
      <path d="M22 40V28h14l6 12" />
      <path d="M30 28V14M30 18h12" />
      <path d="M8 56h48" />
    </g>
  ),
  /** A king's crown on a strip of board squares (Kings). */
  crown: (
    <g {...stroke(3.4)}>
      <path d="M32 6v8M28 10h8" />
      <path d="M12 22l9 9 11-13 11 13 9-9-4 20H16z" />
      <path d="M8 50h48M8 58h48M20 50v8M32 50v8M44 50v8" />
    </g>
  ),
  /** A lightning bolt over a line that turns through the squares (Zap). */
  bolt: (
    <g {...stroke(3.4)}>
      <path d="M36 4L18 30h12l-4 20 20-28H34z" />
      <path d="M8 58h10v-6h14v6h10v-6h14" />
    </g>
  ),
  /** A round chomper with an eye, mouth open toward a row of pellets (Maze). */
  chomper: (
    <g {...stroke(3.4)}>
      <path d="M40.7 21.7A18 18 0 1 0 40.7 42.3L26 32z" />
      <circle cx="24" cy="19" r="2.2" />
      <circle cx="51" cy="32" r="1.8" />
      <circle cx="59" cy="32" r="1.8" />
    </g>
  ),
  /** A sun and a moon side by side over a strip of board squares (Fandango). */
  sunmoon: (
    <g {...stroke(3.4)}>
      <circle cx="19" cy="26" r="8" />
      <path d="M19 9v3M19 40v3M6 26h-3M35 26h-3M9.8 16.8l2.1 2.1M26.1 33.1l2.1 2.1M9.8 35.2l2.1-2.1M26.1 18.9l2.1-2.1" />
      <path d="M50 14a12 12 0 1 0 8 20 10 10 0 0 1-8-20z" />
      <path d="M8 50h48M8 58h48M20 50v8M32 50v8M44 50v8" />
    </g>
  ),
  /** A townhouse with a pitched roof, a chimney and a door (Monopoly). */
  house: (
    <g {...stroke(3.4)}>
      <path d="M16 30h32v24H16z" />
      <path d="M10 31L32 10l22 21" />
      <path d="M40 18V11h6v12" />
      <path d="M28 54V42h8v12" />
      <path d="M8 58h48" />
    </g>
  ),
  /** A fedora under a crescent moon (Mafia, and Werewolf by night). */
  fedora: (
    <g {...stroke(3.4)}>
      <path d="M44 6a8 8 0 1 0 8 12 6.5 6.5 0 0 1-8-12z" />
      <path d="M6 44c8 6 44 6 52 0" />
      <path d="M14 43c-1-9 2-19 8-22 4-2 7 2 10 2s6-4 10-2c6 3 9 13 8 22" />
      <path d="M15 37c10 3 24 3 34 0v5c-10 3-24 3-34 0z" fill="currentColor" />
      <path d="M8 56h48" />
    </g>
  ),
  /** Three island tiles with a settlement where they meet (Catan). */
  hexes: (
    <g {...stroke(3.4)}>
      <path d="M23.3 14L32 19v10l-8.7 5-8.7-5V19zM40.7 14l8.7 5v10l-8.7 5L32 29V19zM32 29l8.7 5v10L32 49l-8.7-5V34z" />
      <path d="M26 23v-6l6-6 6 6v6z" fill="currentColor" />
      <path d="M8 58h48" />
    </g>
  ),
  /** An open tables case: points top and bottom, the bar, and a checker (Backgammon). */
  tables: (
    <g {...stroke(3.4)}>
      <path d="M6 12h52v40H6zM32 12v40" />
      <path d="M10 12l4 14 4-14M18 12l4 14 4-14M38 52l4-14 4 14M46 52l4-14 4 14" />
      <circle cx="16" cy="44" r="5" fill="currentColor" />
      <circle cx="48" cy="20" r="5" />
    </g>
  ),
  /** A bamboo ladder alongside a winding cobra (Snakes and Ladders). */
  ladder: (
    <g {...stroke(3.4)}>
      <path d="M18 10v44M36 10v44" />
      <path d="M18 18h18M18 27h18M18 36h18M18 45h18" />
      <path d="M49 12c-5 2-6 8 0 11s6 9 0 12-5 9 1 13 0 5-2 6" />
      <circle cx="48" cy="12" r="2.2" fill="currentColor" />
    </g>
  ),
  /** A six-pointed star with a center socket (Chinese Checkers). */
  star: (
    <g {...stroke(3.4)}>
      <path d="M32 6l7.5 13H54l-7.5 13L54 45H39.5L32 58l-7.5-13H10l7.5-13L10 19h14.5z" />
      <circle cx="32" cy="32" r="4" fill="currentColor" />
    </g>
  ),
  /** An unrolled handscroll with a small square seal (Landlord). */
  handscroll: (
    <g {...stroke(3)}>
      <path d="M8 16h48v32H8z" />
      <path d="M4 12h4v40H4zM56 12h4v40h-4z" fill="currentColor" />
      <path d="M14 40l10-12 8 8 10-14 8 18" />
      <rect x="44" y="21" width="7" height="7" fill="currentColor" stroke="none" />
    </g>
  ),
  /** Inlaid corner-to-corner marble squares (Cornerstones). */
  cornerstones: (
    <g {...stroke(2.8)}>
      <rect x="6" y="6" width="52" height="52" />
      <rect x="12" y="12" width="14" height="14" fill="currentColor" />
      <rect x="26" y="26" width="14" height="14" fill="currentColor" />
      <rect x="40" y="12" width="12" height="12" />
      <rect x="40" y="40" width="12" height="12" fill="currentColor" />
      <rect x="12" y="40" width="12" height="12" />
    </g>
  ),
  /** A carved Mahjong tile with bamboo back edge and bamboo emblem (Mahjong). */
  mjtile: (
    <g {...stroke(3)}>
      <rect x="14" y="8" width="32" height="44" />
      <path d="M46 12l6 4v40H20l-4-4" />
      <path d="M30 18v24M24 24c3-2 9-2 12 0M24 36c3 2 9 2 12 0" />
      <rect x="24" y="18" width="12" height="24" fill="currentColor" fillOpacity="0.18" />
    </g>
  ),
  /** A Persian chahar-bagh garden carpet with central eight-pointed star cup (Mini Golf). */
  chahar: (
    <g {...stroke(2.8)}>
      <rect x="7" y="7" width="50" height="50" />
      <rect x="14" y="14" width="36" height="36" />
      <path d="M32 14v36M14 32h36" strokeDasharray="4 4" />
      <path d="M32 19l4 9 9 4-9 4-4 9-4-9-9-4 9-4z" fill="currentColor" fillOpacity="0.22" />
      <circle cx="32" cy="32" r="4" fill="currentColor" stroke="none" />
    </g>
  ),
  /** A medieval wrought balance scale with hanging pans (On Balance). */
  scales: (
    <g {...stroke(2.8)}>
      <path d="M20 54h24M32 10v44M12 18h40" />
      <path d="M14 18L7 36h14zM50 18l-7 18h14z" />
      <path
        d="M6 36a8 6 0 0 0 16 0zM42 36a8 6 0 0 0 16 0z"
        fill="currentColor"
        fillOpacity="0.22"
      />
      <circle cx="32" cy="18" r="3" fill="currentColor" stroke="none" />
    </g>
  ),
  /** A carved Welsh wooden love spoon with heart cutout (Spoons). */
  lovespoon: (
    <g {...stroke(2.8)}>
      <ellipse cx="32" cy="16" rx="9" ry="11" />
      <path d="M32 27v6" />
      <path
        d="M32 39c-6-7-11 0-8 7l8 11 8-11c3-7-2-14-8-7z"
        fill="currentColor"
        fillOpacity="0.22"
      />
      <circle cx="32" cy="44" r="2.2" fill="currentColor" stroke="none" />
    </g>
  ),
  /** A six-panel Japanese folding battle screen (War). */
  byobu: (
    <g {...stroke(2.8)}>
      <path d="M6 16l9-5 8 5 9-5 8 5 9-5 9 5v32l-9-5-8 5-9-5-8 5-9-5-9 5z" />
      <path d="M15 11v32M23 16v32M32 11v32M40 16v32M49 11v32" strokeWidth="1.8" />
    </g>
  ),
  /** Fortune's wheel, a crown at the top (Roulette). */
  fortune: (
    <g {...stroke(2.8)}>
      <circle cx="32" cy="38" r="19" />
      <circle cx="32" cy="38" r="5" />
      <path d="M32 33V19M32 43v14M27.700 35.500L15.500 28.500M36.300 40.500l12.200 7M36.300 35.500l12.200-7M27.700 40.500l-12.200 7" />
      <path d="M25 14l-2-9 5 4 4-6 4 6 5-4-2 9z" fill="currentColor" strokeWidth="1.500" />
    </g>
  ),
  howdah: (
    <g {...stroke(2.8)}>
      <path d="M12 8h40M14 8v18M50 8v18M32 8v18M14 18q4-7 9-7t9 7M32 18q4-7 9-7t9 7M10 26h44v6H10z" />
      <path d="M14 32c-5 5-6 11-5 17 1 5 7 6 8 1M50 32c5 6 5 12 4 25H44v-9H30v9H20V42" />
      <circle cx="20" cy="38" r="1.600" fill="currentColor" stroke="none" />
    </g>
  ),
  bonedice: (
    <g {...stroke(2.8)}>
      <path d="M8 22l22-9 9 22-22 9zM36 38l20-1 1 20-20 1z" />
      <g fill="currentColor" stroke="none">
        <circle cx="18" cy="24" r="2.400" />
        <circle cx="29" cy="33" r="2.400" />
        <circle cx="23.500" cy="28.500" r="2.400" />
        <circle cx="42" cy="43" r="2.200" />
        <circle cx="51" cy="52" r="2.200" />
        <circle cx="51" cy="43" r="2.200" />
        <circle cx="42" cy="52" r="2.200" />
      </g>
    </g>
  ),
  stag: (
    <g {...stroke(2.8)}>
      <path d="M26 30c-8-2-13-9-13-20M17 21l-8-3M14 14l7-4M38 30c8-2 13-9 13-20M47 21l8-3M50 14l-7-4" />
      <path d="M24 31l-9 3 8 5c0 8 4 18 9 18s9-10 9-18l8-5-9-3q-8-4-16 0z" />
      <path d="M28 40v1M36 40v1M30 51h4" />
    </g>
  ),
  lancet: (
    <g {...stroke(2.6)}>
      <path d="M14 55V29C14 19 22 12 32 7c10 5 18 12 18 22v26z" />
      <path d="M32 7v12M14 31h12v12H14M26 43h12v12M38 43V31h12M38 31V19H26v12h12" />
      <path d="M26 31h12v12H26z" fill="currentColor" />
    </g>
  ),
  cue: (
    <g {...stroke(2.6)}>
      <path d="M9 55L38 26" />
      <path d="M9 55L22 42" strokeWidth={5} />
      <circle cx="44.5" cy="19.5" r="8.5" fill="currentColor" />
      <circle cx="47" cy="43" r="7" fill="none" />
    </g>
  ),
  pearls: (
    <g {...stroke(2.6)}>
      <path d="M11 49L53 15" />
      <circle cx="15" cy="46" r="5.5" fill="currentColor" />
      <circle cx="24.5" cy="38.2" r="5.5" fill="none" />
      <circle cx="34" cy="30.5" r="5.5" fill="currentColor" />
      <circle cx="43.5" cy="22.8" r="5.5" fill="none" />
      <circle cx="51" cy="16.5" r="5.5" fill="currentColor" />
    </g>
  ),
};

export function Glyph({ id, size }: { id: string; size?: number | string }) {
  const art = GLYPHS[id];
  if (!art) return null;
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
      {art}
    </svg>
  );
}
