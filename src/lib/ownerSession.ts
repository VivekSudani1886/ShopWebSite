import { cookies } from 'next/headers';
import { revalidatePath, updateTag } from 'next/cache';
import { encode } from 'next-auth/jwt';
import prisma from '@/lib/prisma';
import { normalizePhone, verifyPassword } from '@/lib/ownerAuthHelpers';
import type {
  SerializedOwnerRow,
  SerializedVerificationRequest,
} from '@/lib/passwordPolicy';
import { formatIST } from '@/lib/utils';
import { getDummyStore, isDummyMode } from '@/lib/devDummyStore';

const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

export interface SessionOwnerPayload {
  id: string;
  username: string;
  email: string | null;
  passwordUpdatedAt?: Date | string | null;
}

export function getAuthSecret(): string {
  return process.env.NEXTAUTH_SECRET || 'fallback_secret_for_development_only_123';
}

export function getPasswordTimestampMs(
  passwordUpdatedAt?: Date | string | null
): number {
  if (!passwordUpdatedAt) {
    return 0;
  }
  const time = new Date(passwordUpdatedAt).getTime();
  return Number.isFinite(time) ? time : 0;
}

export async function findOwnerByIdentifier(rawIdentifier: string) {
  const identifier = rawIdentifier.trim();
  if (!identifier) {
    return null;
  }

  const normalizedPhone = normalizePhone(identifier);
  const phoneFilters =
    normalizedPhone && normalizedPhone !== identifier
      ? [{ phone: identifier }, { phone: normalizedPhone }]
      : [{ phone: identifier }];

  return prisma.owner.findFirst({
    where: {
      OR: [
        { email: { equals: identifier, mode: 'insensitive' } },
        { username: { equals: identifier, mode: 'insensitive' } },
        ...phoneFilters,
      ],
    },
  });
}

export async function findOwnerByEmail(rawEmail: string) {
  const email = rawEmail.trim();
  if (!email) {
    return null;
  }

  return prisma.owner.findFirst({
    where: {
      email: { equals: email, mode: 'insensitive' },
    },
  });
}

export async function findActiveOwnerByEmail(rawEmail: string) {
  const owner = await findOwnerByEmail(rawEmail);
  if (!owner || !owner.isActive) {
    return null;
  }
  return owner;
}

export async function authenticateOwnerCredentials(
  rawIdentifier: string,
  rawPassword: string
) {
  const password = rawPassword.trim();
  if (!rawIdentifier.trim() || !password) {
    return null;
  }

  const user = await findOwnerByIdentifier(rawIdentifier);
  if (!user || !user.isActive) {
    return null;
  }

  const isPasswordValid = await verifyPassword(password, user.password);
  if (!isPasswordValid) {
    return null;
  }

  return user;
}

export async function issueOwnerSessionCookie(user: SessionOwnerPayload): Promise<void> {
  const secret = getAuthSecret();
  const pwdAt = getPasswordTimestampMs(user.passwordUpdatedAt);

  const sessionToken = await encode({
    token: {
      id: user.id,
      name: user.username,
      email: user.email,
      sub: user.id,
      pwdAt,
    },
    secret,
    maxAge: SESSION_MAX_AGE_SECONDS,
  });

  const cookieStore = await cookies();
  const baseOptions = {
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  };

  // Standard cookie for HTTP local network and mobile devices
  cookieStore.set('next-auth.session-token', sessionToken, {
    ...baseOptions,
    secure: false,
  });

  // Also set __Secure- prefix cookie if in production HTTPS environment
  if (process.env.NODE_ENV === 'production') {
    try {
      cookieStore.set('__Secure-next-auth.session-token', sessionToken, {
        ...baseOptions,
        secure: true,
      });
    } catch {
      // Ignored if over HTTP
    }
  }
}

export function invalidateOwnerCaches(ownerId?: string): void {
  updateTag('owners');
  if (ownerId) {
    updateTag(`owner-${ownerId}`);
  }
  revalidatePath('/');
  revalidatePath('/products');
  revalidatePath('/owner', 'layout');
  revalidatePath('/owner');
  revalidatePath('/owner/profile');
  revalidatePath('/owner/owners');
  revalidatePath('/change-password');
}

export async function getSerializedOwners(): Promise<SerializedOwnerRow[]> {
  if (isDummyMode()) {
    return [...(getDummyStore().owners || [])];
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return [];
  }
  const owners = await prisma.owner.findMany({
    orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
    select: {
      id: true,
      username: true,
      email: true,
      phone: true,
      image: true,
      isPrimary: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
      passwordUpdatedAt: true,
    },
  });

  return owners.map((owner) => ({
    id: owner.id,
    username: owner.username,
    email: owner.email,
    phone: owner.phone,
    image: owner.image,
    isPrimary: owner.isPrimary,
    isActive: owner.isActive,
    createdAtFormatted: formatIST(owner.createdAt),
    updatedAtFormatted: formatIST(owner.updatedAt),
    passwordUpdatedAtFormatted: owner.passwordUpdatedAt
      ? formatIST(owner.passwordUpdatedAt)
      : null,
  }));
}

export async function getPendingOwnerVerifications(): Promise<
  SerializedVerificationRequest[]
> {
  if (!process.env.DATABASE_URL?.trim() || !prisma.passwordResetRequest) {
    return [];
  }

  const requests = await prisma.passwordResetRequest.findMany({
    where: {
      channel: 'OWNER_VERIFY',
      status: 'PENDING',
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: 'desc' },
    include: {
      owner: {
        select: {
          username: true,
          phone: true,
        },
      },
    },
  });

  return requests.map((req) => ({
    id: req.id,
    ownerId: req.ownerId,
    username: req.owner.username,
    phone: req.owner.phone,
    status: req.status,
    createdAtFormatted: formatIST(req.createdAt),
  }));
}
