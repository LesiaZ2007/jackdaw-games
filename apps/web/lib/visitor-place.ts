/**
 * Where a visitor is, for the visit log behind /track. Vercel works it out and puts it in
 * x-vercel-ip-* headers. Cloudflare gives it to the Worker as `request.cf` instead, so the Worker
 * (worker/index.ts) writes the same headers from that, after dropping any the visitor sent.
 */
export interface CfPlace {
  city?: unknown;
  regionCode?: unknown;
  country?: unknown;
  latitude?: unknown;
  longitude?: unknown;
}

/** Headers that say where a visitor is. OpenNext copies its own set onto Vercel's names. */
const PLACE_HEADERS = [
  'x-vercel-ip-city',
  'x-vercel-ip-country-region',
  'x-vercel-ip-country',
  'x-vercel-ip-latitude',
  'x-vercel-ip-longitude',
  'x-open-next-city',
  'x-open-next-region',
  'x-open-next-country',
  'x-open-next-latitude',
  'x-open-next-longitude',
];

/** Rewrites `headers` in place, so the only place in them is the one Cloudflare gave. */
export function setVisitorPlace(headers: Headers, cf: CfPlace | null | undefined): void {
  for (const name of PLACE_HEADERS) headers.delete(name);
  const put = (name: string, value: unknown) => {
    // Header values are Latin-1 only and cities aren't, so they're percent-encoded, as on Vercel.
    if (typeof value === 'string' && value) headers.set(name, encodeURIComponent(value));
  };
  put('x-vercel-ip-city', cf?.city);
  put('x-vercel-ip-country-region', cf?.regionCode);
  put('x-vercel-ip-country', cf?.country);
  put('x-vercel-ip-latitude', cf?.latitude);
  put('x-vercel-ip-longitude', cf?.longitude);
}
