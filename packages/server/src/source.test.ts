import { describe, expect, it } from 'vitest';
import { sourceOf } from './source';

const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0';
const from = (arrived: object, agent = CHROME) =>
  sourceOf(
    arrived,
    new Request('https://games.example.test/api/visit', { headers: { 'user-agent': agent } }),
  );

describe('sourceOf', () => {
  it.each([
    ['www.linkedin.com', 'LinkedIn'],
    ['lnkd.in', 'LinkedIn'],
    ['com.linkedin.android', 'LinkedIn'],
    ['l.instagram.com', 'Instagram'],
    ['mail.google.com', 'Gmail'],
    ['www.google.co.uk', 'Google'],
    ['com.google.android.googlequicksearchbox', 'Google'],
    ['t.co', 'X'],
    ['netflix.com', 'netflix.com'],
    ['notlinkedin.com', 'notlinkedin.com'],
    ['games.example.test', 'Direct or unknown'],
    ['not a host', 'Direct or unknown'],
    ['203.0.113.77', 'Direct or unknown'],
  ])('names %s %s', (host, name) => expect(from({ from: host })).toBe(name));

  it('believes a link’s own tag first', () => {
    expect(from({ tag: 'ig', from: 'l.facebook.com' })).toBe('Instagram');
    expect(from({ tag: 'Class-Newsletter' })).toBe('class-newsletter');
    expect(from({ tag: 'someone@example.test', from: 'reddit.com' })).toBe('Reddit');
  });

  it('knows apps that open links themselves', () => {
    expect(from({}, `${CHROME} Instagram 400.0`)).toBe('Instagram');
    expect(from({}, `${CHROME} [LinkedInApp]/9.31`)).toBe('LinkedIn');
    expect(from({}, `${CHROME} [FBAN/FBIOS;FBAV/500.0]`)).toBe('Facebook');
  });

  it('tells the installed app and lobby links from the rest', () => {
    expect(from({ app: true, at: '/' })).toBe('The installed app');
    expect(from({ at: '/r/' })).toBe('A lobby link');
    expect(from({ at: '/r/', from: 'web.whatsapp.com' })).toBe('WhatsApp');
    expect(from({ at: 5, from: {}, tag: [] })).toBe('Direct or unknown');
  });
});
