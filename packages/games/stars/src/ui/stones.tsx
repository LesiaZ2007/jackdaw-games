'use client';

/**
 * Six polished hardstone marbles paired with distinct clean engraved ring patterns (used only on
 * home/target triangles and player badges — never cluttered ticks around every center hole).
 */
export interface StoneInfo {
  name: string;
  src: string;
  ring: 'solid' | 'dash' | 'dot' | 'double' | 'longdash' | 'thin-thick';
  tint: string;
}

export const STONES: readonly StoneInfo[] = [
  { name: 'Carnelian', src: '/games/stars/carnelian.webp', ring: 'solid', tint: '#963b2a' },
  { name: 'Lapis', src: '/games/stars/lapis.webp', ring: 'dash', tint: '#2a4a8f' },
  { name: 'Amber', src: '/games/stars/amber.webp', ring: 'dot', tint: '#8e6230' },
  { name: 'Turquoise', src: '/games/stars/turquoise.webp', ring: 'double', tint: '#2d767c' },
  { name: 'Amethyst', src: '/games/stars/amethyst.webp', ring: 'longdash', tint: '#633c77' },
  { name: 'Chalcedony', src: '/games/stars/chalcedony.webp', ring: 'thin-thick', tint: '#9c8f7f' },
];

export const stoneOf = (seat: number): StoneInfo => STONES[seat % STONES.length]!;

/** Clean engraved ring pattern distinguishing each player's home/target sockets without dirt ticks. */
export function EngravedRing({
  ring,
  r,
  cx = 0,
  cy = 0,
  color = 'currentColor',
  strokeWidth = 0.055,
}: {
  ring: StoneInfo['ring'];
  r: number;
  cx?: number;
  cy?: number;
  color?: string;
  strokeWidth?: number;
}) {
  if (ring === 'dash') {
    return (
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeDasharray={`${(r * 0.65).toFixed(3)} ${(r * 0.42).toFixed(3)}`}
      />
    );
  }
  if (ring === 'dot') {
    return (
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth * 1.15}
        strokeDasharray={`${(r * 0.16).toFixed(3)} ${(r * 0.36).toFixed(3)}`}
        strokeLinecap="round"
      />
    );
  }
  if (ring === 'longdash') {
    return (
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeDasharray={`${(r * 1.25).toFixed(3)} ${(r * 0.48).toFixed(3)}`}
      />
    );
  }
  if (ring === 'double') {
    return (
      <>
        <circle
          cx={cx}
          cy={cy}
          r={r * 0.94}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth * 0.72}
        />
        <circle
          cx={cx}
          cy={cy}
          r={r * 1.12}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth * 0.72}
        />
      </>
    );
  }
  if (ring === 'thin-thick') {
    return (
      <>
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth * 0.7}
          opacity="0.7"
        />
        <circle
          cx={cx}
          cy={cy}
          r={r * 1.08}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth * 0.9}
          strokeDasharray={`${(r * 1.4).toFixed(3)} ${(r * 1.74).toFixed(3)}`}
        />
      </>
    );
  }
  return (
    <circle cx={cx} cy={cy} r={r} fill="none" stroke={color} strokeWidth={strokeWidth * 1.05} />
  );
}

/** Small stone swatch with its engraved ring pattern, used beside player names. */
export function StoneBadge({
  seat,
  size = 24,
  active = false,
}: {
  seat: number;
  size?: number;
  active?: boolean;
}) {
  const s = stoneOf(seat);
  return (
    <svg
      viewBox="0 0 36 36"
      width={size}
      height={size}
      className={`strmq-badge${active ? ' is-active' : ''}`}
      aria-hidden="true"
    >
      <EngravedRing
        ring={s.ring}
        r={14.8}
        cx={18}
        cy={18}
        color={active ? 'var(--strmq-accent)' : s.tint}
        strokeWidth={active ? 2.1 : 1.5}
      />
      <image href={s.src} x="6" y="6" width="24" height="24" />
    </svg>
  );
}
