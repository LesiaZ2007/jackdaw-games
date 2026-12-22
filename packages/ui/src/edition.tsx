'use client';

import type { CSSProperties, ReactNode } from 'react';
import './edition.css';

/**
 * The edition kit: how a Jackdaw game is printed. Each game is one real object lying on the gray
 * table (a proof sheet, a cabinet, a chart), and these are the parts they share: a ruled strip
 * with a printer's diamond, a blackletter masthead beside an ink engraving, and a score index
 * with dotted leaders. A game sets its own paper, ink and one accent through the `--ed-*`
 * properties, so no two look alike.
 */

/** The strip along the top edge: up to three short notes between two rules, a diamond between. */
export function Ruler({
  left,
  right,
  children,
  className = '',
}: {
  left: ReactNode;
  right?: ReactNode;
  /** The middle; a printer's diamond when left out. */
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`ed-ruler ${className}`}>
      <span>{left}</span>
      <span className="ed-ruler__mid">{children ?? <Diamond />}</span>
      <span>{right}</span>
    </div>
  );
}

export function Diamond() {
  return (
    <svg className="ed-diamond" viewBox="0 0 10 10" aria-hidden="true">
      <path d="M5 0l5 5-5 5-5-5z" />
    </svg>
  );
}

/** The object's name in blackletter, a line under it, and its engraving. */
export function Masthead({
  title,
  line,
  art,
  className = '',
}: {
  title: ReactNode;
  line?: ReactNode;
  /** An engraving: black ink on white, imported by the game. */
  art?: string;
  className?: string;
}) {
  return (
    <div className={`ed-mast ${className}`}>
      <div className="ed-mast__words">
        <h2>{title}</h2>
        {line && <p>{line}</p>}
      </div>
      {art && <Engraving src={art} />}
    </div>
  );
}

/** Black ink on white, printed on whatever paper it lies on; the ink turns pale at night. */
export function Engraving({ src, className = '' }: { src: string; className?: string }) {
  return (
    <span
      className={`ed-art ${className}`}
      style={{ '--ed-art': `url("${src}")` } as CSSProperties}
      aria-hidden="true"
    />
  );
}

/** One line of an index: what it is, dotted leaders, and its number. */
export function Leader({
  children,
  value,
  on,
  className = '',
}: {
  children: ReactNode;
  value: ReactNode;
  on?: boolean;
  className?: string;
}) {
  return (
    <span className={`ed-leader${on ? ' is-on' : ''} ${className}`}>
      {children}
      <i aria-hidden="true" />
      <b>{value}</b>
    </span>
  );
}
