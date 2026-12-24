import { cookies } from 'next/headers';
import { isGmailSenderConfigured } from '@/lib/ownerMailer';
import ForgotPasswordClient from '@/components/owner/ForgotPasswordClient';

export const dynamic = 'force-dynamic';

export default async function ForgotPasswordPage() {
  const cookieStore = await cookies();
  const hasPendingClaim = Boolean(cookieStore.get('shop_owner_reset_claim')?.value);

  return (
    <ForgotPasswordClient
      gmailConfigured={isGmailSenderConfigured()}
      hasPendingClaim={hasPendingClaim}
    />
  );
}
