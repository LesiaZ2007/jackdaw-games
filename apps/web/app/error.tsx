'use client';

import Link from 'next/link';
import { Plaque } from '@jackdaw/ui';
import { Notice } from './parts';

/** A page that threw while drawing. The rest of the app (and the lobby behind it) is untouched. */
export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="state-page papered">
      <Notice
        title="Something went wrong"
        actions={
          <>
            <Plaque go onClick={reset}>
              Try again
            </Plaque>
            <Link href="/" className="jd-plaque">
              Back home
            </Link>
          </>
        }
      >
        <p>That didn&rsquo;t load. Try again, or head home and pick up from there.</p>
      </Notice>
    </main>
  );
}
