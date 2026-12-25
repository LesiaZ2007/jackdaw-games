import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryStorage } from '@jackdaw/server';
import { makePass, passIsGood, STAY_SECONDS, TRIES } from '@/lib/track-login';

const PASSWORD = 'a long password for the birds';
const storage = { now: new MemoryStorage() };
vi.mock('@/lib/storage', () => ({ getStorage: () => storage.now }));

const { POST } = await import('./route');

const send = (fields: Record<string, string>, ip = '203.0.113.5') =>
  POST(
    new Request('https://example.test/track/login', {
      method: 'POST',
      headers: { 'x-forwarded-for': ip },
      body: new URLSearchParams(fields).toString(),
    }),
  );
const guess = (password: string, ip?: string) => send({ password }, ip);

beforeEach(() => {
  storage.now = new MemoryStorage();
  vi.stubEnv('JACKDAW_TRACK_PASSWORD', PASSWORD);
});
afterEach(() => vi.unstubAllEnvs());

describe('the way into /track', () => {
  it('lets the right password in with a locked-down cookie', async () => {
    const res = await guess(PASSWORD);
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe('/track');
    const cookie = res.headers.get('set-cookie')!;
    for (const part of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/track'])
      expect(cookie).toContain(part);
    const pass = /jackdaw_track=([^;]+)/.exec(cookie)![1];
    expect(passIsGood(PASSWORD, pass)).toBe(true);
    expect(cookie).not.toContain(PASSWORD);
  });

  it('gives a wrong password nothing', async () => {
    const res = await guess('magpie');
    expect(res.headers.get('location')).toBe('/track?no=wrong');
    expect(res.headers.get('set-cookie')).toBeNull();
  });

  it('stops an address after its tries, even when they come all at once', async () => {
    const tries = await Promise.all(Array.from({ length: TRIES + 5 }, () => guess('magpie')));
    const said = tries.map((r) => r.headers.get('location'));
    expect(said.filter((l) => l === '/track?no=wrong')).toHaveLength(TRIES);
    // The right password has to wait too, or guessing would still work.
    expect((await guess(PASSWORD)).headers.get('location')).toBe('/track?no=wait');
    expect((await guess(PASSWORD, '198.51.100.9')).headers.get('location')).toBe('/track');
  });

  it('does not use up tries on the right password', async () => {
    for (let i = 0; i < TRIES + 2; i++)
      expect((await guess(PASSWORD)).headers.get('location')).toBe('/track');
  });

  it('is not there without a password set', async () => {
    vi.stubEnv('JACKDAW_TRACK_PASSWORD', '');
    expect((await guess('')).status).toBe(404);
  });

  it('signs out', async () => {
    expect((await send({ leave: '1' })).headers.get('set-cookie')).toContain('Max-Age=0');
  });
});

describe('the pass', () => {
  it('runs out, and stops working when changed or when the password is', () => {
    const now = Date.UTC(2026, 11, 25);
    const pass = makePass(PASSWORD, now);
    expect(passIsGood(PASSWORD, pass, now + 1000)).toBe(true);
    expect(passIsGood(PASSWORD, pass, now + STAY_SECONDS * 1000)).toBe(false);
    expect(passIsGood('another password', pass, now)).toBe(false);
    const [until, sig] = pass.split('.');
    expect(passIsGood(PASSWORD, `${Number(until) + 1}.${sig}`, now)).toBe(false);
    for (const bad of [undefined, '', '.', `${until}.`, `${until}.${'0'.repeat(64)}`])
      expect(passIsGood(PASSWORD, bad, now)).toBe(false);
  });
});
