'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import type { Avatar } from '@jackdaw/engine';
import {
  AvatarButton,
  AvatarPicker,
  BirdMark,
  CodeInput,
  CoverArt,
  Lid,
  Plaque,
  Sheet,
  Token,
} from '@jackdaw/ui';
import { rememberAvatar, rememberedAvatar, rememberedName, rememberName } from '@/lib/identity';
import { createLobby } from '@/lib/use-lobby';
import { InstallButton } from './pwa';
import { GameShelves } from './shelves';
import { ThemeButton } from './theme-toggle';
import './home.css';

const FALLBACK_AVATAR: Avatar = { crest: 'raven', tint: 'slate' };

/** The covers dealt out under the welcome, over a link down to the games. */
const FAN = ['maze', 'fictionary', 'wordhoard', 'crossword', 'backgammon'];

/** A jackdaw's prints, one after another. Three trails cross the welcome. */
const PRINTS = [
  [0, 68, 122],
  [41, 110, 116],
  [82, 104, 101],
  [123, 125, 82],
  [164, 93, 66],
  [205, 91, 58],
  [246, 49, 62],
  [287, 54, 76],
  [328, 31, 95],
  [369, 61, 112],
  [410, 61, 121],
  [451, 104, 119],
];
function Trail() {
  return (
    <svg className="cab-trail" viewBox="0 0 500 160" aria-hidden="true">
      {PRINTS.map(([x, y, turn], i) => (
        <path
          key={x}
          transform={`translate(${x} ${y}) rotate(${turn})`}
          d="M0 12V-13M-10-7 0 4 10-7"
          style={{ animationDelay: `${i / 4}s` }}
        />
      ))}
    </svg>
  );
}

/** The four-way ornament in the corners of the welcome card. */
function Ornament() {
  return (
    <svg className="cab-orn" viewBox="0 0 20 20" aria-hidden="true">
      <path d="M10 0l3 4-2 1v4h4l1-2 4 3-4 3-1-2h-4v4l2 1-3 4-3-4 2-1v-4H5l-1 2-4-3 4-3 1 2h4V5L7 4Z" />
    </svg>
  );
}

export function Home() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState<Avatar>(FALLBACK_AVATAR);
  const [picking, setPicking] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Returning friends skip typing their name again (device storage is only readable after hydration).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setName(rememberedName() ?? '');
    setAvatar(rememberedAvatar() ?? FALLBACK_AVATAR);
  }, []);

  // Stable, so the sheet doesn't re-run its focus handling on every pick.
  const closePicker = useCallback(() => setPicking(false), []);

  function chooseAvatar(next: Avatar) {
    setAvatar(next);
    rememberAvatar(next);
  }

  async function create() {
    const trimmed = name.trim();
    if (!trimmed) return setError('Type your name first, so friends know who opened the lobby.');
    setBusy(true);
    setError(null);
    try {
      rememberName(trimmed);
      rememberAvatar(avatar);
      const lobby = await createLobby({ name: trimmed, avatar });
      router.push(`/r/${lobby}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  function join() {
    if (code.length !== 4) return setError('Lobby codes are 4 letters.');
    if (name.trim()) rememberName(name.trim());
    router.push(`/r/${code}`);
  }

  const glide = (): ScrollBehavior =>
    matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  const browse = () =>
    document.getElementById('games')?.scrollIntoView({ behavior: glide(), block: 'start' });
  const toTop = () => window.scrollTo({ top: 0, behavior: glide() });

  return (
    <>
      <main className="cab">
        {/* The welcome fills the first screen on every device; the games are a scroll below. */}
        <div className="cab-welcome">
          <header className="cab-top">
            <Link href="/" className="cab-top__mark" aria-label="Jackdaw">
              <BirdMark width={40} height={40} weight={3} />
              <span className="jd-display" aria-hidden="true">
                Jackdaw
              </span>
            </Link>
            <nav aria-label="Main">
              <Link href="/games">Games</Link>
              <Link href="/demo">Sample room</Link>
              <Link href="/tv" aria-label="Show a lobby on a TV">
                TV
              </Link>
            </nav>
            <ThemeButton className="cab-top__look" />
          </header>

          <Trail />
          <Trail />
          <Trail />

          <div className="cab-hero">
            <div className="cab-brand">
              <h1 className="cab-sr">Jackdaw</h1>
              <p className="cab-sr">A compendium of games for 2 to 15 players</p>
              {['letters', 'bird', 'feet'].map((layer) => (
                <span key={layer} className={`cab-art cab-art--${layer}`} aria-hidden="true" />
              ))}
              <i className="cab-glint" aria-hidden="true" />
              <i className="cab-glint" aria-hidden="true" />
            </div>

            <Lid className="cab-card" corners={false} aria-label="Start playing">
              <Ornament />
              <Ornament />
              <label className="jd-label" htmlFor="home-name">
                Your name
              </label>
              <div className="cab-who">
                <AvatarButton avatar={avatar} size={52} onClick={() => setPicking(true)} />
                <input
                  id="home-name"
                  className="jd-input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={20}
                  placeholder="Enter your name"
                  autoComplete="nickname"
                  onKeyDown={(e) => e.key === 'Enter' && create()}
                />
              </div>
              <Plaque go onClick={create} disabled={busy}>
                {busy ? (
                  'Opening a lobby…'
                ) : (
                  <>
                    Create a lobby <span aria-hidden="true">→</span>
                  </>
                )}
              </Plaque>
              <div className="jd-or">or join with a code</div>
              <div className="cab-join">
                <CodeInput
                  value={code}
                  onChange={setCode}
                  onEnter={join}
                  size="min(62px, 13.5vw)"
                />
                <Plaque small onClick={join}>
                  Join
                </Plaque>
              </div>
              {error && (
                <p role="alert" className="cab-error">
                  {error}
                </p>
              )}
            </Lid>
          </div>

          <button type="button" className="cab-more" onClick={browse}>
            <span className="cab-fan" aria-hidden="true">
              {FAN.map((id, i) => (
                <span key={id} style={{ '--k': i - 2 } as React.CSSProperties}>
                  <CoverArt cover={`/covers/${id}`} sizes="150px" eager />
                </span>
              ))}
            </span>
            <span className="cab-more__label">
              Browse the games <span aria-hidden="true">↓</span>
            </span>
          </button>
        </div>

        <section id="games" className="cab-games" aria-labelledby="home-shelves-title">
          <GameShelves />
          <footer className="cab-foot">
            <InstallButton />
            <Link href="/games" className="jd-link">
              Every game, with filters
            </Link>
            <Link href="/about" className="jd-link">
              About and art credits
            </Link>
            <button type="button" className="jd-link" onClick={toTop}>
              Back to top ↑
            </button>
          </footer>
        </section>
      </main>

      <Sheet open={picking} onClose={closePicker} title="Your token">
        <div className="home-token">
          <Token avatar={avatar} size={88} />
          <p>
            Friends see this beside your name. If someone in a lobby already has your animal or
            color, you&rsquo;ll pick another when you join.
          </p>
        </div>
        <AvatarPicker value={avatar} onChange={chooseAvatar} />
        <Plaque go onClick={closePicker}>
          Done
        </Plaque>
      </Sheet>
    </>
  );
}
