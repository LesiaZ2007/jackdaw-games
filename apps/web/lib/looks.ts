import type { TrackLook } from '@jackdaw/server';
import type { deviceStore } from './identity';

/** What a browser tells the visit log (packages/server/src/track.ts) about a visit. */

type Store = ReturnType<typeof deviceStore>;

const KEY = 'jackdaw:looks';
/** Leaving the page sends what's new, but only this many times a day. */
const MAX_SENDS = 12;
const MAX_PAGES = 40;

/** Whether the log keeps a page. The server checks this again. */
export const isLogged = (path: string) => /^\/(?:about|games(?:\/[a-z0-9-]+)?)?$/.test(path);

/** How this visit began: the site that linked here (its host only), the link's tag, the page. */
export function arrival(app: boolean) {
  const query = new URLSearchParams(location.search);
  let from: string | undefined;
  try {
    from = new URL(document.referrer).hostname;
  } catch {
    // No referrer.
  }
  return {
    from,
    tag: query.get('utm_source') ?? query.get('ref') ?? undefined,
    // A lobby's address holds its code, which nobody needs here.
    at: location.pathname.replace(/^\/r\/.*/, '/r/'),
    app,
  };
}

type WithHints = Navigator & {
  userAgentData?: { getHighEntropyValues?(hints: string[]): Promise<{ model?: string }> };
};

/** The screen and window, and the model where the browser says (Chrome on Android mostly does). */
export async function screenOf() {
  const size = {
    sw: screen.width,
    sh: screen.height,
    vw: window.innerWidth,
    vh: window.innerHeight,
    dpr: window.devicePixelRatio,
    touch: navigator.maxTouchPoints,
  };
  try {
    const hints = await (navigator as WithHints).userAgentData?.getHighEntropyValues?.(['model']);
    return { ...size, model: hints?.model || undefined };
  } catch {
    return size;
  }
}

/** How far down the page the window is, in tens, and the last heading that has come up. */
export function measure(): Omit<TrackLook, 'path'> {
  const room = (el: Element) => el.scrollHeight - el.clientHeight;
  const main = document.querySelector('main');
  // On a laptop the list of games scrolls inside a page that doesn't.
  const page =
    main && room(document.documentElement) < 40 && getComputedStyle(main).overflowY === 'auto'
      ? main
      : document.documentElement;
  if (room(page) < 40) return {};
  const share = Math.min(1, Math.max(0, page.scrollTop / room(page)));
  const depth = share > 0.97 ? 100 : Math.floor(share * 10) * 10;
  let reached: string | undefined;
  if (depth > 0)
    for (const h of document.querySelectorAll('main h2, main h3')) {
      const { top, height } = h.getBoundingClientRect();
      if (height > 0 && top < window.innerHeight * 0.7) reached = h.textContent?.trim();
    }
  return { depth, ...(reached ? { reached } : {}) };
}

/** Away from a page for this long, coming back to it is a new stop. */
const AWAY_MS = 30 * 60_000;

interface Kept {
  /** When the page was last put away. */
  left?: number;
  pages: TrackLook[];
  sends: number;
  fresh: boolean;
}

/** The pages looked at since the day's visit began, kept on the device between page loads. */
export class Looks {
  constructor(private store: Store) {}

  private read(): Kept {
    try {
      const kept = JSON.parse(this.store.getItem(KEY) ?? '') as Kept;
      if (Array.isArray(kept.pages)) return kept;
    } catch {
      // Nothing yet, or not ours.
    }
    return { pages: [], sends: 0, fresh: false };
  }

  clear() {
    this.store.removeItem(KEY);
  }

  /**
   * Notes the page they're on, keeping the furthest they got down it. Coming back to a page after
   * another one is a new stop.
   */
  see(look: TrackLook, now = Date.now()) {
    const kept = this.read();
    const last = kept.pages.at(-1);
    const was = last?.path === look.path ? last : undefined;
    if (was ? (look.depth ?? -1) <= (was.depth ?? -1) : kept.pages.length >= MAX_PAGES) return;
    if (was) Object.assign(was, look);
    else kept.pages.push({ ...look, at: now });
    this.store.setItem(KEY, JSON.stringify({ ...kept, fresh: true }));
  }

  /** The page came to the front, for the first time or again. */
  back(path: string, now = Date.now()) {
    const { left, ...kept } = this.read();
    if (left === undefined) return;
    const again = now - left > AWAY_MS && kept.pages.length < MAX_PAGES;
    if (again) kept.pages.push({ path, at: now });
    this.store.setItem(KEY, JSON.stringify({ ...kept, fresh: again || kept.fresh }));
  }

  /** The page was put away after `ms` in front of them. */
  stay(path: string, ms: number, now = Date.now()) {
    const kept = this.read();
    const last = kept.pages.at(-1);
    const secs = Math.round(ms / 1000);
    if (last?.path !== path || secs < 1) return;
    last.secs = (last.secs ?? 0) + secs;
    this.store.setItem(KEY, JSON.stringify({ ...kept, left: now, fresh: true }));
  }

  /**
   * A new page has loaded. What the last one sent as it closed may not have got out, so the next
   * send has it all again, even from a lobby. The log keeps only the latest list.
   */
  again() {
    const kept = this.read();
    if (kept.pages.length === 0 || kept.fresh) return;
    this.store.setItem(KEY, JSON.stringify({ ...kept, fresh: true }));
  }

  /** The pages to send now, or null when nothing's new or it's been sent often enough. */
  toSend(): TrackLook[] | null {
    const kept = this.read();
    if (!kept.fresh || kept.sends >= MAX_SENDS) return null;
    this.store.setItem(KEY, JSON.stringify({ ...kept, sends: kept.sends + 1, fresh: false }));
    return kept.pages;
  }
}
