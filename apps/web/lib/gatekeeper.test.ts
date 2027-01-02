import { describe, expect, it, vi } from 'vitest';
import { checked, turnAway, type Gate } from './gatekeeper';

const SITE = 'https://jackdaw.lastivka.dev';
const load = (path: string, headers: Record<string, string> = {}) =>
  new Request(SITE + path, { headers: { accept: 'text/html', ...headers } });
const report = (body: unknown, referer = `${SITE}/games`) =>
  new Request(`${SITE}/api/visit`, {
    method: 'POST',
    headers: {
      'x-player-token': 'secret',
      'content-length': String(JSON.stringify(body).length),
      referer,
    },
    body: JSON.stringify(body),
  });
const gate = (blocked: boolean) => ({
  check: vi.fn<Gate['check']>(async () => blocked),
  page: vi.fn<Gate['page']>(async () => new Response('no', { status: 403 })),
});

describe('turnAway', () => {
  it('checks page loads and visit reports, and nothing a game needs', () => {
    expect(checked(load('/games'))).toBe('page');
    expect(checked(load('/r/WREN'))).toBe('page');
    expect(checked(report({}))).toBe('visit');
    expect(checked(load('/track'))).toBeUndefined();
    expect(checked(load('/api/rooms/WREN'))).toBeUndefined();
    expect(checked(load('/games', { 'sec-fetch-dest': 'empty' }))).toBeUndefined();
    expect(checked(load('/games', { accept: '*/*' }))).toBeUndefined();
    expect(checked(new Request(`${SITE}/api/rooms`, { method: 'POST' }))).toBeUndefined();
  });

  it('lets everyone else in', async () => {
    expect(await turnAway(load('/'), gate(false))).toBeUndefined();
    expect(await turnAway(load('/'), undefined)).toBeUndefined();
  });

  it('answers a blocked page load with the gate’s page, and a report with nothing', async () => {
    expect((await turnAway(load('/'), gate(true)))?.status).toBe(403);
    expect((await turnAway(report({}), gate(true)))?.status).toBe(204);
  });

  it('lets a visitor in when the gate fails', async () => {
    const broken = { ...gate(true), check: () => Promise.reject(new Error('down')) };
    expect(await turnAway(load('/'), broken)).toBeUndefined();
  });

  it('still turns a blocked visitor away when the page fails', async () => {
    const broken = { ...gate(true), page: () => Promise.reject(new Error('down')) };
    expect((await turnAway(load('/'), broken))?.status).toBe(403);
  });

  it('passes on the report and leaves the body to read, without tokens', async () => {
    const g = gate(false);
    const req = report(
      { driver: true, arrived: { from: 'a.com' }, name: 'Wren' },
      `${SITE}/r/WREN`,
    );
    await turnAway(req, g);
    const visit = g.check.mock.calls[0]![0];
    expect(visit.report).toEqual({ driver: true, from: 'a.com', screen: undefined });
    expect(visit.invited).toBe(true);
    expect(JSON.stringify(visit)).not.toContain('secret');
    expect(((await req.json()) as { name: string }).name).toBe('Wren');
  });
});
