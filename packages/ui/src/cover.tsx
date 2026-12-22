'use client';

import type { ComponentType, CSSProperties, ReactNode } from 'react';
import { Glyph, Icon } from './icons';
import type { GameArt } from './pieces';
import { cx, range } from './util';
import './cover.css';

/** A link component the app supplies (Next's Link), so the kit never imports a router. */
export type CoverLink = ComponentType<{
  href: string;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
  'aria-label'?: string;
}>;

export interface GameCoverProps {
  name: string;
  art: GameArt;
  players: [number, number];
  minutes: [number, number];
  tagline?: string;
  /** What it plays like, e.g. "Plays like Othello", for the names people know. */
  like?: string;
  /** A short kind label printed on the lid, e.g. "Hidden roles". */
  kind?: string;
  /** Not built yet: a "Coming soon" sash across the corner. */
  soon?: boolean;
  /** Why it can't be played right now, e.g. "Needs 5 to 15 players". Grays the cover. */
  unfit?: string | null;
  selected?: boolean;
  /** Opens a page: rendered as a link (pass `link` for client-side navigation). */
  href?: string;
  link?: CoverLink;
  /** Or acts in place: rendered as a button. */
  onClick?: () => void;
  className?: string;
}

/** A game's printed cover. Decorative: whatever holds it says the name. */
export function CoverArt({
  cover,
  sizes = '220px',
  eager,
}: {
  cover: string;
  sizes?: string;
  eager?: boolean;
}) {
  return (
    <img
      className="jd-coverart"
      src={`${cover}.webp`}
      srcSet={`${cover}-small.webp 280w, ${cover}.webp 640w`}
      sizes={sizes}
      alt=""
      width={640}
      height={640}
      loading={eager ? undefined : 'lazy'}
      decoding="async"
      draggable={false}
    />
  );
}

/**
 * A game as a boxed set: the lid printed with the game's heraldic field and emblem, the name on a
 * paper plate, and the box side showing its depth. Used for every list of games.
 */
export function GameCover({
  name,
  art,
  players,
  minutes,
  tagline,
  like,
  kind,
  soon,
  unfit,
  selected,
  href,
  link: LinkAs,
  onClick,
  className,
}: GameCoverProps) {
  const classes = cx(
    'jd-cover',
    soon && 'jd-cover--soon',
    unfit && 'jd-cover--unfit',
    selected && 'jd-cover--selected',
    className,
  );
  const style = { '--band': `var(--${art.band})` } as CSSProperties;
  const inner = (
    <>
      <span
        className={cx('jd-cover__lid', art.cover ? 'jd-cover__lid--art' : `jd-field-${art.field}`)}
      >
        {/* a printed cover has its own lettering up there, so the kind goes on the plate */}
        {kind && !art.cover && <span className="jd-cover__kind">{kind}</span>}
        {art.cover ? (
          <CoverArt cover={art.cover} />
        ) : (
          <span className="jd-cover__dev">
            <Glyph id={art.glyph} />
          </span>
        )}
        {soon && <span className="jd-cover__sash">Coming soon</span>}
      </span>
      <span className="jd-cover__plate">
        {kind && art.cover && <span className="jd-cover__sort">{kind}</span>}
        <span className="jd-cover__name">{name}</span>
        {unfit ? (
          <span className="jd-cover__why">{unfit}</span>
        ) : (
          <span className="jd-cover__side">
            <span>
              <Icon.people />
              {range(players)}
            </span>
            <span>
              <Icon.clock />
              {range(minutes)} min
            </span>
          </span>
        )}
        {like && <span className="jd-cover__like">{like}</span>}
        {tagline && <span className="jd-cover__tag">{tagline}</span>}
      </span>
    </>
  );

  if (href) {
    if (LinkAs) {
      return (
        <LinkAs href={href} className={classes} style={style}>
          {inner}
        </LinkAs>
      );
    }
    return (
      <a href={href} className={classes} style={style}>
        {inner}
      </a>
    );
  }
  return (
    <button
      type="button"
      className={classes}
      style={style}
      onClick={onClick}
      disabled={!onClick}
      aria-pressed={onClick ? Boolean(selected) : undefined}
    >
      {inner}
    </button>
  );
}

/** A game's emblem on its field, as a small square tile (compact rows, chips). */
export function GameTile({ art, size = 56 }: { art: GameArt; size?: number }) {
  return (
    <span
      className={art.cover ? 'jd-tile' : `jd-tile jd-field-${art.field}`}
      style={{ '--band': `var(--${art.band})`, '--s': `${size}px` } as CSSProperties}
      aria-hidden="true"
    >
      {art.cover ? <CoverArt cover={art.cover} sizes={`${size}px`} /> : <Glyph id={art.glyph} />}
    </span>
  );
}
