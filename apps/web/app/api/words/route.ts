import { isWord } from '@jackdaw/game-wordhoard';
import { ensureWords } from '@/lib/words';

/**
 * Letterhoard's word list, asked a few words at a time, so a phone can say "not in the word list"
 * before Play without downloading the whole list. `GET /api/words?w=HOARD,QZX` returns
 * `{ unknown: ["QZX"] }`. The list never changes between deploys, so answers cache well.
 */
export async function GET(req: Request) {
  await ensureWords();
  const url = new URL(req.url);
  const raw = url.searchParams.get('w') ?? '';
  const asked = [
    ...new Set(
      raw
        .split(',')
        .map((w) => w.trim().toUpperCase())
        .filter((w) => /^[A-Z]{2,15}$/.test(w)),
    ),
  ]
    .slice(0, 12)
    .sort();
  // Any other spelling of the same question goes to one URL, so the CDN keeps a single answer.
  const canonical = new URLSearchParams({ w: asked.join(',') }).toString();
  if (url.searchParams.toString() !== canonical) {
    url.search = canonical;
    return new Response(null, {
      status: 308,
      headers: { location: url.toString(), 'cache-control': 'public, max-age=86400' },
    });
  }
  return Response.json(
    { unknown: asked.filter((w) => !isWord(w)) },
    { headers: { 'cache-control': 'public, max-age=3600, s-maxage=86400' } },
  );
}
