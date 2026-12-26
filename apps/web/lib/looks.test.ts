import { describe, expect, it } from 'vitest';
import { isLogged, Looks } from './looks';

function store() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

describe('Looks', () => {
  it('keeps the furthest down each page, and sends only what is new', () => {
    const looks = new Looks(store());
    expect(looks.toSend()).toBeNull();
    looks.see({ path: '/' }, 1000);
    looks.see({ path: '/', depth: 50, reached: 'Card games' });
    looks.see({ path: '/', depth: 20, reached: 'New' });
    const pages = [{ path: '/', at: 1000, depth: 50, reached: 'Card games' }];
    expect(looks.toSend()).toEqual(pages);
    looks.see({ path: '/', depth: 50 });
    expect(looks.toSend()).toBeNull();
    looks.see({ path: '/about' }, 2000);
    expect(looks.toSend()).toEqual([...pages, { path: '/about', at: 2000 }]);
  });

  it('notes the way through the site: how long on each page, and coming back', () => {
    const min = 60_000;
    const looks = new Looks(store());
    looks.see({ path: '/' }, 0);
    looks.stay('/', 20_000, 20_000);
    looks.see({ path: '/about' }, 20_000);
    looks.stay('/about', 400, 20_400);
    looks.see({ path: '/' }, 21_000);
    looks.stay('/', 5000, 26_000);
    // A minute behind another tab is the same stop; an hour isn't.
    looks.back('/', min);
    looks.stay('/', 5000, 2 * min);
    looks.back('/', 62 * min);
    expect(looks.toSend()).toEqual([
      { path: '/', at: 0, secs: 20 },
      { path: '/about', at: 20_000 },
      { path: '/', at: 21_000, secs: 10 },
      { path: '/', at: 62 * min },
    ]);
  });

  it('sends the list again after a new page load, in case the last one was lost', () => {
    const looks = new Looks(store());
    looks.again();
    expect(looks.toSend()).toBeNull();
    looks.see({ path: '/' }, 0);
    expect(looks.toSend()).toEqual([{ path: '/', at: 0 }]);
    looks.again();
    expect(looks.toSend()).toEqual([{ path: '/', at: 0 }]);
    expect(looks.toSend()).toBeNull();
  });

  it('stops after twelve sends until the next day’s visit clears it', () => {
    const looks = new Looks(store());
    const sent = Array.from({ length: 15 }, (_, i) => {
      looks.see({ path: '/', depth: i * 5 });
      return looks.toSend();
    });
    expect(sent.filter(Boolean)).toHaveLength(12);
    looks.clear();
    looks.see({ path: '/' }, 7);
    expect(looks.toSend()).toEqual([{ path: '/', at: 7 }]);
  });

  it('leaves out lobbies and the log itself', () => {
    expect(['/', '/about', '/games', '/games/risk'].every(isLogged)).toBe(true);
    expect(['/r/WREN', '/track', '/tv/WREN', '/demo'].some(isLogged)).toBe(false);
  });
});
