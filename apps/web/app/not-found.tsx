import type { Metadata } from 'next';
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { Jackdaw } from './parts';
import './scenes.css';

export const metadata: Metadata = { title: 'Page not found' };

const fill = (color: string) => ({ '--fill': `var(--${color})` }) as CSSProperties;

/** Any address that isn't a page: 4, a gap and 4, with the jackdaw looking pleased about it. */
export default function NotFound() {
  return (
    <main className="sc papered">
      <div className="sc-shelf sc-lost" aria-hidden="true">
        <span className="jd-chit" style={fill('azure')}>
          4
        </span>
        <span className="sc-lost__gap" />
        <span className="sc-lost__perch">
          <Jackdaw />
          <span className="jd-chit" style={fill('vert')}>
            4
          </span>
        </span>
      </div>
      <div className="sc__say">
        <h1 className="jd-display">Page not found</h1>
        <p>A jackdaw has walked off with it. Check the address, or pick a game instead.</p>
        <div className="notice__actions">
          <Link href="/" className="jd-plaque jd-plaque--go">
            Back home
          </Link>
          <Link href="/games" className="jd-plaque">
            See the games
          </Link>
        </div>
        <a href="https://lastivka.dev/guide/jackdaw/" className="jd-link" rel="noopener">
          Back to Lastivka ↗
        </a>
      </div>
    </main>
  );
}
