/**
 * What sent a visitor here, in a word or two: "LinkedIn", "Google", "A lobby link". Only the name
 * is kept, never the page they came from.
 */

export const DIRECT = 'Direct or unknown';
export const INSTALLED = 'The installed app';
export const LOBBY_LINK = 'A lobby link';

/** Name, the domains it links from, and what a link's utm_source calls it. The first match wins. */
const SOURCES: [name: string, domains: string[], tags: string[]][] = [
  ['Gmail', ['mail.google.com', 'com.google.android.gm'], ['gmail']],
  ['LinkedIn', ['linkedin.com', 'lnkd.in', 'com.linkedin.android'], ['linkedin', 'li']],
  ['Instagram', ['instagram.com', 'com.instagram.android'], ['instagram', 'ig']],
  ['Facebook', ['facebook.com', 'fb.com', 'fb.me', 'com.facebook.katana'], ['facebook', 'fb']],
  ['Messenger', ['messenger.com', 'com.facebook.orca'], ['messenger']],
  ['Threads', ['threads.net', 'threads.com'], ['threads']],
  ['WhatsApp', ['whatsapp.com', 'wa.me', 'com.whatsapp'], ['whatsapp', 'wa']],
  ['TikTok', ['tiktok.com', 'com.zhiliaoapp.musically'], ['tiktok']],
  ['X', ['x.com', 'twitter.com', 't.co', 'com.twitter.android'], ['x', 'twitter']],
  ['Bluesky', ['bsky.app'], ['bluesky', 'bsky']],
  ['Reddit', ['reddit.com', 'com.reddit.frontpage'], ['reddit']],
  ['YouTube', ['youtube.com', 'youtu.be', 'com.google.android.youtube'], ['youtube', 'yt']],
  ['Discord', ['discord.com', 'discord.gg', 'com.discord'], ['discord']],
  ['Slack', ['slack.com', 'com.slack'], ['slack']],
  ['Telegram', ['t.me', 'telegram.org', 'org.telegram.messenger'], ['telegram']],
  ['Pinterest', ['pinterest.com', 'pin.it'], ['pinterest']],
  ['GitHub', ['github.com'], ['github']],
  ['Hacker News', ['news.ycombinator.com'], ['hackernews', 'hn']],
  ['Product Hunt', ['producthunt.com'], ['producthunt']],
  ['ChatGPT', ['chatgpt.com', 'chat.openai.com'], ['chatgpt', 'chatgpt.com']],
  ['Outlook', ['outlook.live.com', 'outlook.office.com', 'outlook.com'], ['outlook']],
  ['Bing', ['bing.com'], ['bing']],
  ['DuckDuckGo', ['duckduckgo.com'], ['duckduckgo']],
  ['Yahoo', ['yahoo.com'], ['yahoo']],
  ['Google', ['com.google.android.googlequicksearchbox'], ['google']],
];

/** Apps that open links in a browser of their own, which often leaves no other trace. */
const IN_APP: [name: string, agent: RegExp][] = [
  ['LinkedIn', /LinkedInApp/],
  ['Instagram', /Instagram/],
  ['Messenger', /FBAN\/Messenger|MessengerLite|Orca-Android/],
  ['Facebook', /FBAN|FBAV|FB_IAB/],
  ['TikTok', /TikTok|musical_ly|BytedanceWebview/],
  ['Snapchat', /Snapchat/],
  ['Pinterest', /\[Pinterest\//],
];

/** A domain name. Its last part has letters, so a bare address never counts. */
const HOST = /^(?=.{3,80}$)[a-z0-9-]+(\.[a-z0-9_-]+)*\.[a-z][a-z0-9-]*$/;

function fromHost(raw: string, own: string): string | undefined {
  const host = raw.toLowerCase().replace(/^www\./, '');
  if (!HOST.test(host) || host === own.toLowerCase().replace(/^www\./, '')) return undefined;
  const known = SOURCES.find(([, domains]) =>
    domains.some((d) => host === d || host.endsWith(`.${d}`)),
  );
  if (known) return known[0];
  // Google searches come from a domain per country: google.de, google.co.uk.
  return /(^|\.)google\.[a-z]{2,3}(\.[a-z]{2})?$/.test(host) ? 'Google' : host;
}

function fromTag(raw: string): string | undefined {
  const tag = raw.trim().toLowerCase();
  // Something else, such as an address, isn't worth keeping.
  if (!/^[a-z0-9][a-z0-9 ._-]{0,39}$/.test(tag)) return undefined;
  return SOURCES.find(([, , tags]) => tags.includes(tag))?.[0] ?? tag;
}

/**
 * Names a visit's source from what the browser said: `from`, the host that linked here; `tag`, the
 * link's own utm_source; `at`, the page it opened; `app`, whether it's the installed app.
 */
export function sourceOf(
  arrived: { from?: unknown; tag?: unknown; at?: unknown; app?: unknown },
  req: Request,
): string {
  const text = (v: unknown) => (typeof v === 'string' ? v : '');
  const agent = req.headers.get('user-agent') ?? '';
  const own = req.headers.get('host') ?? new URL(req.url).host;
  return (
    fromTag(text(arrived.tag)) ??
    (arrived.app === true ? INSTALLED : undefined) ??
    IN_APP.find(([, app]) => app.test(agent))?.[0] ??
    fromHost(text(arrived.from), own.replace(/:\d+$/, '')) ??
    (/^\/r\//i.test(text(arrived.at)) ? LOBBY_LINK : DIRECT)
  );
}
