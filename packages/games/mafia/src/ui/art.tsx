import type { ReactNode } from 'react';
import type { Role } from '../roles';

/**
 * Mafia's printed art: a mark for every role (drawn on 64×64 like the box-lid emblems, in the
 * current ink) and the moon, drawn here, and the scenery, from old prints.
 */

const line = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 3.2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

const MARKS: Record<Role, ReactNode> = {
  /** A fedora with a dark band. */
  mafia: (
    <g {...line}>
      <path d="M6 42c8 6 44 6 52 0" />
      <path d="M14 41c-1-10 2-22 8-25 4-2 7 2 10 2s6-4 10-2c6 3 9 15 8 25" />
      <path d="M15 34c10 3 24 3 34 0v6c-10 3-24 3-34 0z" fill="currentColor" />
      <path d="M27 18c2 2 8 2 10 0" />
    </g>
  ),
  /** A halo over two spread wings. */
  angel: (
    <g {...line}>
      <ellipse cx="32" cy="14" rx="12" ry="4" />
      <path d="M30 30c-8-6-18-6-24 0 4 2 6 6 6 10 6-6 12-6 18-4z" />
      <path d="M34 30c8-6 18-6 24 0-4 2-6 6-6 10-6-6-12-6-18-4z" />
      <path d="M32 26v28M26 54h12" />
    </g>
  ),
  /** A six-point star badge. */
  sheriff: (
    <g {...line}>
      <path d="M32 6l6 12 13-2-7 11 7 11-13-2-6 12-6-12-13 2 7-11-7-11 13 2z" />
      <circle cx="32" cy="29" r="7" fill="currentColor" />
      <path d="M32 50v8" />
    </g>
  ),
  /** A folded evening paper. */
  civilian: (
    <g {...line}>
      <path d="M10 14h36v36H14a4 4 0 0 1-4-4z" />
      <path d="M46 22h8v24a4 4 0 0 1-8 0" />
      <path d="M16 22h24M16 30h10M16 37h10M16 44h10" />
      <path d="M31 30h9v14h-9z" fill="currentColor" />
    </g>
  ),
  /** A fool's cap with three bells. */
  jester: (
    <g {...line}>
      <path d="M14 46c4-12 2-24-6-30 10 0 18 8 20 18 2-12 8-20 14-24 0 10 0 20 4 24 2-8 8-12 14-12-6 8-8 16-6 24z" />
      <path d="M12 46h42v8H12z" fill="currentColor" />
      <circle cx="8" cy="14" r="3" />
      <circle cx="42" cy="8" r="3" />
      <circle cx="58" cy="22" r="3" />
    </g>
  ),
  /** A tall hat with a sash. */
  mayor: (
    <g {...line}>
      <path d="M8 46c8 5 40 5 48 0" />
      <path d="M18 45V12c6-3 22-3 28 0v33" />
      <path d="M18 36c8 2 20 2 28 0v6c-8 2-20 2-28 0z" fill="currentColor" />
      <path d="M26 54l6-6 6 6" />
    </g>
  ),
  /** A dagger, point down. */
  killer: (
    <g {...line}>
      <path d="M32 6v10M24 16h16" />
      <path d="M28 16v6h8v-6" fill="currentColor" />
      <path d="M28 22l4 34 4-34z" />
      <path d="M32 26v22" />
    </g>
  ),
  /** A wolf sitting up and howling, solid against the ring of the full moon. */
  wolf: (
    <g>
      <circle cx="45" cy="15" r="11.5" {...line} strokeWidth={2.6} />
      <path
        fill="currentColor"
        d="M5 11L17.5 16 19.5 5.5 23.5 13 27 7.5 30.5 19C35 23.5 39 29 42 35 45 40.5 47 44.5 49.5 47.5 56 46.5 61 50.5 62 57.5L49 58 47 52 43 58H36.5L37 51C34 48 30 47 28.5 45L28 58H22.5L23.5 44C22.5 40 22 37 21 34L18.5 32.5 19.5 29.5C17 27 15 23 14 18.5L6.5 15.5 12.5 14.8Z"
      />
      <circle cx="21" cy="16.5" r="1.4" fill="var(--mf-paper, #fff)" />
      <path d="M6 58.5h52" {...line} strokeWidth={3} />
    </g>
  ),
  /** An eye in a crystal ball on its stand. */
  seer: (
    <g {...line}>
      <circle cx="32" cy="28" r="20" />
      <path d="M18 28c8-9 20-9 28 0-8 9-20 9-28 0z" />
      <circle cx="32" cy="28" r="4.5" fill="currentColor" />
      <path d="M20 50l-4 8h32l-4-8" />
    </g>
  ),
  /** A stoppered potion flask. */
  witch: (
    <g {...line}>
      <path d="M26 6h12M28 6v14L14 44a8 8 0 0 0 7 12h22a8 8 0 0 0 7-12L36 20V6" />
      <path d="M18 40h28l4 6a6 6 0 0 1-5 8H19a6 6 0 0 1-5-8z" fill="currentColor" />
      <circle cx="30" cy="30" r="2" />
      <circle cx="36" cy="25" r="1.5" />
    </g>
  ),
  /** A sight's crosshairs. */
  hunter: (
    <g {...line}>
      <circle cx="32" cy="32" r="20" />
      <circle cx="32" cy="32" r="8" />
      <path d="M32 4v14M32 46v14M4 32h14M46 32h14" />
      <circle cx="32" cy="32" r="2.5" fill="currentColor" />
    </g>
  ),
  /** A heart pierced by an arrow. */
  cupid: (
    <g {...line}>
      <path
        d="M32 54C14 42 8 32 8 23a11 11 0 0 1 24-5 11 11 0 0 1 24 5c0 9-6 19-24 31z"
        fill="currentColor"
        fillOpacity="0.18"
      />
      <path d="M6 50L58 12M50 12h8v8M6 50l2-8M6 50l8-2" />
    </g>
  ),
  /** A pitchfork. */
  villager: (
    <g {...line}>
      <path d="M32 26v32" />
      <path d="M20 8v12a6 6 0 0 0 6 6h12a6 6 0 0 0 6-6V8M32 8v18" />
    </g>
  ),
};

