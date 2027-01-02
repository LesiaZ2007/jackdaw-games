/**
 * Scripted visitors. Another Worker on the same account keeps the list of them and answers whether
 * to turn a visitor away (wrangler.jsonc, GATE). Only page loads and visit reports are checked:
 * sockets and game calls never are, so nobody is stopped mid-game. Without an answer, they come in.
 */
export interface Gate {
  check(visit: GateVisit): Promise<boolean>;
  page(): Promise<Response>;
}

interface GateVisit {
  url: string;
  headers: [string, string][];
  cf: Record<string, unknown>;
  /** Opening a lobby's link. */
  invited: boolean;
  /** What the browser says about itself (lib/looks.ts). Only on a visit report. */
  report?: { driver?: unknown; from?: unknown; screen?: unknown };
}

/** These open things, so they stay here. */
const PRIVATE = ['cookie', 'authorization', 'x-player-token'];
const CF = ['country', 'city', 'timezone', 'asOrganization', 'httpProtocol', 'tlsVersion'];
const WAIT_MS = 1500;
const MAX_REPORT = 16_384;

const isInvite = (path: string) => path.startsWith('/r/');

/** 'page', 'visit', or nothing to check. /track has its own password. */
export function checked(req: Request): 'page' | 'visit' | undefined {
  const { pathname } = new URL(req.url);
  if (req.method === 'POST') return pathname === '/api/visit' ? 'visit' : undefined;
  if (req.method !== 'GET' || /^\/(?:api|track|_next)(?:\/|$)/.test(pathname)) return;
  if (!(req.headers.get('accept') ?? '').includes('text/html')) return;
  const dest = req.headers.get('sec-fetch-dest');
  return !dest || dest === 'document' ? 'page' : undefined;
}

async function reportOf(req: Request): Promise<GateVisit['report']> {
  if (Number(req.headers.get('content-length') ?? Infinity) > MAX_REPORT) return {};
  try {
    const body = (await req.clone().json()) as {
      driver?: unknown;
      arrived?: { from?: unknown };
      screen?: unknown;
    };
    return { driver: body.driver, from: body.arrived?.from, screen: body.screen };
  } catch {
    return {};
  }
}

function cameFromInvite(req: Request): boolean {
  try {
    return isInvite(new URL(req.headers.get('referer') ?? '').pathname);
  } catch {
    return false;
  }
}

const inTime = <T>(answer: Promise<T>): Promise<T | undefined> => {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<undefined>((done) => {
    timer = setTimeout(() => done(undefined), WAIT_MS);
  });
  return Promise.race([answer, late]).finally(() => clearTimeout(timer));
};

/** The answer for a visitor who is turned away, or nothing for everyone else. */
export async function turnAway(
  req: Request,
  gate: Gate | undefined,
): Promise<Response | undefined> {
  const kind = gate && checked(req);
  if (!kind) return;
  try {
    const cf = (req as Request & { cf?: Record<string, unknown> }).cf ?? {};
    const visit: GateVisit = {
      url: req.url,
      headers: [...req.headers].filter(([name]) => !PRIVATE.includes(name)),
      cf: Object.fromEntries(CF.map((key) => [key, cf[key]])),
      invited: kind === 'page' ? isInvite(new URL(req.url).pathname) : cameFromInvite(req),
      ...(kind === 'visit' ? { report: await reportOf(req) } : {}),
    };
    if (!(await inTime(gate.check(visit)))) return;
  } catch {
    return;
  }
  const headers = { 'cache-control': 'no-store' };
  if (kind === 'visit') return new Response(null, { status: 204, headers });
  const page = await inTime(gate.page()).catch(() => undefined);
  return page ?? new Response('This page isn’t available right now.', { status: 403, headers });
}
