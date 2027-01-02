'use client';

import Link from 'next/link';
import { Chits, CREST_CHOICES, TINT_CHOICES, Token } from '@jackdaw/ui';
import { catalog } from '@/lib/catalog';
import { Jackdaw, Ruled } from '../parts';
import { Framed } from '../shelves';

/** About Jackdaw, with the credits its licenses ask for. */
export function About() {
  return (
    <main className="cat-about papered">
      <header className="cat-about__top">
        <Jackdaw />
        <h1 className="jd-display">About Jackdaw</h1>
        <p>
          A private compendium of games for friends in one room. No accounts and nothing to buy.
        </p>
      </header>

      <ol className="cat-night" aria-label="How a night goes">
        <li>
          <Chits code="WREN" size={58} />
          <div>
            <b>Open a lobby</b>
            <p>Share its four letters. Friends type them in, or scan the code.</p>
          </div>
        </li>
        <li>
          <div className="cat-night__tokens" aria-hidden="true">
            {CREST_CHOICES.slice(0, 8).map((crest, i) => (
              <Token key={crest} avatar={{ crest, tint: TINT_CHOICES[i]! }} size={58} />
            ))}
          </div>
          <div>
            <b>Pick an animal</b>
            <p>Everyone plays on their own phone. Bots can fill the empty seats.</p>
          </div>
        </li>
        <li>
          <img src="/games/go/desktop.webp" alt="" loading="lazy" />
          <div>
            <b>Play all night</b>
            <p>Switch games without leaving. A TV can show the table to the room.</p>
          </div>
        </li>
      </ol>

      <section className="cat-about__section" aria-labelledby="games">
        <Ruled>
          <h2 id="games">The games</h2>
        </Ruled>
        <ul className="cat-made">
          {catalog.map((e) => (
            <li key={e.meta.id}>
              <Framed box={e} />
              <div>
                <Link href={`/games/${e.meta.id}`}>{e.meta.name}</Link>
                <br />
                {e.about.credit ?? 'Made for Jackdaw.'}
              </div>
            </li>
          ))}
        </ul>
        <p className="cat-credit">
          Casino mode&rsquo;s king, scribe and arcade are from the Book of Dice in Alfonso X&rsquo;s
          Book of Games (Seville, 1283; public domain).
        </p>
        <p className="cat-credit">
          Game names and rules belong to their creators. Where a game&rsquo;s credit above names
          someone else&rsquo;s word list or art, it&rsquo;s used under the license given there;
          everything else was made for Jackdaw.
        </p>
        <p className="cat-credit">
          Visits are logged for 90 days: the name you play under, your city, your device&rsquo;s
          system, model and screen size, and which games were played. Never your IP address.
        </p>
      </section>

      <section className="cat-about__section" aria-labelledby="credits">
        <Ruled>
          <h2 id="credits">Credits</h2>
        </Ruled>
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
            (Poker); John Speed’s world map of 1626 (Risk); the ships and lands of the{' '}
            <i>Nautical Atlas of the World</i>, 1519, from the Library of Congress (Catan); and
            Charles Méryon’s etchings of Paris, 1850–54, and William Blake’s{' '}
            <i>The Shepherd Chases away a Wolf</i>, 1821, from the Cleveland Museum of Art (Mafia /
            Werewolf). All are in the public domain.
          </li>
          <li>
            <b>Buzzard&rsquo;s eggs:</b> Henry Seebohm&rsquo;s{' '}
            <i>Coloured Figures of the Eggs of British Birds</i>, 1896, from the Internet Archive.
            Public domain.
          </li>
          <li>
            <b>Bridge&rsquo;s bridge:</b> Claude Monet&rsquo;s{' '}
            <i>Bridge over a Pond of Water Lilies</i>, 1899, from the Metropolitan Museum of Art,
            New York. Public domain.
          </li>
          <li>
            <b>Fish&rsquo;s mosaic:</b> the fish catalogue from Pompeii, about 100 BC, in the
            National Archaeological Museum, Naples. Photo by Carole Raddato, from Wikimedia Commons,
            recolored for the game and used under{' '}
            <a href="https://creativecommons.org/licenses/by-sa/2.0/" rel="noreferrer">
              CC BY-SA 2.0
            </a>
            .
          </li>
          <li>
            <b>Player tokens:</b> twenty animals drawn for Jackdaw, five of them birds. Each has a
            crest in Avalon.
          </li>
        </ul>
      </section>

      <nav className="cat-about__nav">
        <Link href="/" className="jd-plaque jd-plaque--small">
          Back home
        </Link>
        <Link href="/games" className="jd-link">
          Browse the games
        </Link>
        <a href="https://lastivka.dev/guide/jackdaw/" className="jd-link" rel="noopener">
          Lastivka field guide ↗
        </a>
      </nav>
    </main>
  );
}
