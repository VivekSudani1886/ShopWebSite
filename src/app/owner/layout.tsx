import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { isOwnerPasswordExpired } from '@/lib/passwordPolicy';
import OwnerShell from '@/components/owner/OwnerShell';
import ScrollToTop from '@/components/public/ScrollToTop';

export default async function OwnerLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();

  if (isOwnerPasswordExpired(user.passwordUpdatedAt, user.createdAt)) {
    redirect('/change-password');
  }

  return (
    <OwnerShell user={user}>
      {children}
      {/* Scroll Up & Refresh Floating Action */}
      <ScrollToTop />
    </OwnerShell>
  );
}
