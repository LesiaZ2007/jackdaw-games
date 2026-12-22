'use client';

import Link from 'next/link';
import { BirdMark, Lid } from '@jackdaw/ui';
import { catalog } from '@/lib/catalog';

/** About Jackdaw, with the credits its licenses ask for. */
export function About() {
  return (
    <main className="cat-about">
      <Lid className="cat-about__lid">
        <BirdMark width={96} height={96} />
        <h1 className="jd-h1">About Jackdaw</h1>
        <p>
          Jackdaw is a private compendium of games for friends in one room. Everyone plays on their
          own phone, and a TV can show the table. No accounts: open a lobby, share the four letters,
          play.
        </p>
      </Lid>

      <section className="cat-about__section" aria-labelledby="credits">
        <h2 id="credits" className="jd-h2">
          Credits
        </h2>
        <ul className="cat-credits">
          <li>
            <b>Bird mark:</b> “Black bird” by{' '}
            <a href="https://openmoji.org" rel="noreferrer">
              OpenMoji
            </a>
            , the open-source emoji project, used under{' '}
            <a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="noreferrer">
              CC BY-SA 4.0
            </a>
            .
          </li>
          <li>
            <b>Type:</b> Grenze Gotisch, Grenze, Big Shoulders and Alegreya Sans, from{' '}
            <a href="https://fonts.google.com" rel="noreferrer">
              Google Fonts
            </a>{' '}
            under the SIL Open Font License.
          </li>
          <li>
            <b>Prints on the covers:</b> Homann and Doppelmayr’s map of the moon, 1707 (Hearts); Jan
            Davidsz. de Heem’s <i>Vase of Flowers</i>, about 1660, from the National Gallery of Art,
            Washington (Durak); a king of hearts from the 1500s, from the Petit Palais, Paris
            (Poker); and John Speed’s world map of 1626 (Risk). All are in the public domain.
          </li>
          <li>
            <b>Player tokens:</b> fifteen animals drawn for Jackdaw. Each has its own crest in
            Avalon.
          </li>
        </ul>
      </section>

      <section className="cat-about__section" aria-labelledby="games">
        <h2 id="games" className="jd-h2">
          The games
        </h2>
        <ul className="cat-credits">
          {catalog.map((e) => (
            <li key={e.meta.id}>
              <b>{e.meta.name}:</b> {e.about.credit ?? 'Made for Jackdaw.'}
            </li>
          ))}
        </ul>
        <p className="cat-credit">
          Game names and rules belong to their creators. Where a game&rsquo;s credit above names
          someone else&rsquo;s word list or art, it&rsquo;s used under the license given there;
          everything else was made for Jackdaw.
        </p>
      </section>

      <nav className="cat-about__nav">
        <Link href="/" className="jd-plaque jd-plaque--small">
          Back home
        </Link>
        <Link href="/games" className="jd-link">
          Browse the games
        </Link>
        <Link href="/demo" className="jd-link">
          Try a solo demo
        </Link>
        <a href="https://lastivka.dev/guide/jackdaw/" className="jd-link" rel="noopener">
          Lastivka field guide ↗
        </a>
      </nav>
    </main>
  );
}
