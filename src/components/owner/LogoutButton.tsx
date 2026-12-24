'use client';

import { logout } from '@/lib/auth';
import { LogOut, Loader2 } from 'lucide-react';
import { useTransition } from 'react';

interface LogoutButtonProps {
  mobile?: boolean;
  className?: string;
  compact?: boolean;
}

export default function LogoutButton({ mobile, className, compact }: LogoutButtonProps) {
  const [isPending, startTransition] = useTransition();

  const handleLogout = () => {
    startTransition(async () => {
      await logout();
    });
  };

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={isPending}
      className={`group inline-flex items-center justify-center gap-1.5 rounded-lg sm:rounded-xl border border-red-200 bg-red-50/90 ${
        compact ? 'p-1.5 sm:p-2 aspect-square' : 'px-3 py-1.5 sm:px-3.5 sm:py-2'
      } text-xs sm:text-sm font-semibold text-red-600 hover:bg-red-600 hover:text-white hover:border-red-600 shadow-2xs transition-all duration-200 active:scale-95 disabled:opacity-50 cursor-pointer ${className || ''}`}
      title="Sign Out of Owner Account"
      aria-label="Sign Out"
    >
      {isPending ? (
        <Loader2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 animate-spin" />
      ) : (
        <LogOut className="h-3.5 w-3.5 sm:h-4 sm:w-4 transition-transform group-hover:-translate-x-0.5" />
      )}
      {!compact && <span>{isPending ? 'Logging out...' : 'Logout'}</span>}
    </button>
  );
}
