'use client';

import { fitName } from '@/lib/fit-name';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Glyph, Icon, Plaque, range } from '@jackdaw/ui';
import { COMPLEXITY_LABEL, type CatalogEntry } from '@/lib/catalog';
import { boxes, type BoxEntry } from '@/lib/games-lite';
import { Ruled } from '../parts';
import { Caption, Framed } from '../shelves';
import { isDemoGame } from '../demo/demo-engine';
import { rememberedAvatar, rememberedName, rememberName } from '@/lib/identity';
import { createLobby } from '@/lib/use-lobby';

/**
 * Everything about one game: its cover and facts, a button to start a lobby with it, pictures and
 * how a round goes. Used as a full page (/games/[id]) and as the laptop side panel.
 */
export function GameDetail({
  entry,
  headingLevel = 1,
  start,
}: {
  entry: CatalogEntry;
  headingLevel?: 1 | 2;
  /** The start button, when it belongs with the cover (the full page). */
  start?: React.ReactNode;
}) {
  const { meta, art, about } = entry;
  const Heading = headingLevel === 1 ? 'h1' : 'h2';
  return (
    <article className="cat-detail" aria-labelledby={`game-${meta.id}`}>
      <header className="cat-detail__head">
        <Framed box={{ meta, art }} eager />
        <div className="cat-detail__what">
          <Heading
            id={`game-${meta.id}`}
            className="jd-display cat-detail__name"
            style={fitName(meta.name)}
          >
            {meta.name}
          </Heading>
          <p className="cat-detail__like">
            <Caption id={meta.id} />
          </p>
          <ul className="cat-detail__facts">
            <li>
              <Icon.people />
              {range([meta.minPlayers, meta.maxPlayers])} players
            </li>
            <li>
              <Icon.clock />
              {range(meta.minutes)} min
            </li>
            <li>{COMPLEXITY_LABEL[meta.complexity]} rules</li>
          </ul>
        </div>
      </header>
      <div className="cat-detail__body">
        <p className="cat-detail__tag">{meta.tagline}</p>
        <p>{about.description}</p>
        {about.pictures?.length ? (
          (['phone', 'desktop'] as const).map((kind) => {
            const pics = about.pictures!.filter((p) => (p.desktop ? 'desktop' : 'phone') === kind);
            return (
              pics.length > 0 && (
                <ul
                  key={kind}
                  className={`cat-pics cat-pics--${kind}`}
                  aria-label={`${meta.name} on a ${kind}`}
                >
                  {pics.map((p) => (
                    <li key={p.src}>
                      {/* Plain img: local screenshots of a known size. */}
                      <img src={p.src} alt={p.alt} loading="lazy" />
                    </li>
                  ))}
                </ul>
              )
            );
          })
        ) : (
          <div className="cat-pics cat-pics--empty">
            <Glyph id={art.glyph} size={40} />
            <p>Pictures arrive once {meta.name} is built.</p>
          </div>
        )}
        <Ruled>
          <h3>How a round goes</h3>
        </Ruled>
        <ol className="cat-steps">
          {about.steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        {about.credit && <p className="cat-credit">{about.credit}</p>}
      </div>
      {start}
    </article>
  );
}

/** A row of similar games, so there's somewhere to go from here. */
export function MoreGames({ entry }: { entry: CatalogEntry }) {
  const others = boxes.filter((b) => b.meta.id !== entry.meta.id);
  const near = (b: BoxEntry) =>
    (b.meta.category === entry.meta.category ? 0 : 10) +
    Math.abs(b.meta.maxPlayers - entry.meta.maxPlayers) / 2 +
    Math.abs(b.meta.complexity - entry.meta.complexity);
  const picks = others.sort((a, b) => near(a) - near(b)).slice(0, 6);
  return (
    <section className="cat-more" aria-labelledby="more-games">
      <Ruled>
        <h2 id="more-games">Next to it on the shelf</h2>
      </Ruled>
      <ul>
        {picks.map((b) => (
          <li key={b.meta.id}>
            <Link href={`/games/${b.meta.id}`} className="cab-game">
              <Framed box={b} />
              <span className="cat-more__name">{b.meta.name}</span>
              <span className="cat-more__like">
                <Caption id={b.meta.id} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Whether a docked bar should step aside: hidden while the page scrolls down, back as soon as it
 * scrolls up or reaches the end. Focus inside the bar (typing a name) keeps it up.
 */
function useHideOnScroll(on: boolean) {
  const [hidden, setHidden] = useState(false);
  const last = useRef(0);
  useEffect(() => {
    if (!on) return;
    last.current = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const atEnd = y + window.innerHeight >= document.documentElement.scrollHeight - 24;
      const typing = document.activeElement?.closest('.cat-dock');
      if (atEnd || typing || y < 40) setHidden(false);
      else if (Math.abs(y - last.current) > 6) setHidden(y > last.current);
      last.current = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [on]);
  return on && hidden;
}

/**
 * The docked button under a game's details. Playable games open a lobby with the game already
 * chosen; it asks for a name first if this device hasn't used one before. On the full page
 * (`autoHide`) it gets out of the way while you read.
 */
export function StartLobby({
  entry,
  autoHide = false,
}: {
  entry: CatalogEntry;
  autoHide?: boolean;
}) {
  const hidden = useHideOnScroll(autoHide);
  const router = useRouter();
  const [name, setName] = useState('');
  const [known, setKnown] = useState(false);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const remembered = rememberedName();
    // Device storage is only readable after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setName(remembered ?? '');
    setKnown(Boolean(remembered));
  }, []);

  if (!entry.playable) {
    return (
      <div className="cat-dock">
        <Plaque disabled aria-disabled="true">
          Coming soon
        </Plaque>
        <p className="cat-dock__note">{entry.meta.name} is still being built.</p>
      </div>
    );
  }

  async function start() {
    const trimmed = name.trim();
    if (!trimmed) {
      setEditing(true);
      return setError('Type your name first, so friends know who opened the lobby.');
    }
    setBusy(true);
    setError(null);
    try {
      rememberName(trimmed);
      const code = await createLobby({
        name: trimmed,
        avatar: rememberedAvatar() ?? undefined,
        gameId: entry.meta.id,
      });
      router.push(`/r/${code}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  const askName = !known || editing;
  return (
    <div className={hidden ? 'cat-dock is-hidden' : 'cat-dock'}>
      {askName ? (
        <label className="cat-dock__name">
          <span className="jd-label">Your name</span>
          <input
            className="jd-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={20}
            placeholder="e.g. Jackdaw"
            autoComplete="nickname"
            onKeyDown={(e) => e.key === 'Enter' && start()}
          />
        </label>
      ) : (
        <p className="cat-dock__note">
          Playing as <b>{name}</b>.{' '}
          <button type="button" className="jd-link" onClick={() => setEditing(true)}>
            Change
          </button>
        </p>
      )}
      <Plaque go onClick={start} disabled={busy}>
        {busy ? 'Opening a lobby…' : `Start a lobby with ${entry.meta.name}`}
      </Plaque>
      {isDemoGame(entry.meta.id) && (
        <Link href={`/demo?game=${entry.meta.id}`} className="jd-link">
          Try solo demo vs bots
        </Link>
      )}
      {error && (
        <p role="alert" className="cat-error">
          {error}
        </p>
      )}
    </div>
  );
}
