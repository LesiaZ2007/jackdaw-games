import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { createTracker } from '@jackdaw/server';
import { boxes } from '@/lib/games-lite';
import { getStorage } from '@/lib/storage';
import { passIsGood, TRACK_COOKIE } from '@/lib/track-login';
import { Notice } from '../parts';
import { TrackLog } from './log';
import { RANGES } from './sums';
import './track.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Visits',
  robots: { index: false, follow: false },
};

const WHY: Record<string, string> = {
  wrong: 'That isn’t the password.',
  wait: 'Too many tries. Wait 15 minutes and try again.',
};

/** Who came and what was played, for whoever runs the site. Not there without a password set. */
export default async function TrackPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string; no?: string }>;
}) {
  const password = process.env.JACKDAW_TRACK_PASSWORD;
  if (!password) notFound();
  const { days: asked, no } = await searchParams;

  if (!passIsGood(password, (await cookies()).get(TRACK_COOKIE)?.value)) {
    const why = WHY[no ?? ''];
    return (
      <main className="state-page papered">
        <Notice title="Visits">
          <p>Who came to the table, and what they played.</p>
          <form method="post" action="/track/login" className="track-lock">
            <label htmlFor="password" className="jd-label">
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              className="jd-input"
              autoComplete="current-password"
              required
              aria-invalid={why ? true : undefined}
              aria-describedby={why ? 'why' : undefined}
            />
            {why && (
              <p id="why" className="track-lock__why" role="alert">
                {why}
              </p>
            )}
            <button className="jd-plaque jd-plaque--go">Open</button>
          </form>
        </Notice>
      </main>
    );
  }

  const days = RANGES.find((r) => String(r.days) === asked)?.days ?? 7;
  const entries = await createTracker({ storage: getStorage() }).list(days);
  const games = Object.fromEntries(boxes.map((b) => [b.meta.id, b.meta.name]));
  return <TrackLog days={days} entries={entries} games={games} />;
}
