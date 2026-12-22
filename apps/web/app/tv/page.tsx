'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { CodeInput, Plaque } from '@jackdaw/ui';
import { boxes, type BoxEntry } from '@/lib/games-lite';
import { Framed } from '../shelves';
import '../scenes.css';

/** A TV (or any big screen) types a lobby code here to show that lobby's table. */
export default function TvEntry() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  function show() {
    if (code.length !== 4) return setError('Lobby codes are 4 letters.');
    router.push(`/tv/${code}`);
  }

  return (
    <main className="sc sc--tv papered">
      <Lane boxes={boxes.filter((_, i) => i % 2 === 0)} />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          show();
        }}
      >
        <h1 className="jd-display">Show a lobby on this screen</h1>
        <p>
          Type the four letters from any phone in the lobby. This screen shows the table for
          everyone and never sees anyone&apos;s secrets.
        </p>
        <div className="sc-enter">
          <CodeInput value={code} onChange={setCode} size="min(92px, 17vw, 13svh)" />
          <Plaque go type="submit">
            Show lobby
          </Plaque>
        </div>
        {error && <p role="alert">{error}</p>}
        <Link href="/" className="jd-link">
          Back to Jackdaw
        </Link>
      </form>
      <Lane boxes={boxes.filter((_, i) => i % 2 === 1)} back />
    </main>
  );
}

/** A shelf of covers going slowly past. Printed twice, so it loops without a seam. */
function Lane({ boxes: row, back }: { boxes: BoxEntry[]; back?: boolean }) {
  return (
    <div className={back ? 'sc-lane sc-lane--back' : 'sc-lane'} aria-hidden="true">
      {[...row, ...row].map((b, i) => (
        <Framed key={i} box={b} />
      ))}
    </div>
  );
}
