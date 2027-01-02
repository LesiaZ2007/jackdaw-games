'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { Sheet } from '@jackdaw/ui';
import { deviceStore, getDeviceToken, rememberedName } from '@/lib/identity';
import { arrival, isLogged, Looks, measure, screenOf } from '@/lib/looks';

/** Registers the service worker (production only, so dev never serves stale assets). */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .catch(() => {});
  }, []);
  return null;
}

function tell(body: object) {
  fetch('/api/visit', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-player-token': getDeviceToken() },
    body: JSON.stringify(body),
    keepalive: true,
  }).catch(() => {});
}

/**
 * The same as someone leaves. A fetch goes through the service worker, and the browser can drop
 * it there with the page, even with keepalive. A beacon gets out, if it's plain text: a Blob is
 * read later, when the page may be gone.
 */
function tellLeaving(body: object) {
  const token = getDeviceToken();
  const sent = navigator.sendBeacon?.('/api/visit', JSON.stringify({ ...body, token }));
  if (!sent) tell(body);
}

/**
 * Tells the server this device came by, once a day, and what it looked at, for the site's visit
 * log (off unless whoever runs the site turns it on; see packages/server/src/track.ts).
 */
export function Visit() {
  const path = usePathname();
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    const store = deviceStore();
    const today = new Date().toISOString().slice(0, 10);
    if (store.getItem('jackdaw:visit') === today) return;
    store.setItem('jackdaw:visit', today);
    new Looks(store).clear();
    const visit = { name: rememberedName(store) ?? undefined, arrived: arrival(installed()) };
    void screenOf().then((screen) => tell({ ...visit, screen, driver: navigator.webdriver }));
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !isLogged(path)) return;
    const looks = new Looks(deviceStore());
    looks.back(path);
    looks.see({ path });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = () => {
      timer = undefined;
      looks.see({ path, ...measure() });
    };
    // Only while the page is in front: a tab left open behind others isn't being read.
    let since = document.visibilityState === 'visible' ? Date.now() : null;
    const pause = () => {
      if (since !== null) looks.stay(path, Date.now() - since);
      since = null;
    };
    // Once the page has settled, then as it scrolls, a few times a second at most.
    timer = setTimeout(look, 1000);
    const onScroll = () => {
      timer ??= setTimeout(look, 300);
    };
    const onHide = () => {
      if (document.visibilityState === 'visible') {
        since ??= Date.now();
        looks.back(path);
        return;
      }
      looks.see({ path, ...measure() });
      pause();
    };
    // Capturing, since a list that scrolls inside the page doesn't tell the window.
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    document.addEventListener('visibilitychange', onHide);
    return () => {
      clearTimeout(timer);
      pause();
      window.removeEventListener('scroll', onScroll, { capture: true });
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [path]);

  // From any page, since someone may leave from a lobby. Listening on the window puts it after
  // the page's own last note above, which is on the document.
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    new Looks(deviceStore()).again();
    const send = () => {
      if (document.visibilityState !== 'hidden') return;
      const pages = new Looks(deviceStore()).toSend();
      if (pages) tellLeaving({ pages });
    };
    window.addEventListener('visibilitychange', send);
    return () => window.removeEventListener('visibilitychange', send);
  }, []);
  return null;
}

interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const noSubscribe = () => () => {};
const installed = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;
const iosSafari = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS/.test(navigator.userAgent);

/**
 * "Install the app" on the home page: the browser's own install prompt where there is one
 * (Chrome, Edge, Android), and the Add to Home Screen steps on an iPhone or iPad. Hidden once
 * Jackdaw is running as an installed app.
 */
export function InstallButton({ className = 'jd-link' }: { className?: string }) {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [howTo, setHowTo] = useState(false);
  const isInstalled = useSyncExternalStore(noSubscribe, installed, () => true);
  const isIos = useSyncExternalStore(noSubscribe, iosSafari, () => false);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallPrompt);
    };
    const onInstalled = () => setPrompt(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (isInstalled || (!prompt && !isIos)) return null;

  return (
    <>
      <button
        type="button"
        className={className}
        onClick={async () => {
          if (!prompt) return setHowTo(true);
          await prompt.prompt();
          await prompt.userChoice;
          setPrompt(null);
        }}
      >
        Install the app
      </button>
      <Sheet open={howTo} onClose={() => setHowTo(false)} title="Install Jackdaw">
        <ol className="install-steps">
          <li>
            Tap <b>Share</b> at the bottom of Safari (the square with an arrow).
          </li>
          <li>
            Scroll down and tap <b>Add to Home Screen</b>.
          </li>
          <li>
            Tap <b>Add</b>. Jackdaw opens full screen from your home screen, like an app.
          </li>
        </ol>
      </Sheet>
    </>
  );
}
