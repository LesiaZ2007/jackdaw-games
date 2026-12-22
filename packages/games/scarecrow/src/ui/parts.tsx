import type { CSSProperties } from 'react';
import { WOOD } from '@jackdaw/ui/wood';
import { CROWS, type PhraseView } from '../rules';

/** A phrase read aloud, blanks and all. */
export const spoken = (p: PhraseView) =>
  p.words.map((w) => w.map((c) => c?.toUpperCase() ?? 'blank').join(' ')).join(', ');

/** One letter of heavy wood type, standing on its rule. */
export function Letter({ c }: { c: string }) {
  const { w, h, d } = WOOD[c]!;
  return (
    <svg
      className="scw-letter"
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      style={{ '--a': (w / h).toFixed(3) } as CSSProperties}
    >
      <path d={d} />
    </svg>
  );
}

const Crow = ({ i, flip }: { i: number; flip?: boolean }) => (
  <i className={`scw-crow${flip ? ' is-flipped' : ''}`} style={{ '--i': i } as CSSProperties} />
);

/**
 * The phrase, each letter on its own rule. When it's lost the crows take the places that were never
 * filled, as on the box.
 */
export function Phrase({
  words,
  lost,
  label,
}: {
  words: (string | null)[][];
  lost?: boolean;
  label: string;
}) {
  // Words are packed into lines the way they will wrap, so the type can be as large as fits.
  const lines = breakLines(words.map((w) => w.length));
  const wide = Math.max(
    ...lines.map((l) => l.reduce((n, w) => n + words[w]!.length, 0) + (l.length - 1) * 0.6),
  );
  let gap = 0;
  return (
    <div
      className="scw-phrase"
      role="img"
      aria-label={label}
      style={{ '--wide': wide, '--lines': lines.length } as CSSProperties}
    >
      {lines.map((line, l) => (
        <div key={l} className="scw-line">
          {line.map((w) => (
            <span key={w} className="scw-word">
              {words[w]!.map((c, i) => {
                const n = c === null ? gap++ : 0;
                return (
                  <span
                    key={i}
                    className="scw-place"
                    style={{ '--i': line.indexOf(w) * 3 + i } as CSSProperties}
                  >
                    {c !== null && <Letter c={c} />}
                    {c === null && lost && <Crow i={n} flip={n % 2 === 1} />}
                  </span>
                );
              })}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * Splits word lengths into the lines that let the letters be largest. `line` is how many letters
 * wide a space as tall as one line would be: a phone's is about square, a row on the TV is wide.
 */
export function breakLines(lengths: number[], line = 1.9): number[][] {
  const total = lengths.reduce((n, x) => n + x, 0);
  let best: number[][] = [lengths.map((_, i) => i)];
  let score = Infinity;
  for (let limit = Math.max(...lengths); limit <= total + lengths.length; limit++) {
    const lines: number[][] = [[]];
    let used = 0;
    lengths.forEach((n, i) => {
      if (used && used + 0.6 + n > limit) {
        lines.push([]);
        used = 0;
      }
      lines.at(-1)!.push(i);
      used += n + (used ? 0.6 : 0);
    });
    const width = Math.max(
      ...lines.map((l) => l.reduce((s, i) => s + lengths[i]!, 0) + (l.length - 1) * 0.6),
    );
    const size = Math.max(width, lines.length * line);
    if (size < score) {
      score = size;
      best = lines;
    }
  }
  return best;
}

/** The fence: a wire with a place for every crow. They scatter once the phrase is found. */
export function Fence({ crows, gone }: { crows: number; gone?: 'won' | 'lost' }) {
  return (
    <div
      className={`scw-fence${gone ? ` is-${gone}` : ''}`}
      role="img"
      aria-label={`${crows} of ${CROWS} crows`}
    >
      {Array.from({ length: CROWS }, (_, i) => (
        <span key={i}>{i < crows && <Crow i={i} flip={i % 3 === 1} />}</span>
      ))}
    </div>
  );
}
