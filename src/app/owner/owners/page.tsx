import Link from 'next/link';
import { UserPlus } from 'lucide-react';
import { requireAdmin } from '@/lib/auth';
import {
  getPendingOwnerVerifications,
  getSerializedOwners,
} from '@/lib/ownerSession';
import OwnersManagementClient from '@/components/owner/OwnersManagementClient';

export default async function AdminOwnersPage() {
  const currentUser = await requireAdmin();
  const [owners, verificationRequests] = await Promise.all([
    getSerializedOwners(),
    currentUser.isPrimary ? getPendingOwnerVerifications() : Promise.resolve([]),
  ]);

  return (
    <div className="space-y-4 font-sans">
      <div className="flex justify-end">
        <Link
          href="/owner/owners/new"
          className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 transition-colors shadow-sm w-full sm:w-auto shrink-0"
        >
          <UserPlus className="h-4 w-4" />
          Add Owner
        </Link>
      </div>

      <OwnersManagementClient
        owners={owners}
        verificationRequests={verificationRequests}
        currentUserId={currentUser.id}
        currentUserIsPrimary={currentUser.isPrimary}
      />
    </div>
  );
}
