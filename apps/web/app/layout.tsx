import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import {
  Alegreya_Sans,
  Big_Shoulders,
  Caprasimo,
  Germania_One,
  Grenze,
  IM_Fell_Double_Pica,
  Jost,
  Montserrat,
  Rozha_One,
  Ruslan_Display,
  Shippori_Mincho,
  Staatliches,
} from 'next/font/google';
import '@jackdaw/ui/tokens.css';
import '@jackdaw/ui/kit.css';
import './globals.css';
import { ServiceWorker, Visit } from './pwa';

const display = localFont({
  src: './fonts/GrenzeGotisch.ttf',
  weight: '100 900',
  variable: '--ff-display',
});
const code = Grenze({ subsets: ['latin'], weight: ['700', '800'], variable: '--ff-code' });
const plaque = Big_Shoulders({
  subsets: ['latin'],
  weight: ['600', '700', '800', '900'],
  variable: '--ff-plaque',
});
const body = Alegreya_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '700', '800'],
  variable: '--ff-body',
});

// Lettering for single games, loaded only where it's used.
const fell = IM_Fell_Double_Pica({
  subsets: ['latin'],
  weight: '400',
  style: ['normal', 'italic'],
  variable: '--ff-fell',
  preload: false,
});
const ruslan = Ruslan_Display({
  subsets: ['latin'],
  weight: '400',
  variable: '--ff-ruslan',
  preload: false,
});
const rozha = Rozha_One({
  subsets: ['latin'],
  weight: '400',
  variable: '--ff-rozha',
  preload: false,
});
const caprasimo = Caprasimo({
  subsets: ['latin'],
  weight: '400',
  variable: '--ff-caprasimo',
  preload: false,
});
const jost = Jost({
  subsets: ['latin'],
  weight: '800',
  variable: '--ff-jost',
  preload: false,
});
const shippori = Shippori_Mincho({
  subsets: ['latin'],
  weight: '800',
  variable: '--ff-shippori',
  preload: false,
});
const station = Staatliches({
  subsets: ['latin'],
  weight: '400',
  variable: '--ff-station',
  preload: false,
});

// Secret Hitler's own fonts, as on secret-hitler.online (loaded only where they're used).
const shoHeader = Germania_One({
  subsets: ['latin'],
  weight: '400',
  variable: '--ff-sho-header',
  preload: false,
});
const shoText = Montserrat({
  subsets: ['latin'],
  weight: ['500', '700'],
  variable: '--ff-sho-text',
  preload: false,
});

const TITLE = 'Jackdaw Games';
const DESCRIPTION =
  'One lobby for the whole game night. Everyone plays on their own phone; a TV can show the table.';

/** The public address from NEXT_PUBLIC_SITE_URL (no hard-coded domain); unset or invalid means none. */
function siteBase(): URL | undefined {
  const raw = process.env.NEXT_PUBLIC_SITE_URL;
  if (!raw) return undefined;
  try {
    return new URL(raw.includes('://') ? raw : `https://${raw}`);
  } catch {
    return undefined;
  }
}

export const metadata: Metadata = {
  metadataBase: siteBase(),
  title: { default: TITLE, template: `%s · ${TITLE}` },
  description: DESCRIPTION,
  openGraph: {
    type: 'website',
    siteName: TITLE,
    title: TITLE,
    description: DESCRIPTION,
  },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION },
  icons: { icon: '/icon.svg', apple: '/icons/apple-touch-icon.png' },
  appleWebApp: { capable: true, title: 'Jackdaw', statusBarStyle: 'black' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#cfcecb' },
    { media: '(prefers-color-scheme: dark)', color: '#1c1e20' },
  ],
};

// Applies a remembered light/dark choice before first paint, so the page never flashes.
const themeScript = `try{var t=localStorage.getItem('jackdaw:theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${code.variable} ${plaque.variable} ${body.variable} ${shoHeader.variable} ${shoText.variable} ${fell.variable} ${ruslan.variable} ${rozha.variable} ${caprasimo.variable} ${jost.variable} ${shippori.variable} ${station.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="jd-table">
        {children}
        <ServiceWorker />
        <Visit />
      </body>
    </html>
  );
}
