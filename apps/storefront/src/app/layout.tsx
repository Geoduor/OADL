import type { Metadata, Viewport } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import logo from '../assets/oadl-logo.png';
import { copy } from '../lib/copy';
import '@fontsource-variable/montserrat/wght.css';
import '@fontsource/lato/latin-400.css';
import '@fontsource/lato/latin-700.css';
import '@fontsource/lato/latin-900.css';
import './globals.css';

// Needed so link previews get absolute image and page URLs.
const siteUrl = process.env['NEXT_PUBLIC_SITE_URL'] || 'http://localhost:3001';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: copy.siteTitle,
  description: copy.siteDescription,
  // Link previews (Facebook): the image comes from opengraph-image.png in this
  // folder. Product pages set their own title, description and image.
  openGraph: {
    type: 'website',
    siteName: 'OADL',
    title: copy.siteTitle,
    description: copy.siteDescription,
    url: '/',
    locale: 'en_KE',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <main className="page">
          <header className="site-header">
            <Link href="/" className="logo-plate">
              <Image
                src={logo}
                alt="Opembe Aura Distributors Limited (OADL)"
                unoptimized
                preload
              />
            </Link>
          </header>
          {children}
        </main>
      </body>
    </html>
  );
}
