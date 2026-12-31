/**
 * The lobby's bell (docs/LIVE-BELL.md): a socket that says "version N is saved" the moment
 * anything in the lobby changes, so a screen looks right away instead of at its next poll. It
 * carries nothing else. Where there is no bell (Vercel, dev, a network that blocks sockets),
 * screens poll as before.
 */
export interface BellLine {
  /** Make sure the line is still alive (a phone waking up), reconnecting now if it isn't. */
  check(): void;
  close(): void;
}

interface Socket {
  readyState: number;
  send(data: string): void;
  close(): void;
  onopen: ((e: Event) => void) | null;
  onmessage: ((e: MessageEvent) => void) | null;
  onclose: ((e: CloseEvent) => void) | null;
}

const OPEN = 1;
/** How often to check a quiet line, and how long to wait for the answer. */
const PING_MS = 25_000;
const PONG_MS = 5_000;
const RETRY_MIN_MS = 1_000;
const RETRY_MAX_MS = 60_000;
/** Lines that never open mean the network won't have them: stop trying. */
const GIVE_UP_AFTER = 6;

export function openBell(
  connect: () => Socket,
  heard: (version: number) => void,
  up: (on: boolean) => void,
): BellLine {
  let socket: Socket | null = null;
  let retry: ReturnType<typeof setTimeout> | null = null;
  let ping: ReturnType<typeof setInterval> | null = null;
  let pong: ReturnType<typeof setTimeout> | null = null;
  let failed = 0;
  let everOpen = false;
  let closed = false;

  const stopTimers = () => {
    if (ping) clearInterval(ping);
    if (pong) clearTimeout(pong);
    ping = null;
    pong = null;
  };

  /** Let go of the current line (its late events are ignored) and try again later. */
  function lost() {
    const old = socket;
    socket = null;
    stopTimers();
    if (old) {
      old.onopen = old.onmessage = old.onclose = null;
      try {
        old.close();
      } catch {
        // Already gone.
      }
    }
    if (closed) return;
    up(false);
    failed++;
    if (!everOpen && failed >= GIVE_UP_AFTER) return;
    const wait = Math.min(RETRY_MAX_MS, RETRY_MIN_MS * 2 ** (failed - 1));
    if (retry) clearTimeout(retry);
    retry = setTimeout(dial, wait * (0.75 + Math.random() * 0.5));
  }

  function sound() {
    if (socket?.readyState !== OPEN || pong) return;
    socket.send('ping');
    pong = setTimeout(lost, PONG_MS);
  }

  function dial() {
    if (retry) clearTimeout(retry);
    retry = null;
    if (closed || socket) return;
    let s: Socket;
    try {
      s = connect();
    } catch {
      lost();
      return;
    }
    socket = s;
    s.onopen = () => {
      failed = 0;
      everOpen = true;
      ping = setInterval(sound, PING_MS);
      up(true);
    };
    s.onmessage = (e) => {
      if (pong) clearTimeout(pong);
      pong = null;
      const version = Number(e.data);
      if (Number.isInteger(version) && version > 0) heard(version);
    };
    s.onclose = lost;
  }

  dial();
  return {
    check() {
      if (socket) sound();
      else if (everOpen) dial();
    },
    close() {
      closed = true;
      if (retry) clearTimeout(retry);
      lost();
    },
  };
}

/** This lobby's bell, on the deployment that has one (NEXT_PUBLIC_LIVE is set by its build). */
export function bellFor(code: string) {
  if (process.env.NEXT_PUBLIC_LIVE !== '1' || typeof WebSocket === 'undefined') return undefined;
  const url = `${location.origin.replace(/^http/, 'ws')}/bell/${encodeURIComponent(code.toUpperCase())}`;
  return (heard: (version: number) => void, up: (on: boolean) => void) =>
    openBell(() => new WebSocket(url), heard, up);
}
