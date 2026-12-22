'use client';

import { useMemo, type CSSProperties } from 'react';
import type { CabinetView } from '../rules';

/**
 * The picture blocks. Sixteen wooden blocks lie word side up, with one magpie printed faintly across
 * the lot, so shuffling breaks the bird up. A block's face never hints at its group. When a four is
 * found its blocks slide into a row and turn over, one after another, and their other sides join up
 * into a painted bird with the group's name.
 */
export function Blocks({
  c,
  order,
  picked,
  onPick,
  shake,
}: {
  c: CabinetView;
  /** Where the loose blocks sit now: block numbers, in reading order. */
  order: number[];
  picked?: number[];
  onPick?: (block: number) => void;
  shake?: boolean;
}) {
  const slots = useMemo(() => {
    const at = new Map<number, number>();
    c.groups.forEach((g, r) => g.drawers.forEach((d, i) => at.set(d, r * 4 + i)));
    let next = c.groups.length * 4;
    for (const d of order) if (!at.has(d)) at.set(d, next++);
    return at;
  }, [c.groups, order]);
  const groupOf = new Map(c.groups.flatMap((g) => g.drawers.map((d) => [d, g] as const)));
  return (
    <div className="fok-tray" role="group" aria-label="Words">
      {c.words.map((word, d) => {
        const slot = slots.get(d) ?? d;
        const group = groupOf.get(d);
        const on = picked?.includes(d) ?? false;
        return (
          <button
            key={d}
            type="button"
            className={`fok-block${on ? ' is-out' : ''}${group ? ' is-found' : ''}${shake && on ? ' is-stuck' : ''}`}
            style={
              {
                '--x': slot % 4,
                '--y': Math.floor(slot / 4),
                '--i': slot % 4,
                '--px': d % 4,
                '--py': Math.floor(d / 4),
                '--len': Math.max(4.4, longest(word)),
              } as CSSProperties
            }
            aria-pressed={on}
            aria-label={group ? `${word}, ${group.name}` : word}
            disabled={!onPick || !!group}
            onClick={() => onPick?.(d)}
          >
            <span className="fok-turn">
              <span className="fok-face">
                <span>{word}</span>
              </span>
              {group && (
                <Cut
                  kind={group.kind}
                  name={group.name}
                  words={group.drawers.map((x) => c.words[x]!)}
                />
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** The widest line of a word, in average letters: an m or w takes more room, an i or l less. */
const longest = (s: string) =>
  Math.max(
    ...s
      .split(/[\s-]/)
      .map((w) =>
        [...w].reduce(
          (n, c) =>
            n + (/[mwMW]/.test(c) ? 1.55 : /[ijltfr]/.test(c) ? 0.68 : /[A-Z]/.test(c) ? 1.3 : 1),
          0,
        ),
      ),
  );

/** One block's share of a picture: `--i` picks which quarter. */
function Cut({ kind, name, words }: { kind: number; name?: string; words?: string[] }) {
  return (
    <span className={`fok-cut fok-k${kind}`} aria-hidden="true">
      <span className="fok-plate">
        <i />
        {name && (
          <span>
            <b>{name}</b>
            {words && <small>{words.join(', ')}</small>}
          </span>
        )}
      </span>
    </span>
  );
}

/** Four blocks side by side, picture side up. */
export function Strip(props: { kind: number; name?: string; words?: string[] }) {
  return (
    <span className="fok-strip">
      {[0, 1, 2, 3].map((i) => (
        <span key={i} style={{ '--i': i } as CSSProperties}>
          <Cut {...props} />
        </span>
      ))}
    </span>
  );
}

/** A player's tray from across the room: birds for the groups found, blank blocks for the rest. */
export function Tray({ found }: { found: number[] }) {
  return (
    <span className="fok-mini" role="img" aria-label={`${found.length} of 4 found`}>
      {[0, 1, 2, 3].map((r) =>
        found[r] !== undefined ? (
          <Strip key={r} kind={found[r]} />
        ) : (
          <span key={r} className="fok-strip">
            {[0, 1, 2, 3].map((i) => (
              <span
                key={i}
                className="fok-blank"
                style={{ '--px': i, '--py': r } as CSSProperties}
              />
            ))}
          </span>
        ),
      )}
    </span>
  );
}

/** The mistakes left, as spare blocks. */
export function Spares({ left, of }: { left: number; of: number }) {
  return (
    <span className="fok-spares" role="img" aria-label={`${left} of ${of} mistakes left`}>
      {Array.from({ length: of }, (_, i) => (
        <i key={i} className={i < left ? '' : 'is-gone'} />
      ))}
    </span>
  );
}
