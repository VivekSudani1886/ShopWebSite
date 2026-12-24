'use client';

import StatusPageCard from '@/components/StatusPageCard';

export default function OwnerErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <StatusPageCard
      variant="error"
      error={error}
      reset={reset}
      embedded={true}
      isOwnerContext={true}
    />
  );
}

