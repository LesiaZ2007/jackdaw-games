import type { Lobby } from '@jackdaw/engine';
import { rps } from '@jackdaw/game-rps';
import { describe, expect, it, vi } from 'vitest';
import { createHttpHandlers } from './http';
import { createRoomRuntime } from './runtime';
import { MemoryStorage } from './storage';
import {
  cleanLooks,
  cleanScreen,
  createTracker,
  trackChanges,
  trackFrom,
  type TrackEntry,
} from './track';

const WREN = 'token-wren-0123456789';
const ROOK = 'token-rook-0123456789';
const DAY = 24 * 60 * 60 * 1000;
const NOON = Date.UTC(2026, 11, 25, 12);
const IP = '203.0.113.77';

const PHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148';
const LAPTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0';

/** Memory storage that keeps every key and value ever written, to look through afterwards. */
class Watched extends MemoryStorage {
  wrote: string[] = [];
  override async set(key: string, value: string, ttl: number) {
    this.wrote.push(key, value);
    return super.set(key, value, ttl);
  }
  override async hset(key: string, field: string, value: string, ttl: number) {
    this.wrote.push(key, field, value);
    return super.hset(key, field, value, ttl);
  }
}

function setup(track = true) {
  let t = NOON;
  const now = () => t;
  const storage = new Watched(now);
  const runtime = createRoomRuntime({
    storage,
    games: { rps },
    now,
    readCacheMs: 0,
    sleep: () => new Promise((r) => setTimeout(r, 1)),
    track,
  });
  const http = createHttpHandlers(runtime);
  const request = (token: string, body: unknown, agent = PHONE, city = 'S%C3%A3o%20Paulo') =>
    new Request('https://example.test/api', {
      method: 'POST',
      headers: {
        'x-player-token': token,
        'x-forwarded-for': IP,
        'x-vercel-ip-city': city,
        'x-vercel-ip-country-region': 'SP',
        'x-vercel-ip-country': 'BR',
        'x-vercel-ip-latitude': '-23.5475',
        'x-vercel-ip-longitude': '-46.6361',
        'user-agent': agent,
      },
      body: JSON.stringify(body),
    });
  const log = () => createTracker({ storage, now }).list(90);
  return { storage, runtime, http, request, log, advance: (ms: number) => (t += ms) };
}

type Env = ReturnType<typeof setup>;

async function table(env: Env) {
  const made = await env.http.createLobby(env.request(WREN, { name: 'Wren', gameId: 'rps' }));
  const { code } = (await made.json()) as { code: string };
  await env.http.postLobby(env.request(ROOK, { type: 'join', name: 'Rook' }, LAPTOP, 'Oslo'), code);
  return code;
}

const kinds = (entries: TrackEntry[]) => entries.map((e) => e.kind).sort();

