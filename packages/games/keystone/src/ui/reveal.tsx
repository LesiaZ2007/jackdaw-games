'use client';

import { Token, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import { usesAll, type KeystoneReveal } from '../rules';
import './keystone.css';

/** The whole wall: every word there was, with gaps where nobody found one. */
function Wall({ rv, players, tv }: { rv: KeystoneReveal; players: ScreenPlayer[]; tv?: boolean }) {
  const solo = players.length === 1;
  const words = tv
    ? [...rv.words].sort((a, b) => Number(!a.by.length) - Number(!b.by.length)).slice(0, 48)
    : rv.words;
  return (
    <section className={`kst kst-reveal${tv ? ' kst-reveal--tv' : ''}`}>
      <p>
        {rv.letters.toUpperCase().slice(1)} and <b>{rv.letters[0]!.toUpperCase()}</b>
      </p>
      <ul aria-label="The words">
        {words.map(({ word, by }) => (
          <li
            key={word}
            className={`${by.length ? '' : 'is-missed'}${by.length && usesAll(word) ? ' is-seven' : ''}`}
            style={{ flexGrow: word.length }}
          >
            {word}
            {!solo && by.length > 0 && (
              <span>
                {by.slice(0, 4).map((id) => {
                  const p = players.find((x) => x.id === id);
                  return (
                    p && <Token key={id} avatar={p.avatar} size={tv ? 26 : 18} title={p.name} />
                  );
                })}
                {by.length > 4 && `+${by.length - 4}`}
              </span>
            )}
          </li>
        ))}
      </ul>
      <p className="kst-note">
        Outlined words are ones nobody found.
        {words.length < rv.words.length && ' The rest are on your phones.'}
        {rv.double && ' Words that only one player found counted double.'}
      </p>
    </section>
  );
}

export const Reveal: NonNullable<GameUi['Reveal']> = ({ result, players }) => (
  <Wall rv={result.reveal as KeystoneReveal} players={players} />
);
export const TvReveal: NonNullable<GameUi['TvReveal']> = ({ result, players }) => (
  <Wall rv={result.reveal as KeystoneReveal} players={players} tv />
);
