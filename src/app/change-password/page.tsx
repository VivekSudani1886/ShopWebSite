import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { isOwnerPasswordExpired } from '@/lib/passwordPolicy';
import ForcedChangePasswordCard from '@/components/owner/ForcedChangePasswordCard';

export default async function ForceChangePasswordPage() {
  const user = await requireAdmin();

  if (!isOwnerPasswordExpired(user.passwordUpdatedAt, user.createdAt)) {
    redirect('/owner');
  }

  return (
    <ForcedChangePasswordCard
      userId={user.id}
      username={user.username}
      isPrimary={user.isPrimary}
    />
  );
}

