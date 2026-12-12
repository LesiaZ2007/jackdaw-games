import { getRuntime } from '@/lib/runtime';
import { LIVE_RESULT_MAX, liveSecret, takeLiveResult } from '@/lib/live';

export const dynamic = 'force-dynamic';

/** POST: a live room's signed report (only the Durable Object knows the secret). */
export async function POST(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const secret = liveSecret();
  if (!secret)
    return Response.json({ error: { code: 'NO_LIVE', message: 'Off.' } }, { status: 404 });
  const tooBig = () =>
    Response.json({ error: { code: 'TOO_BIG', message: 'Too large.' } }, { status: 413 });
  if (Number(req.headers.get('content-length') ?? 0) > LIVE_RESULT_MAX) return tooBig();
  const code = (await ctx.params).code.toUpperCase();
  const text = await req.text();
  if (text.length > LIVE_RESULT_MAX) return tooBig();
  const out = await takeLiveResult(
    getRuntime(),
    code,
    text,
    req.headers.get('x-live-signature'),
    secret,
  );
  return Response.json(out.body, { status: out.status });
}
