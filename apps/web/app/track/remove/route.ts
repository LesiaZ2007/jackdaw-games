import { cookies } from 'next/headers';
import { createTracker } from '@jackdaw/server';
import { getStorage } from '@/lib/storage';
import { passIsGood, TRACK_COOKIE } from '@/lib/track-login';
import { RANGES } from '../sums';

export const dynamic = 'force-dynamic';

/** Room for the 500 visits the page offers at once. */
const MAX_FORM_BYTES = 32 * 1024;

/** The form that takes visits out of the log. Needs the same pass as the page. */
export async function POST(req: Request): Promise<Response> {
  const password = process.env.JACKDAW_TRACK_PASSWORD;
  // The cookie is SameSite=Strict, so another site can't send this for whoever is signed in.
  if (!password || !passIsGood(password, (await cookies()).get(TRACK_COOKIE)?.value))
    return new Response('Not found', { status: 404 });
  const text = await req.text();
  if (text.length > MAX_FORM_BYTES) return new Response('Too many at once', { status: 413 });
  const form = new URLSearchParams(text);
  await createTracker({ storage: getStorage() }).remove(form.getAll('id'));
  const days = RANGES.find((r) => String(r.days) === form.get('days'))?.days ?? 7;
  return new Response(null, {
    status: 303,
    headers: { location: `/track?days=${days}`, 'cache-control': 'no-store' },
  });
}
