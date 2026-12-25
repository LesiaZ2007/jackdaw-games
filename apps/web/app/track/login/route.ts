import { clientIp } from '@jackdaw/server';
import { getStorage } from '@/lib/storage';
import { makePass, passwordMatches, STAY_SECONDS, takeTry, TRACK_COOKIE } from '@/lib/track-login';

export const dynamic = 'force-dynamic';

/** Longer than any password anyone would set. */
const MAX_FORM_BYTES = 2048;

const back = (query: string, cookie?: string) =>
  new Response(null, {
    status: 303,
    headers: {
      location: `/track${query}`,
      'cache-control': 'no-store',
      ...(cookie ? { 'set-cookie': cookie } : {}),
    },
  });

const cookie = (value: string, seconds: number) =>
  `${TRACK_COOKIE}=${value}; Path=/track; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Strict`;

/** The password form on /track, and its Sign out button (a `leave` field). */
export async function POST(req: Request): Promise<Response> {
  const password = process.env.JACKDAW_TRACK_PASSWORD;
  if (!password) return new Response('Not found', { status: 404 });
  const text = await req.text();
  if (text.length > MAX_FORM_BYTES) return back('?no=wrong');
  const form = new URLSearchParams(text);
  if (form.has('leave')) return back('', cookie('', 0));

  const ip = clientIp(req, process.env.JACKDAW_IP_HEADER || undefined);
  const giveBack = await takeTry(getStorage(), password, ip);
  if (!giveBack) return back('?no=wait');
  if (!passwordMatches(password, form.get('password') ?? '')) return back('?no=wrong');
  await giveBack();
  return back('', cookie(makePass(password), STAY_SECONDS));
}
