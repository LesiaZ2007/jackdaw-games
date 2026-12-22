'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Icon } from '@jackdaw/ui';
import { catalogEntry } from '@/lib/catalog';
import { GameDetail, MoreGames, StartLobby } from '../detail';

/** One game's details as a full page (phones, and anyone following a shared link). */
export function GamePage({ id }: { id: string }) {
  const router = useRouter();
  // The page title comes from the server (generateMetadata in page.tsx).
  const entry = catalogEntry(id);

  function back() {
    // Return to the filtered shelf the player came from, or the whole catalog from a shared link.
    if (document.referrer.startsWith(window.location.origin)) router.back();
    else router.push('/games');
  }

  return (
    <div className="cat-page papered">
      {entry ? (
        <>
          <button type="button" className="lob-tool cat-page__back" onClick={back}>
            <Icon.back />
            All games
          </button>
          <main>
            <GameDetail entry={entry} start={<StartLobby entry={entry} autoHide />} />
            <MoreGames entry={entry} />
          </main>
        </>
      ) : (
        <div className="cat-page__missing">
          <button
            type="button"
            className="jd-iconbtn"
            onClick={back}
            aria-label="Back to the games"
          >
            <Icon.back />
          </button>
          <h1 className="jd-display">No such game</h1>
          <p>That game isn&apos;t in the compendium.</p>
          <Link href="/games" className="jd-plaque jd-plaque--small">
            See all the games
          </Link>
        </div>
      )}
    </div>
  );
}
