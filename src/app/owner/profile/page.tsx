import Link from 'next/link';
import { ArrowLeft, Users } from 'lucide-react';
import { requireAdmin } from '@/lib/auth';
import { getSerializedOwners } from '@/lib/ownerSession';
import { formatIST } from '@/lib/utils';
import OwnerProfileCard from '@/components/owner/OwnerProfileCard';

export default async function OwnerProfilePage() {
  const owner = await requireAdmin();

  const formattedDate = owner?.createdAt
    ? new Date(owner.createdAt).toLocaleDateString('en-IN', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : '';

  const updatedAtFormatted = owner?.updatedAt ? formatIST(owner.updatedAt) : formattedDate;
  const passwordUpdatedAtFormatted = owner?.passwordUpdatedAt
    ? formatIST(owner.passwordUpdatedAt)
    : null;

  const managedOwners = owner.isPrimary ? await getSerializedOwners() : undefined;

  return (
    <div className="max-w-6xl mx-auto space-y-3 font-sans">
      <div className="flex justify-end">
        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/owner"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Dashboard</span>
          </Link>
          <Link
            href="/owner/owners"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-black transition-colors shadow-sm"
          >
            <Users className="h-3.5 w-3.5" />
            <span>Manage Owners</span>
          </Link>
        </div>
      </div>

      {/* Single Unified Profile Section */}
      <OwnerProfileCard
        owner={{
          id: owner.id,
          username: owner.username,
          email: owner.email,
          phone: owner.phone,
          image: owner.image,
          isPrimary: owner.isPrimary,
          monthlyReportEnabled: Boolean(owner.monthlyReportEnabled),
          monthlyReportLang: owner.monthlyReportLang === 'gu' ? 'gu' : 'en',
          createdAtFormatted: formattedDate,
          updatedAtFormatted,
          passwordUpdatedAtFormatted,
        }}
        managedOwners={managedOwners}
      />
    </div>
  );
}
