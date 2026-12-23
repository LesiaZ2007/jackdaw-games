'use client';

import { useState, type ReactNode } from 'react';
import { useTheme } from '@jackdaw/ui';

/**
 * Slots whose painted WebP artwork exists under `/games/roulette/<slot>.webp` (and `-dark.webp`).
 * Keep empty until final painted art is added so zero missing-asset requests are made.
 */
export const ART_SLOTS: readonly string[] = [];

export function Artwork({
  slot,
  children,
  x,
  y,
  width,
  height,
  preserveAspectRatio = 'none',
}: {
  slot: string;
  children: ReactNode;
  x?: number | string;
  y?: number | string;
  width: number | string;
  height: number | string;
  preserveAspectRatio?: string;
}) {
  const dark = useTheme() === 'dark';
  const [loaded, setLoaded] = useState('');
  const enabled = ART_SLOTS.includes(slot);
  const href = `/games/roulette/${slot}${dark ? '-dark' : ''}.webp`;

  return (
    <>
      {(!enabled || loaded !== href) && children}
      {enabled && (
        <image
          href={href}
          x={x}
          y={y}
          width={width}
          height={height}
          preserveAspectRatio={preserveAspectRatio}
          opacity={loaded === href ? 1 : 0}
          onLoad={() => setLoaded(href)}
          onError={() => setLoaded('')}
        />
      )}
    </>
  );
}