describe('the visit log', () => {
  it('records who opened and joined a lobby, from where and on what', async () => {
    const env = setup();
    const code = await table(env);
    const entries = await env.log();
    expect(entries.find((e) => e.kind === 'created')).toEqual({
      kind: 'created',
      at: NOON,
      name: 'Wren',
      code,
      gameId: 'rps',
      place: { city: 'São Paulo', region: 'SP', country: 'BR', lat: -23.5, lon: -46.6 },
      device: 'phone',
      who: expect.stringMatching(/^[0-9a-f]{12}$/),
      id: expect.any(String),
    });
    expect(entries.find((e) => e.kind === 'joined')).toMatchObject({
      name: 'Rook',
      code,
      place: { city: 'Oslo' },
      device: 'computer',
    });
  });

  it('takes out only the entries asked for, with their pages', async () => {
    const env = setup();
    await env.http.visit(env.request(WREN, {}));
    await env.http.visit(env.request(WREN, { pages: [{ path: '/about' }] }));
    env.advance(DAY);
    await env.http.visit(env.request(ROOK, {}));
    const tracker = createTracker({ storage: env.storage, now: () => NOON + DAY });
    const [rook, wren] = await tracker.list(90);
    expect(wren!.pages).toHaveLength(1);
    await tracker.remove([wren!.id, 'nonsense', '2026-12-25_*']);
    expect(await tracker.list(90)).toEqual([rook]);
    expect(await env.storage.hgetall('jackdaw:track:2026-12-25')).toEqual({});
  });

  it('marks everything one device did, whatever the day, without its key', async () => {
    const env = setup();
    await env.http.visit(env.request(WREN, {}));
    const code = await table(env);
    await env.runtime.post(code, WREN, { type: 'start' });
    env.advance(DAY);
    await env.http.visit(env.request(WREN, { name: 'Wren' }));
    const log = await env.log();
    const visits = log.filter((e) => e.kind === 'visit').map((e) => e.who);
    expect(visits).toHaveLength(2);
    expect(new Set([...visits, log.find((e) => e.kind === 'created')!.who]).size).toBe(1);
    const rook = log.find((e) => e.kind === 'joined')!.who;
    expect(rook).not.toBe(visits[0]);
    expect(log.find((e) => e.kind === 'started')!.whos).toEqual([visits[0], rook]);
  });

  it('keeps when each page was opened, unless the clock is far off', async () => {
    const env = setup();
    await env.http.visit(env.request(WREN, {}));
    const pages = [
      { path: '/', at: NOON - 1000, secs: 12.4 },
      { path: '/about', at: NOON - 9 * DAY, secs: -4 },
      { path: '/', at: 'noon' },
    ];
    await env.http.visit(env.request(WREN, { pages }));
    expect((await env.log())[0]!.pages).toEqual([
      { path: '/', at: NOON - 1000, secs: 12 },
      { path: '/about' },
      { path: '/' },
    ]);
  });

  it('takes the token from the body, where a beacon has to put it', async () => {
    const env = setup();
    await env.http.visit(env.request(WREN, {}));
    const beacon = (body: object) =>
      env.http.visit(
        new Request('http://test/api/visit', { method: 'POST', body: JSON.stringify(body) }),
      );
    const pages = [{ path: '/about' }];
    expect((await beacon({ token: WREN, pages })).status).toBe(204);
    expect((await env.log())[0]!.pages).toEqual(pages);
    expect((await beacon({ token: 'short', pages })).status).toBe(401);
    expect((await beacon({ pages })).status).toBe(401);
  });

  it('never stores an address or a device token', async () => {
    const env = setup();
    const code = await table(env);
    await env.http.visit(
      env.request(WREN, {
        name: 'Wren',
        arrived: { from: IP, tag: 'wren@example.test', at: `/r/${code}` },
      }),
    );
    await env.http.visit(
      env.request(WREN, { pages: [{ path: `/r/${code}` }, { path: '/', depth: 40 }] }),
    );
    await env.runtime.post(code, WREN, { type: 'start' }, { ip: IP });
    const all = env.storage.wrote.join('\n');
    expect(all).toContain('jackdaw:track:2026-12-25');
    expect(all).not.toContain(IP);
    expect(all).not.toContain(WREN);
    expect(all).not.toContain(ROOK);
    expect(all).not.toContain('wren@');
    expect(all).not.toContain('-23.54');
    expect(all).not.toContain(`/r/${code}`);
    expect((await env.log()).find((e) => e.kind === 'visit')).toMatchObject({
      via: 'A lobby link',
      pages: [{ path: '/', depth: 40 }],
    });
  });

  it('records a game starting and finishing, with its winner', async () => {
    const env = setup();
    const code = await table(env);
    await env.runtime.post(code, WREN, { type: 'setOptions', options: { rounds: 1 } });
    let s = await env.runtime.post(code, WREN, { type: 'start' });
    env.advance(180_000);
    for (const [token, pick] of [
      [WREN, 'rock'],
      [ROOK, 'scissors'],
    ] as const)
      s = await env.runtime.post(code, token, {
        type: 'action',
        sessionId: s.session!.id,
        seq: s.session!.seq,
        action: { type: 'pick', pick },
      });
    for (let i = 0; i < 20 && s.status === 'in_game'; i++) {
      env.advance(5000);
      const next = await env.runtime.poll(code, { token: WREN });
      if (!('unchanged' in next)) s = next;
    }
    expect(s.status).toBe('results');
    const entries = await env.log();
    expect(kinds(entries)).toEqual(['created', 'finished', 'joined', 'started']);
    expect(entries.find((e) => e.kind === 'started')).toMatchObject({
      gameId: 'rps',
      players: ['Wren', 'Rook'],
    });
    const over = entries.find((e) => e.kind === 'finished')!;
    expect(over.winners).toEqual(['Wren']);
    expect(over.ms).toBeGreaterThanOrEqual(180_000);
    // Going back to the lobby afterwards isn't another finish.
    await env.runtime.post(code, WREN, { type: 'backToLobby' });
    expect(await env.log()).toHaveLength(4);
  });

  it('says a game that was dropped partway had no winners', async () => {
    const env = setup();
    const code = await table(env);
    await env.runtime.post(code, WREN, { type: 'start' });
    await env.runtime.post(code, WREN, { type: 'endGame' });
    const over = (await env.log()).find((e) => e.kind === 'finished')!;
    expect(over).toMatchObject({ gameId: 'rps', players: ['Wren', 'Rook'] });
    expect(over).not.toHaveProperty('winners');
  });

  it('counts bots without naming them', async () => {
    const env = setup();
    const code = await table(env);
    await env.runtime.post(code, WREN, { type: 'addBot' });
    await env.runtime.post(code, WREN, { type: 'start' });
    const entries = await env.log();
    expect(kinds(entries)).toEqual(['created', 'joined', 'started']);
    expect(entries.find((e) => e.kind === 'started')).toMatchObject({
      players: ['Wren', 'Rook'],
      bots: 1,
    });
  });

  it('writes nothing for polls, chat or a repeated join', async () => {
    const env = setup();
    const code = await table(env);
    const before = await env.log();
    await env.runtime.poll(code, { token: WREN });
    await env.runtime.post(code, WREN, { type: 'chat', text: 'hello' });
    await env.http.postLobby(env.request(ROOK, { type: 'join', name: 'Rook' }), code);
    expect(await env.log()).toEqual(before);
  });

  it('logs one visit per device per day', async () => {
    const env = setup();
    for (let i = 0; i < 3; i++)
      expect((await env.http.visit(env.request(WREN, { name: 'Wren' }))).status).toBe(204);
    await env.http.visit(env.request(ROOK, {}));
    expect((await env.log()).map((e) => e.name)).toEqual(expect.arrayContaining(['Wren']));
    expect(await env.log()).toHaveLength(2);
    env.advance(DAY);
    await env.http.visit(env.request(WREN, { name: 'Wren' }));
    expect(await env.log()).toHaveLength(3);
  });

  it('adds the pages looked at to the visit, even once the UTC day has turned over', async () => {
    const env = setup();
    env.advance(11.5 * 60 * 60 * 1000);
    await env.http.visit(env.request(WREN, { name: 'Wren', arrived: {} }));
    await env.http.visit(env.request(WREN, { pages: [{ path: '/', depth: 10 }] }));
    env.advance(60 * 60 * 1000);
    const pages = [
      { path: '/', depth: 80, reached: 'Card games' },
      { path: '/games/risk', depth: 0 },
    ];
    await env.http.visit(env.request(WREN, { pages }));
    const entries = await env.log();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ name: 'Wren', via: 'Direct or unknown', pages });
    // Nobody's visit to add to.
    await env.http.visit(env.request(ROOK, { pages }));
    expect(await env.log()).toHaveLength(1);
  });

  it('keeps only the site’s own pages, tidied', () => {
    expect(
      cleanLooks([
        { path: '/games/risk', depth: 33.4, reached: ` How\na round ${'x'.repeat(100)}` },
        { path: '/games/risk', depth: 90 },
        { path: '/r/WREN' },
        { path: '/track' },
        { path: '/about?x=1' },
        { path: '/about', depth: 400, reached: 7 },
        null,
        'x',
      ]),
    ).toEqual([
      { path: '/games/risk', depth: 33, reached: `How a round ${'x'.repeat(48)}` },
      { path: '/games/risk', depth: 90 },
      { path: '/about' },
    ]);
    expect(cleanLooks({ path: '/' })).toEqual([]);
    expect(
      cleanLooks(Array.from({ length: 60 }, (_, i) => ({ path: `/games/g${i}` }))),
    ).toHaveLength(40);
  });

  it('reads 90 days in one go', async () => {
    const env = setup();
    await table(env);
    const many = vi.spyOn(env.storage, 'hgetallMany');
    expect(await env.log()).toHaveLength(2);
    expect(many).toHaveBeenCalledTimes(1);
    expect(many.mock.calls[0]![0]).toHaveLength(91);
  });

  it('forgets entries after 90 days', async () => {
    const env = setup();
    await table(env);
    env.advance(89 * DAY);
    expect(await env.log()).toHaveLength(2);
    env.advance(2 * DAY);
    expect(await env.log()).toHaveLength(0);
  });

  it('stores nothing at all when it is off', async () => {
    const env = setup(false);
    const code = await table(env);
    await env.runtime.post(code, WREN, { type: 'start' });
    expect((await env.http.visit(env.request(WREN, { name: 'Wren' }))).status).toBe(204);
    expect(env.storage.wrote.join('\n')).not.toContain('jackdaw:track');
  });

  it('never fails a move because the log failed', async () => {
    const env = setup();
    const hset = env.storage.hset.bind(env.storage);
    env.storage.hset = async (key, field, value, ttl) => {
      if (key.startsWith('jackdaw:track')) throw new Error('storage is down');
      return hset(key, field, value, ttl);
    };
    const error = console.error;
    console.error = () => {};
    try {
      const code = await table(env);
      expect((await env.runtime.post(code, WREN, { type: 'start' })).status).toBe('in_game');
    } finally {
      console.error = error;
    }
  });

  it('follows each casino table on its own', () => {
    const player = (id: string, name: string) => ({ id, name }) as Lobby['players'][number];
    const session = (id: string, gameId: string, playerIds: string[]) =>
      ({ id, gameId, playerIds, startedAt: 1000 }) as Lobby['session'];
    const lobby = (tables: unknown[], history: unknown[] = []) =>
      ({
        code: 'WREN',
        status: 'lobby',
        session: null,
        players: [player('w', 'Wren'), player('r', 'Rook')],
        history,
        tables,
      }) as unknown as Lobby;
    const slots = { status: 'in_game', session: session('s1', 'slots', ['w']) };
    const poker = { status: 'in_game', session: session('s2', 'poker', ['r']) };
    expect(trackChanges(lobby([slots]), lobby([slots, poker]), 5000)).toEqual([
      { kind: 'started', at: 5000, code: 'WREN', gameId: 'poker', players: ['Rook'], whos: [null] },
    ]);
    const record = {
      gameId: 'slots',
      startedAt: 1000,
      endedAt: 61_000,
      players: ['w'],
      winners: ['w'],
      names: { w: 'Wren' },
    };
    const over = { ...slots, status: 'results' };
    expect(trackChanges(lobby([slots, poker]), lobby([over, poker], [record]), 61_000)).toEqual([
      {
        kind: 'finished',
        at: 61_000,
        code: 'WREN',
        gameId: 'slots',
        players: ['Wren'],
        whos: [null],
        winners: ['Wren'],
        ms: 60_000,
      },
    ]);
  });

  it('keeps the screen with the visit, in the same write', async () => {
    const env = setup();
    const screen = { sw: 844, sh: 390, vw: 390, vh: 664.4, dpr: 3, touch: 5 };
    await env.http.visit(env.request(WREN, { arrived: {}, screen }));
    expect((await env.log())[0]).toMatchObject({
      device: 'phone',
      screen: { system: 'iPhone', size: [390, 844], window: [390, 664], dpr: 3 },
    });
  });

  it('cleans what a browser says about its screen', () => {
    const size = { sw: 1440, sh: 900, vw: 1200, vh: 700 };
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';
    expect(cleanScreen(size, LAPTOP)).toEqual({
      screen: { system: 'Windows', size: [1440, 900], window: [1200, 700] },
    });
    expect(cleanScreen(size, mac).screen!.system).toBe('Mac');
    expect(cleanScreen({ ...size, touch: 5 }, mac)).toMatchObject({
      device: 'tablet',
      screen: { system: 'iPad', size: [900, 1440] },
    });
    const pixel = cleanScreen(
      { ...size, model: '<b>Pixel 10</b>\n', dpr: 'x' },
      'Linux; Android 16',
    );
    expect(pixel.screen).toMatchObject({ system: 'Android', model: 'bPixel 10b' });
    expect(pixel.screen).not.toHaveProperty('dpr');
    for (const bad of [undefined, 'x', [], {}, { ...size, sw: -1 }, { ...size, vh: 1e9 }])
      expect(cleanScreen(bad, LAPTOP)).toEqual({});
  });

  it('reads the device, and copes with odd headers', () => {
    const device = (agent: string) => trackFrom(new Headers({ 'user-agent': agent })).device;
    expect(device(PHONE)).toBe('phone');
    expect(device(LAPTOP)).toBe('computer');
    expect(device('Mozilla/5.0 (Linux; Android 16; Pixel 10) Chrome/140 Mobile')).toBe('phone');
    expect(device('Mozilla/5.0 (Linux; Android 16; SM-X910) Chrome/140')).toBe('tablet');
    expect(device('Mozilla/5.0 (iPad; CPU OS 19_0 like Mac OS X) Mobile/15E148')).toBe('tablet');
    expect(trackFrom(new Headers())).toEqual({});
    const half = { 'x-vercel-ip-latitude': '95', 'x-vercel-ip-longitude': '10' };
    expect(trackFrom(new Headers(half))).toEqual({});
    expect(trackFrom(new Headers({ 'x-vercel-ip-city': '100%' })).place).toEqual({ city: '100%' });
    expect(
      trackFrom(new Headers({ 'x-vercel-ip-city': `a%0Ab${'x'.repeat(500)}` })).place!.city,
    ).toMatch(/^a bx{57}$/);
  });
});
