'use client';

import { useTheme } from '@jackdaw/ui';
import type { CSSProperties, ReactNode } from 'react';

export interface BanquetProps {
  spoonsCount: number;
  /** Who holds each spoon once it's grabbed, by spoon index. */
  grabbedBy: Record<number, { name: string; isMe: boolean }>;
  /** Four of a kind is out: the spoons are there for the taking. */
  grabLive: boolean;
  /** Set on phones, where the spoons are the buttons. */
  onGrabSpoon?: (spoonIndex: number) => void;
  canGrab?: boolean;
}

const CARVINGS = ['heart', 'chain', 'wheel', 'key', 'twisted', 'lattice', 'anchor'] as const;

/** The banquet table from above, with one carved love spoon fewer than there are players. */
export function BanquetTable({
  spoonsCount,
  grabbedBy,
  grabLive,
  onGrabSpoon,
  canGrab,
}: BanquetProps) {
  const dark = useTheme() === 'dark';
  const left = spoonsCount - Object.keys(grabbedBy).length;
  return (
    <div
      className={`spn-table${grabLive ? ' is-live' : ''}`}
      role="group"
      aria-label={`${left} ${left === 1 ? 'spoon' : 'spoons'} on the table`}
      style={{ backgroundImage: `url(/games/spoons/table${dark ? '-dark' : ''}.webp)` }}
    >
      {Array.from({ length: spoonsCount }, (_, i) => {
        const claim = grabbedBy[i];
        const cls = `spn-spoon${claim ? ' is-taken' : ''}${claim?.isMe ? ' is-mine' : ''}`;
        const style = { '--lean': `${[-3, 2, -1, 3, -2, 1, -3][i % 7]}deg` } as CSSProperties;
        const body: ReactNode = (
          <>
            <img src={`/games/spoons/spoon-${i % 7}.webp`} alt="" draggable={false} />
            {claim && <span className="spn-spoon__who">{claim.name}</span>}
          </>
        );
        return onGrabSpoon ? (
          <button
            key={i}
            type="button"
            className={cls}
            style={style}
            disabled={!canGrab || Boolean(claim)}
            onClick={() => onGrabSpoon(i)}
            aria-label={
              claim
                ? `The ${CARVINGS[i % 7]} spoon, taken by ${claim.name}`
                : `Grab the ${CARVINGS[i % 7]} spoon`
            }
          >
            {body}
          </button>
        ) : (
          <div key={i} className={cls} style={style}>
            {body}
          </div>
        );
      })}
    </div>
  );
}