export function RoleMark({ role, size = 48 }: { role: Role; size?: number | string }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" className="mf-mark">
      {MARKS[role]}
    </svg>
  );
}

/**
 * The scenery, from real old prints saved as see-through ink (public domain, Cleveland Museum of
 * Art), so one picture prints dark on the day's page and pale on the night's. The city is Charles
 * Meryon's Paris: "The Apse of Notre-Dame" (1854) on the lobby's wall, "Le Pont-au-Change" (1854)
 * along the foot of the page. The village is William Blake's wood engraving "The Shepherd Chases
 * away a Wolf" (1821), its wolf still at the edge of the trees.
 */
export function Etching({
  city,
  wall,
  className,
}: {
  city: boolean;
  /** The whole picture, for the lobby's wall; otherwise a strip. */
  wall?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`mf-etch mf-etch--${city ? 'city' : 'village'}${wall ? ' mf-etch--wall' : ''} ${className ?? ''}`}
      aria-hidden="true"
    >
      {/* Eyes in the dark, only at night (motion.css). */}
      {!city && (
        <svg className="mf-etch__eyes" viewBox="0 0 600 100" preserveAspectRatio="xMidYMax slice">
          {[
            [138, 58],
            [270, 40],
            [404, 52],
            [520, 36],
          ].map(([x, y], i) => (
            <g key={i} style={{ animationDelay: `${i * 1.7}s` }}>
              <ellipse cx={x} cy={y} rx="1.8" ry="1.2" />
              <ellipse cx={x! + 6} cy={y} rx="1.8" ry="1.2" />
            </g>
          ))}
        </svg>
      )}
    </span>
  );
}

/**
 * The moon, waxing night by night (a sliver on the first, full by the fifth), drawn as a disc
 * with the shadow cut from it.
 */
export function Moon({ night, className }: { night: number; className?: string }) {
  const phase = Math.min(1, Math.max(0.15, night / 5));
  const shift = 40 * phase;
  const id = `mf-moon-${night}`;
  return (
    <svg className={className} viewBox="0 0 40 40" aria-hidden="true">
      <defs>
        <mask id={id}>
          <rect width="40" height="40" fill="white" />
          {phase < 1 && <circle cx={20 - shift} cy="17" r="17" fill="black" />}
        </mask>
      </defs>
      <circle className="mf-moon" cx="20" cy="20" r="17" mask={`url(#${id})`} />
    </svg>
  );
}
