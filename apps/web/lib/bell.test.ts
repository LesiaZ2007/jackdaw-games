import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openBell } from './bell';

class FakeSocket {
  readyState = 0;
  sent: string[] = [];
  onopen: ((e: Event) => void) | null = null;
  onmessage: ((e: MessageEvent) => void) | null = null;
  onclose: ((e: CloseEvent) => void) | null = null;
  send(data: string) {
    this.sent.push(data);
  }
  close() {
    this.readyState = 3;
  }
  open() {
    this.readyState = 1;
    this.onopen?.({} as Event);
  }
  say(data: string) {
    this.onmessage?.({ data } as MessageEvent);
  }
  drop() {
    this.readyState = 3;
    this.onclose?.({} as CloseEvent);
  }
}

describe('the lobby bell', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function line() {
    const sockets: FakeSocket[] = [];
    const heard: number[] = [];
    const ups: boolean[] = [];
    const bell = openBell(
      () => {
        sockets.push(new FakeSocket());
        return sockets.at(-1)!;
      },
      (v) => heard.push(v),
      (on) => ups.push(on),
    );
    return { bell, sockets, heard, ups };
  }

  it('passes on versions and nothing else', () => {
    const l = line();
    l.sockets[0]!.open();
    l.sockets[0]!.say('7');
    l.sockets[0]!.say('pong');
    l.sockets[0]!.say('');
    expect(l.heard).toEqual([7]);
    expect(l.ups).toEqual([true]);
  });

  it('comes back after a drop', () => {
    const l = line();
    l.sockets[0]!.open();
    l.sockets[0]!.drop();
    expect(l.ups).toEqual([true, false]);
    vi.advanceTimersByTime(1500);
    l.sockets[1]!.open();
    expect(l.ups.at(-1)).toBe(true);
  });

  it('notices a line that went quiet', () => {
    const l = line();
    l.sockets[0]!.open();
    vi.advanceTimersByTime(25_000);
    expect(l.sockets[0]!.sent).toEqual(['ping']);
    vi.advanceTimersByTime(5_000);
    expect(l.ups.at(-1)).toBe(false);
  });

  it('stops trying where sockets are blocked', () => {
    const l = line();
    for (let i = 0; i < 20; i++) {
      l.sockets.at(-1)!.drop();
      vi.advanceTimersByTime(120_000);
    }
    expect(l.sockets.length).toBe(6);
  });

  it('is quiet once closed', () => {
    const l = line();
    l.sockets[0]!.open();
    l.bell.close();
    vi.advanceTimersByTime(120_000);
    expect(l.sockets.length).toBe(1);
    expect(l.ups).toEqual([true]);
  });
});
