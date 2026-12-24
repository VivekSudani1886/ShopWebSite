import { redirect } from 'next/navigation';
import LoginFormClient from '@/app/login/LoginFormClient';
import { isDevPreviewAuthEnabled } from '@/lib/auth';
import { hasAnyOwner } from '@/lib/shopSettingsServer';

export default async function LoginPage({
  searchParams,
}: {
  searchParams?: Promise<{ reset?: string; error?: string; mode?: string }>;
}) {
  const canSkipLogin = await isDevPreviewAuthEnabled();
  if (!canSkipLogin) {
    const ownerExists = await hasAnyOwner();
    if (!ownerExists) {
      redirect('/setup');
    }
  }

  const resolvedParams = searchParams ? await searchParams : undefined;
  const isGoogleEnabled = Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
  );

  return (
    <LoginFormClient
      resetSuccess={resolvedParams?.reset === 'success'}
      oauthError={resolvedParams?.error}
      isGoogleEnabled={isGoogleEnabled}
      initialMode={resolvedParams?.mode === 'customer' ? 'customer' : 'owner'}
      canSkipLogin={canSkipLogin}
    />
  );
}
