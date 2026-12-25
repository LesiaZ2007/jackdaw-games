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
    looks.see({ path: '/' });
    looks.see({ path: '/', depth: 50, reached: 'Card games' });
    looks.see({ path: '/', depth: 20, reached: 'New' });
    const pages = [{ path: '/', depth: 50, reached: 'Card games' }];
    expect(looks.toSend()).toEqual(pages);
    looks.see({ path: '/', depth: 50 });
    expect(looks.toSend()).toBeNull();
    looks.see({ path: '/about' });
    expect(looks.toSend()).toEqual([...pages, { path: '/about' }]);
  });

  it('stops after six sends until the next day’s visit clears it', () => {
    const looks = new Looks(store());
    const sent = Array.from({ length: 9 }, (_, i) => {
      looks.see({ path: '/', depth: i * 10 });
      return looks.toSend();
    });
    expect(sent.filter(Boolean)).toHaveLength(6);
    looks.clear();
    looks.see({ path: '/' });
    expect(looks.toSend()).toEqual([{ path: '/' }]);
  });

  it('leaves out lobbies and the log itself', () => {
    expect(['/', '/about', '/games', '/games/risk'].every(isLogged)).toBe(true);
    expect(['/r/WREN', '/track', '/tv/WREN', '/demo'].some(isLogged)).toBe(false);
  });
});
