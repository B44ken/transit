import type { Metadata, Viewport } from 'next';
import { IBM_Plex_Mono, Inter } from 'next/font/google';
import { ServiceWorker } from '@/components/ServiceWorker';
import './globals.css';

const sans = Inter({ subsets: ['latin'], variable: '--font-sans' });
const mono = IBM_Plex_Mono({ subsets: ['latin'], weight: ['500', '600', '700'], variable: '--font-mono' });

export const metadata: Metadata = {
  title: 'Transit',
  description: 'Toronto transit in as few taps as possible.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#05070b',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <head>
        {/* Start the network download alongside the app's JavaScript, not after it. */}
        <link rel="preload" href="/data/network.json" as="fetch" crossOrigin="anonymous" />
      </head>
      <body>
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
