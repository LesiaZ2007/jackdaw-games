import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type { RoomStorage } from '@jackdaw/server';

/**
 * The lock on /track. JACKDAW_TRACK_PASSWORD is the only secret: it's checked on the way in, and
 * it signs the cookie that follows, so changing it signs everyone out.
 */
export const TRACK_COOKIE = 'jackdaw_track';
export const STAY_SECONDS = 30 * 24 * 60 * 60;
/** Wrong passwords one address may try in a window, before it has to wait the window out. */
export const TRIES = 8;
export const TRY_WINDOW_SECONDS = 15 * 60;

const sign = (password: string, text: string) =>
  createHmac('sha256', password).update(text).digest();

/** Compares without giving away, by how long it took, how much of the guess was right. */
export function passwordMatches(password: string, guess: string): boolean {
  const key = randomUUID();
  return timingSafeEqual(sign(key, password), sign(key, guess));
}

export function makePass(password: string, now = Date.now()): string {
  const until = String(now + STAY_SECONDS * 1000);
  return `${until}.${sign(password, `track-pass:${until}`).toString('hex')}`;
}

export function passIsGood(password: string, pass: string | undefined, now = Date.now()): boolean {
  const m = /^(\d{1,15})\.([0-9a-f]{64})$/.exec(pass ?? '');
  if (!m || Number(m[1]) <= now) return false;
  return timingSafeEqual(Buffer.from(m[2]!, 'hex'), sign(password, `track-pass:${m[1]}`));
}

/**
 * Takes one of an address's tries, before the password is looked at, so many guesses sent at once
 * can't slip through together. Returns how to give it back (the password was right), or null when
 * there are none left. The address is only stored keyed with the password, never as itself.
 */
export async function takeTry(
  storage: RoomStorage,
  password: string,
  address: string,
): Promise<(() => Promise<void>) | null> {
  // A home's IPv6 addresses share their first half, so they share their tries too.
  const from = address.includes(':') ? address.split(':').slice(0, 4).join(':') : address;
  const who = sign(password, `track-try:${from}`).toString('hex').slice(0, 32);
  for (let i = 0; i < TRIES; i++) {
    const key = `jackdaw:track-try:${who}:${i}`;
    if (await storage.setIfAbsent(key, '1', TRY_WINDOW_SECONDS)) return () => storage.del(key);
  }
  return null;
}
