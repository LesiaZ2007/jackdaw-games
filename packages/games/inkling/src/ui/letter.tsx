import type { CSSProperties } from 'react';
import type { Mark } from '../marks';
import { WOOD } from '@jackdaw/ui/wood';

/**
 * One piece of wood type. The blue pass prints every letter that is in the word, and the red pass
 * lands on the ones in the right place, slightly out of register, so the two inks add up to black.
 */
export function Letter({ c, mark }: { c: string; mark?: Mark | 'set' }) {
  const { w, h, d } = WOOD[c.toLowerCase()]!;
  const print = (pass: string) => (
    <svg className={pass} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      <path d={d} />
    </svg>
  );
  return (
    <span
      className={`ikl-letter${mark ? ` is-${mark}` : ''}`}
      style={{ '--a': (w / h).toFixed(3) } as CSSProperties}
    >
      {(mark === undefined || mark === 'set' || mark === 'miss') && print('ikl-dry')}
      {(mark === 'near' || mark === 'right') && print('ikl-blue')}
      {mark === 'right' && print('ikl-red')}
    </span>
  );
}

/** A word printed in both inks. */
export function Word({ word, className = '' }: { word: string; className?: string }) {
  return (
    <span className={`ikl-word ${className}`} role="img" aria-label={word}>
      {[...word].map((c, i) => (
        <Letter key={i} c={c} mark="right" />
      ))}
    </span>
  );
}
