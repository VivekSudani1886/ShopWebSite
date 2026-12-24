import './globals.css';
import Providers from '@/components/Providers';
import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { getShopSettings } from '@/lib/shopSettingsServer';

const inter = localFont({
  src: './fonts/inter-latin.woff2',
  display: 'swap',
  variable: '--font-inter',
  weight: '100 900',
});

export async function generateMetadata(): Promise<Metadata> {
  const shop = await getShopSettings();
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL || 'http://localhost:3000';
  const normalizedUrl = baseUrl.replace(/\/+$/, '');
  const title = shop.shopNameEn || 'General Shop';
  const description =
    shop.taglineEn
      ? `${title} — ${shop.taglineEn}. Explore our product catalog, varieties, and prices.`
      : `Explore ${title}'s product catalog, brands, varieties, and prices.`;

  let metadataBase: URL | undefined;
  try {
    metadataBase = new URL(normalizedUrl);
  } catch {
    metadataBase = new URL('http://localhost:3000');
  }

  return {
    metadataBase,
    title: {
      default: title,
      template: `%s | ${title}`,
    },
    description,
    applicationName: title,
    icons: {
      icon: '/logo.svg',
      apple: '/logo.svg',
    },
    openGraph: {
      type: 'website',
      url: normalizedUrl,
      siteName: title,
      title,
      description,
    },
    twitter: {
      card: 'summary',
      title,
      description,
    },
  };
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const shop = await getShopSettings();
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL || 'http://localhost:3000').replace(/\/+$/, '');

  const websiteSchema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${baseUrl}/#website`,
        name: shop.shopNameEn,
        alternateName: [shop.shortNameEn, shop.shopNameEn].filter(Boolean),
        url: `${baseUrl}/`,
      },
      {
        '@type': 'Store',
        '@id': `${baseUrl}/#store`,
        name: shop.shopNameEn,
        url: `${baseUrl}/`,
        ...(shop.city || shop.state
          ? {
              address: {
                '@type': 'PostalAddress',
                addressLocality: shop.city || undefined,
                addressRegion: shop.state || undefined,
                addressCountry: shop.country || 'IN',
              },
            }
          : {}),
      },
    ],
  };

  return (
    <html
      lang="en"
      className={`h-full light bg-gray-50 ${inter.variable}`}
      style={{ colorScheme: 'light' }}
    >
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(websiteSchema),
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
                navigator.serviceWorker.getRegistrations().then(function(regs) {
                  for (var i = 0; i < regs.length; i++) {
                    regs[i].unregister();
                  }
                });
              }
            `,
          }}
        />
      </head>

      <body
        className={`h-full ${inter.className} font-sans antialiased text-slate-900 bg-white`}
      >
        <Providers shopSettings={shop}>{children}</Providers>
      </body>
    </html>
  );
}
