import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryStorage, storageFromEnv, UpstashStorage } from './storage';

describe('MemoryStorage', () => {
  it('expires keys after their TTL', async () => {
    let now = 0;
    const s = new MemoryStorage(() => now);
    await s.set('a', '1', 10);
    expect(await s.get('a')).toBe('1');
    now = 10_000;
    expect(await s.get('a')).toBeNull();
  });

  it('setIfAbsent only creates once', async () => {
    const s = new MemoryStorage();
    expect(await s.setIfAbsent('lock', 'x', 5)).toBe(true);
    expect(await s.setIfAbsent('lock', 'y', 5)).toBe(false);
    await s.delIfEquals('lock', 'y');
    expect(await s.get('lock')).toBe('x');
    await s.delIfEquals('lock', 'x');
    expect(await s.get('lock')).toBeNull();
  });

  it('stores hash fields', async () => {
    const s = new MemoryStorage();
    await s.hset('seen', 'p1', '100', 60);
    await s.hset('seen', 'p2', '200', 60);
    expect(await s.hgetall('seen')).toEqual({ p1: '100', p2: '200' });
  });
});

describe('UpstashStorage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reads many hashes in one request, in order', async () => {
    const fetch = vi.fn(async (_url: string, init: { body: string }) => {
      const commands = JSON.parse(init.body) as string[][];
      return Response.json(commands.map(([, key]) => ({ result: key === 'b' ? [] : ['k', key] })));
    });
    vi.stubGlobal('fetch', fetch);
    const s = new UpstashStorage('https://x', 't');
    expect(await s.hgetallMany(['a', 'b', 'c'])).toEqual([{ k: 'a' }, {}, { k: 'c' }]);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0]![0]).toBe('https://x/pipeline');
  });
});

describe('storageFromEnv', () => {
  it('uses memory locally and refuses to run on Vercel without Redis', () => {
    expect(storageFromEnv({}).kind).toBe('memory');
    expect(() => storageFromEnv({ VERCEL: '1' })).toThrow(/KV_REST_API_URL/);
    expect(storageFromEnv({ KV_REST_API_URL: 'https://x', KV_REST_API_TOKEN: 't' }).kind).toBe(
      'upstash',
    );
  });

  it('refuses memory in production unless it is asked for', () => {
    expect(() => storageFromEnv({ NODE_ENV: 'production' })).toThrow(/JACKDAW_STORAGE=memory/);
    expect(storageFromEnv({ NODE_ENV: 'production', JACKDAW_STORAGE: 'memory' }).kind).toBe(
      'memory',
    );
    expect(storageFromEnv({ NODE_ENV: 'development' }).kind).toBe('memory');
    expect(
      storageFromEnv({
        NODE_ENV: 'production',
        UPSTASH_REDIS_REST_URL: 'https://x',
        UPSTASH_REDIS_REST_TOKEN: 't',
      }).kind,
    ).toBe('upstash');
  });
});
