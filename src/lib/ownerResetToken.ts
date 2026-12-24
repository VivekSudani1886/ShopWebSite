import prisma from '@/lib/prisma';
import { verifyResetCodeHash } from '@/lib/ownerAuthHelpers';
import { getAuthSecret } from '@/lib/ownerSession';

export interface VerifiedResetToken {
  requestId: string;
  ownerId: string;
  username: string;
}

export async function validateResetToken(
  rawToken: string | undefined | null
): Promise<VerifiedResetToken | null> {
  if (!rawToken || !process.env.DATABASE_URL?.trim()) {
    return null;
  }

  const trimmed = rawToken.trim();
  const dotIndex = trimmed.indexOf('.');
  if (dotIndex <= 0 || dotIndex === trimmed.length - 1) {
    return null;
  }

  const requestId = trimmed.slice(0, dotIndex);
  const rawSecret = trimmed.slice(dotIndex + 1);
  if (!requestId || !rawSecret || !prisma.passwordResetRequest) {
    return null;
  }

  const record = await prisma.passwordResetRequest.findUnique({
    where: { id: requestId },
    include: {
      owner: {
        select: {
          id: true,
          username: true,
          isActive: true,
        },
      },
    },
  });

  const isAllowedChannelAndStatus =
    (record?.channel === 'GMAIL_LINK' && record.status === 'PENDING') ||
    (record?.channel === 'OWNER_VERIFY' &&
      record.status === 'APPROVED' &&
      Boolean(record.approvedBy));

  if (
    !record ||
    !isAllowedChannelAndStatus ||
    !record.codeHash ||
    record.expiresAt <= new Date() ||
    !record.owner ||
    !record.owner.isActive
  ) {
    return null;
  }

  const isSecretValid = verifyResetCodeHash(
    requestId,
    rawSecret,
    record.codeHash,
    getAuthSecret()
  );

  if (!isSecretValid) {
    return null;
  }

  return {
    requestId: record.id,
    ownerId: record.owner.id,
    username: record.owner.username,
  };
}

