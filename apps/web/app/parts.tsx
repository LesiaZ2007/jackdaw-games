import type { ReactNode } from 'react';
import { cx, Lid } from '@jackdaw/ui';

/** The small cross in two corners of a printed card. Drawn in pairs. */
export function Ornament({ className = 'orn' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 20 20" aria-hidden="true">
      <path d="M10 0l3 4-2 1v4h4l1-2 4 3-4 3-1-2h-4v4l2 1-3 4-3-4 2-1v-4H5l-1 2-4-3 4-3 1 2h4V5L7 4Z" />
    </svg>
  );
}

/** The front page's jackdaw. */
export const Jackdaw = () => <span className="jackdaw" aria-hidden="true" />;

/** A card with one thing to say and what to do about it, under the jackdaw. */
export function Notice({
  title,
  children,
  actions,
  className,
}: {
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <Lid className={cx('notice', className)} corners={false}>
      <Ornament />
      <Ornament />
      <Jackdaw />
      <h1 className="jd-display">{title}</h1>
      {children}
      {actions && <div className="notice__actions">{actions}</div>}
    </Lid>
  );
}

/** A heading with the shelves' double rule running on from it. */
export function Ruled({ children }: { children: ReactNode }) {
  return (
    <div className="ruled">
      {children}
      <i aria-hidden="true" />
    </div>
  );
}
