'use client';

import { useMemo, type CSSProperties } from 'react';
import type { CabinetView } from '../rules';

/**
 * The cabinet: sixteen drawers, each with a paper label in a brass holder. Every drawer keeps its
 * own element and only its place changes, so shuffling and sorting slide them across the front.
 * Drawers picked are pulled out. A sorted four lines up at the top, and a printed card with the
 * group's name drops over them.
 */
export function Cabinet({
  c,
  order,
  picked,
  onPick,
  shake,
  fresh,
}: {
  c: CabinetView;
  /** Where the unsorted drawers sit now: drawer numbers, in reading order. */
  order: number[];
  picked?: number[];
  onPick?: (drawer: number) => void;
  shake?: boolean;
  /** This many groups were just sorted: they arrive in motion. */
  fresh?: number;
}) {
  const slots = useMemo(() => {
    const at = new Map<number, number>();
    c.groups.forEach((g, r) => g.drawers.forEach((d, i) => at.set(d, r * 4 + i)));
    let next = c.groups.length * 4;
    for (const d of order) if (!at.has(d)) at.set(d, next++);
    return at;
  }, [c.groups, order]);
  const kindOf = new Map(c.groups.flatMap((g) => g.drawers.map((d) => [d, g.kind] as const)));
  return (
    <div className="fok-front" role="group" aria-label="Drawers">
      {c.words.map((word, d) => {
        const slot = slots.get(d) ?? d;
        const kind = kindOf.get(d);
        const on = picked?.includes(d) ?? false;
        const style = {
          '--x': slot % 4,
          '--y': Math.floor(slot / 4),
          '--len': Math.max(4.6, longest(word)),
          '--i': slot % 4,
        } as CSSProperties;
        return (
          <button
            key={d}
            type="button"
            className={`fok-drawer${on ? ' is-out' : ''}${kind !== undefined ? ` is-sorted fok-k${kind}` : ''}${shake && on ? ' is-stuck' : ''}`}
            style={style}
            aria-pressed={on}
            disabled={!onPick || kind !== undefined}
            onClick={() => onPick?.(d)}
          >
            <span className="fok-drawer__label">{word}</span>
            <i className="fok-drawer__pull" aria-hidden="true" />
          </button>
        );
      })}
      {c.groups.map((g, r) => (
        <div
          key={g.kind}
          className={`fok-card fok-k${g.kind}${g.mine ? '' : ' is-shown'}${fresh && r >= c.groups.length - fresh ? ' is-fresh' : ''}`}
          style={{ '--y': r } as CSSProperties}
        >
          <Mark kind={g.kind} />
          <span>
            <b>{g.name}</b>
            <small>{g.drawers.map((d) => c.words[d]).join(', ')}</small>
          </span>
        </div>
      ))}
    </div>
  );
}

/** The longest line of a label, in average letters: an M or W takes more room, an I less. */
const longest = (s: string) =>
  Math.max(
    ...s
      .toUpperCase()
      .split(/[\s-]/)
      .map((w) =>
        [...w].reduce((n, c) => n + (c === 'M' || c === 'W' ? 1.5 : c === 'I' ? 0.55 : 1), 0),
      ),
  );

/** Each kind has its own specimen as well as its color: a leaf, a shell, a moth, a crystal. */
export function Mark({ kind }: { kind: number }) {
  return (
    <svg className={`fok-mark fok-k${kind}`} viewBox="0 0 32 32" aria-hidden="true">
      {
        [
          <path
            key="0"
            d="M6 27C5 14 13 5 27 5c0 14-8 21-19 20M6 27 21 11M12 21v-7M12 21h7M16 16v-5M16 16h6"
          />,
          <path key="1" d="M16 28 4 15C6 6 26 6 28 15zM16 28 10 9M16 28l6-19M16 28V8M12 28h8" />,
          <path
            key="2"
            d="M16 9v17M16 12C12 5 4 5 3 8c-1 5 4 9 13 8 9 1 14-3 13-8-1-3-9-3-13 4M16 17C10 17 6 21 8 25c3 2 7-2 8-5 1 3 5 7 8 5 2-4-2-8-8-8M14 9l-3-5M18 9l3-5"
          />,
          <path key="3" d="M16 3l7 7v11l-7 8-7-8V10zM9 10l7 4 7-4M16 14v15M4 18l5 3M28 18l-5 3" />,
        ][kind]
      }
    </svg>
  );
}

/** Four brass keys: one turns away with each mistake. */
export function Keys({ left, of }: { left: number; of: number }) {
  return (
    <span className="fok-keys" role="img" aria-label={`${left} of ${of} mistakes left`}>
      {Array.from({ length: of }, (_, i) => (
        <svg key={i} viewBox="0 0 14 32" className={i < left ? '' : 'is-gone'}>
          <circle cx="7" cy="7" r="5" />
          <path d="M7 12v17M7 22h5M7 27h4" />
        </svg>
      ))}
    </span>
  );
}
