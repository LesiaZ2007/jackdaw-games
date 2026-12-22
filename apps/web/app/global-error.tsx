'use client';

import { Plaque } from '@jackdaw/ui';
import { Notice } from './parts';
import '@jackdaw/ui/tokens.css';
import '@jackdaw/ui/kit.css';
import './globals.css';

/**
 * The last resort: the root layout itself failed, so this draws its own <html> and <body>. It
 * uses plain links, since the router may be what broke, and the fonts fall back to the tokens'
 * system stacks.
 */
export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="jd-table">
        <main className="state-page papered">
          <Notice
            title="Something went wrong"
            actions={
              <>
                <Plaque go onClick={reset}>
                  Try again
                </Plaque>
                <a href="/" className="jd-plaque">
                  Back home
                </a>
              </>
            }
          >
            <p>Jackdaw couldn&rsquo;t start. Try again, or reload the page.</p>
          </Notice>
        </main>
      </body>
    </html>
  );
}
