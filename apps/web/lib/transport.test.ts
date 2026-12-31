import type { LobbySnapshot } from '@jackdaw/engine';
import type { GameUi } from '@jackdaw/ui';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PollingTransport } from './transport';
import { livePollFor } from './use-lobby';

vi.mock('./catalog', () => ({ gameUis: {} }));

const snap = (status: LobbySnapshot['status'], version = 1): LobbySnapshot =>
  ({
    code: 'ABCD',
    version,
    hostId: 'p1',
    status,
    players: [],
    displays: 0,
    selectedGameId: null,
    gameOptions: {},
    botLevel: 'normal',
    history: [],
    historyCount: 0,
    scores: {},
    chat: [],
    reactions: [],
    me: 'p1',
    session: status === 'in_game' ? { id: 's', gameId: 'maze', seq: 1, startedAt: 0 } : null,
    serverNow: 0,
  }) as LobbySnapshot;

function setup(status: LobbySnapshot['status'], doc?: { hidden: boolean }) {
  vi.useFakeTimers();
  let n = 0;
  const fetch = vi.fn(() => {
    n += 1;
    const body = n === 1 ? snap(status) : { unchanged: true, version: 1, online: [], displays: 0 };
    return Promise.resolve(
      new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
  });
  const t = new PollingTransport({
    code: 'ABCD',
    token: 'tok-0123456789abcdef',
    fetch: fetch as unknown as typeof globalThis.fetch,
    document: doc
      ? ({
          hidden: doc.hidden,
          addEventListener: () => {},
          removeEventListener: () => {},
        } as never)
      : undefined,
  });
  return { t, fetch };
}

describe('PollingTransport live polling', () => {
  afterEach(() => vi.useRealTimers());

  it('floors the live pace at 600 ms while in game', async () => {
    const { t, fetch } = setup('in_game');
    t.setLivePoll(200);
    t.subscribe(() => {});
    await vi.advanceTimersByTimeAsync(0);
    expect(fetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(550);
    expect(fetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(100);
    expect(fetch).toHaveBeenCalledTimes(2);
    t.close();
  });

  it('falls back to the normal pace when the tab is hidden', async () => {
    const { t, fetch } = setup('in_game', { hidden: true });
    t.setLivePoll(800);
    t.subscribe(() => {});
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(5000);
    expect(fetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(3100);
    expect(fetch).toHaveBeenCalledTimes(2);
    t.close();
  });

  it('restores the normal pace with null', async () => {
    const { t, fetch } = setup('in_game');
    t.setLivePoll(800);
    t.setLivePoll(null);
    t.subscribe(() => {});
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(1400);
    expect(fetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(200);
    expect(fetch).toHaveBeenCalledTimes(2);
    t.close();
  });

  it('never uses the live pace in a lobby', async () => {
    const { t, fetch } = setup('waiting');
    t.setLivePoll(800);
    t.subscribe(() => {});
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(2000);
    expect(fetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(600);
    expect(fetch).toHaveBeenCalledTimes(2);
    t.close();
  });
});

describe('PollingTransport pacing', () => {
  afterEach(() => vi.useRealTimers());

  it('backs off after failed polls and resets on success', async () => {
    vi.useFakeTimers();
    let calls = 0;
    const fetch = vi.fn(() => {
      calls += 1;
      if (calls <= 2) return Promise.reject(new Error('offline'));
      return Promise.resolve(new Response(JSON.stringify(snap('waiting')), { status: 200 }));
    });
    const t = new PollingTransport({
      code: 'ABCD',
      token: 'tok-0123456789abcdef',
      fetch: fetch as unknown as typeof globalThis.fetch,
    });
    t.subscribe(() => {});
    await vi.advanceTimersByTimeAsync(0);
    expect(fetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(2500);
    expect(fetch).toHaveBeenCalledTimes(2);
    // The second failure waits 4s, not the usual 2.5s.
    await vi.advanceTimersByTimeAsync(3000);
    expect(fetch).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1100);
    expect(fetch).toHaveBeenCalledTimes(3);
    t.close();
  });

  it('slows down after minutes with nothing happening', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify(
            fetch.mock.calls.length === 1
              ? snap('waiting')
              : { unchanged: true, version: 1, online: [], displays: 0 },
          ),
          { status: 200 },
        ),
      ),
    );
    const t = new PollingTransport({
      code: 'ABCD',
      token: 'tok-0123456789abcdef',
      fetch: fetch as unknown as typeof globalThis.fetch,
    });
    t.subscribe(() => {});
    await vi.advanceTimersByTimeAsync(3 * 60_000);
    const before = fetch.mock.calls.length;
    await vi.advanceTimersByTimeAsync(60_000);
    // At the 6s pace, a minute holds about ten polls (not the 15 of the 4s pace).
    expect(fetch.mock.calls.length - before).toBeLessThanOrEqual(10);
    t.close();
  });
});

describe('livePollFor', () => {
  const ui = (over: Partial<GameUi>) => ({ maze: over as GameUi });

  it('uses livePollMs, the per-moment livePoll wins, and a lobby gets null', () => {
    const s = snap('in_game');
    expect(livePollFor(s, ui({ livePollMs: 800 }))).toBe(800);
    expect(livePollFor(s, ui({ livePollMs: 800, livePoll: () => null }))).toBeNull();
    expect(livePollFor(s, ui({ livePollMs: 1500, livePoll: () => 800 }))).toBe(800);
    expect(livePollFor(s, ui({}))).toBeNull();
    expect(livePollFor(s, {})).toBeNull();
    expect(livePollFor(snap('waiting'), ui({ livePollMs: 800 }))).toBeNull();
  });

  it('passes the table view to livePoll', () => {
    const s = { ...snap('in_game'), tableView: { phase: 'play' } };
    const livePoll = vi.fn(() => 700);
    livePollFor(s, ui({ livePoll }));
    expect(livePoll).toHaveBeenCalledWith({ phase: 'play' });
  });
});

describe('PollingTransport with the lobby bell', () => {
  afterEach(() => vi.useRealTimers());

  /** A lobby on a pretend server, whose bell the test rings. */
  function table(livePoll: number | null = null) {
    vi.useFakeTimers();
    let version = 1;
    let heard: (v: number) => void = () => {};
    let up: (on: boolean) => void = () => {};
    const urls: string[] = [];
    const fetch = vi.fn((url: string, init?: RequestInit) => {
      urls.push(url);
      if (init?.method === 'POST') version++;
      const seen = Number(/v=(\d+)/.exec(url)?.[1] ?? 0);
      const body =
        seen === version
          ? { unchanged: true, version, online: [], displays: 0 }
          : snap('in_game', version);
      return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
    });
    const t = new PollingTransport({
      code: 'ABCD',
      token: 'tok-0123456789abcdef',
      fetch: fetch as unknown as typeof globalThis.fetch,
      bell: (h, u) => {
        heard = h;
        up = u;
        return { check: () => {}, close: () => {} };
      },
    });
    const seen: number[] = [];
    t.subscribe((s) => seen.push(s.version));
    t.setLivePoll(livePoll);
    return {
      t,
      fetch,
      urls,
      seen,
      up: (on: boolean) => up(on),
      ring: (v = ++version) => {
        version = Math.max(version, v);
        heard(v);
      },
      stale: (v: number) => heard(v),
    };
  }

  it('shows a move within a moment of the bell, and asks for that version', async () => {
    const b = table();
    await vi.advanceTimersByTimeAsync(10);
    b.up(true);
    await vi.advanceTimersByTimeAsync(2000);
    b.ring();
    await vi.advanceTimersByTimeAsync(5);
    expect(b.seen.at(-1)).toBe(2);
    expect(b.urls.at(-1)).toContain('want=2');
  });

  it('polls only now and then while the bell is on, and as before once it drops', async () => {
    const b = table();
    b.up(true);
    await vi.advanceTimersByTimeAsync(1000);
    const before = b.fetch.mock.calls.length;
    await vi.advanceTimersByTimeAsync(24_000);
    expect(b.fetch.mock.calls.length - before).toBeLessThanOrEqual(2);
    b.up(false);
    const dropped = b.fetch.mock.calls.length;
    await vi.advanceTimersByTimeAsync(6000);
    expect(b.fetch.mock.calls.length - dropped).toBeGreaterThanOrEqual(2);
  });

  it('turns a burst of saves into a few looks', async () => {
    const b = table();
    b.up(true);
    await vi.advanceTimersByTimeAsync(1000);
    const before = b.fetch.mock.calls.length;
    for (let i = 0; i < 20; i++) {
      b.ring();
      await vi.advanceTimersByTimeAsync(50);
    }
    await vi.advanceTimersByTimeAsync(400);
    expect(b.seen.at(-1)).toBe(21);
    expect(b.fetch.mock.calls.length - before).toBeLessThanOrEqual(6);
  });

  it("keeps to a live game's own pace", async () => {
    const b = table(1000);
    b.up(true);
    await vi.advanceTimersByTimeAsync(3000);
    const before = b.fetch.mock.calls.length;
    for (let i = 0; i < 40; i++) {
      b.ring();
      await vi.advanceTimersByTimeAsync(50);
    }
    expect(b.fetch.mock.calls.length - before).toBeLessThanOrEqual(4);
  });

  it('does not poll for its own move', async () => {
    const b = table();
    b.up(true);
    await vi.advanceTimersByTimeAsync(1000);
    const before = b.fetch.mock.calls.length;
    const sent = b.t.send({ type: 'rename', name: 'Wren' });
    b.stale(2);
    await sent;
    await vi.advanceTimersByTimeAsync(2000);
    expect(b.fetch.mock.calls.length - before).toBe(1);
  });

  it('gives up on a version that never comes', async () => {
    const b = table();
    b.up(true);
    await vi.advanceTimersByTimeAsync(1000);
    const before = b.fetch.mock.calls.length;
    b.stale(99);
    await vi.advanceTimersByTimeAsync(9000);
    expect(b.fetch.mock.calls.length - before).toBeLessThanOrEqual(5);
  });
});
