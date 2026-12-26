'use client';

/** Six polished stones, each a color and a marking of its own. */
export interface StoneInfo {
  name: string;
  src: string;
  tint: string;
}

export const STONES: readonly StoneInfo[] = [
  { name: 'Carnelian', src: '/games/stars/carnelian.webp', tint: '#b93a28' },
  { name: 'Lapis', src: '/games/stars/lapis.webp', tint: '#2247a8' },
  { name: 'Amber', src: '/games/stars/amber.webp', tint: '#d38f1a' },
  { name: 'Turquoise', src: '/games/stars/turquoise.webp', tint: '#1f8f8a' },
  { name: 'Amethyst', src: '/games/stars/amethyst.webp', tint: '#71379a' },
  { name: 'Chalcedony', src: '/games/stars/chalcedony.webp', tint: '#f4efe6' },
];

export const stoneOf = (seat: number): StoneInfo => STONES[seat % STONES.length]!;

/** A small stone beside a name. */
export const StoneBadge = ({ seat, size }: { seat: number; size: number }) => (
  <img className="strmq-badge" src={stoneOf(seat).src} width={size} height={size} alt="" />
);
