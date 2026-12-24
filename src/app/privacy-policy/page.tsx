import Link from 'next/link';
import Image from 'next/image';
import type { Metadata } from 'next';
import { getShopSettings } from '@/lib/shopSettingsServer';

export async function generateMetadata(): Promise<Metadata> {
  const shop = await getShopSettings();
  return {
    title: `Privacy Policy | ${shop.shopNameEn}`,
    description: `Privacy policy for ${shop.shopNameEn} catalog and owner portal.`,
  };
}

export default async function PrivacyPolicyPage() {
  const shop = await getShopSettings();

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10 sm:px-6 lg:px-8 font-sans text-slate-800">
      <div className="mx-auto max-w-2xl rounded-3xl border border-slate-200/80 bg-white p-6 sm:p-10 shadow-sm space-y-6">
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <Link href="/" className="inline-flex items-center gap-2.5">
            <Image
              src={shop.logoUrl || '/logo.png'}
              alt={shop.shopNameEn}
              width={180}
              height={60}
              className="h-12 w-auto object-contain"
              priority
            />
            <span className="text-base font-black text-slate-900">{shop.shopNameEn}</span>
          </Link>
          <Link
            href="/"
            className="text-xs font-semibold text-blue-700 hover:text-blue-800 hover:underline"
          >
            &larr; Back to Storefront
          </Link>
        </div>

        <div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900">
            Privacy Policy
          </h1>
          <p className="mt-1 text-xs font-medium text-slate-500">
            {shop.shopNameEn} &bull; Last updated: December 2026
          </p>
        </div>

        <div className="space-y-4 text-sm leading-relaxed text-slate-600">
          <section className="space-y-1">
            <h2 className="text-sm font-bold text-slate-900">1. Public Storefront</h2>
            <p>
              Visitors can browse our product catalog and prepare estimate lists without creating an account or signing in.
            </p>
          </section>

          <section className="space-y-1">
            <h2 className="text-sm font-bold text-slate-900">2. Google Sign-In (Owners Only)</h2>
            <p>
              Sign in with Google is used exclusively to authenticate pre-authorized {shop.shopNameEn} owners. We only request your verified Google email address and basic profile name to match your owner account. We do not sell, share, or use Google account data for advertising.
            </p>
          </section>

          <section className="space-y-1">
            <h2 className="text-sm font-bold text-slate-900">3. Billing &amp; Ledger Records</h2>
            <p>
              Customer contact details, invoices, and payment records entered by store owners are used solely for order processing, ledger management, and requested account reports.
            </p>
          </section>

          {shop.email && (
            <section className="space-y-1">
              <h2 className="text-sm font-bold text-slate-900">4. Contact</h2>
              <p>
                For any privacy questions or data removal requests, contact{' '}
                <a
                  href={`mailto:${shop.email}`}
                  className="font-semibold text-blue-700 hover:underline"
                >
                  {shop.email}
                </a>
                .
              </p>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
