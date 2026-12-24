'use server';

import prisma, { hasPrismaField } from './prisma';
import { redirect } from 'next/navigation';
import { decode } from 'next-auth/jwt';
import { cookies } from 'next/headers';

import { cache } from 'react';
import { unstable_cache } from 'next/cache';

export async function isDevPreviewAuthEnabled(): Promise<boolean> {
  return (
    process.env.NODE_ENV !== 'production' &&
    !process.env.DATABASE_URL?.trim()
  );
}

export async function logout() {
  const cookieStore = await cookies();
  cookieStore.delete('next-auth.session-token');
  cookieStore.delete('__Secure-next-auth.session-token');
  cookieStore.delete('shop_owner_hint');
  cookieStore.delete('shop_dev_preview');
  redirect('/');
}

const getCachedOwnerUser = (userId: string) =>
  unstable_cache(
    async () => {
      const hasLangField = hasPrismaField('Owner', 'monthlyReportLang');
      const owner = await prisma.owner.findUnique({
        where: { id: userId },
        select: {
          id: true,
          username: true,
          email: true,
          phone: true,
          image: true,
          isPrimary: true,
          isActive: true,
          monthlyReportEnabled: true,
          ...(hasLangField ? { monthlyReportLang: true } : {}),
          passwordUpdatedAt: true,
          createdAt: true,
          updatedAt: true,
        },
      });
      if (!owner) return null;
      let monthlyReportLang = (owner as { monthlyReportLang?: string }).monthlyReportLang || 'en';
      if (!hasLangField) {
        try {
          const rows = await prisma.$queryRaw<Array<{ monthlyReportLang: string | null }>>`
            SELECT "monthlyReportLang" FROM "Owner" WHERE "id" = ${userId} LIMIT 1
          `;
          if (rows[0]?.monthlyReportLang === 'gu') {
            monthlyReportLang = 'gu';
          }
        } catch {}
      }
      return {
        ...owner,
        monthlyReportLang: monthlyReportLang === 'gu' ? ('gu' as const) : ('en' as const),
      };
    },
    [`owner-profile-${userId}`],
    { tags: [`owner-${userId}`, 'owners'], revalidate: 3600 }
  )();

export const getAuthenticatedOwner = cache(async function getAuthenticatedOwner() {
  const cookieStore = await cookies();
  if (
    (await isDevPreviewAuthEnabled()) &&
    cookieStore.get('shop_dev_preview')?.value === '1'
  ) {
    const now = new Date();
    return {
      id: 'dev-preview-owner',
      username: 'Preview Owner',
      email: null,
      phone: null,
      image: null,
      isPrimary: true,
      isActive: true,
      monthlyReportEnabled: false,
      monthlyReportLang: 'en' as const,
      passwordUpdatedAt: now,
      createdAt: now,
      updatedAt: now,
    };
  }

  const token =
    cookieStore.get('next-auth.session-token')?.value ||
    cookieStore.get('__Secure-next-auth.session-token')?.value;

  if (!token) {
    return null;
  }

  const secret = process.env.NEXTAUTH_SECRET || "fallback_secret_for_development_only_123";
  let userId: string | null = null;
  let tokenPwdAt: number | undefined;
  try {
    const decoded = await decode({ token, secret });
    userId = (decoded?.id as string) || (decoded?.sub as string) || null;
    if (typeof decoded?.pwdAt === 'number') {
      tokenPwdAt = decoded.pwdAt;
    }
  } catch {
    return null;
  }

  if (!userId) {
    return null;
  }

  const user = await getCachedOwnerUser(userId);

  if (!user || !user.isActive) {
    return null;
  }

  if (user.passwordUpdatedAt) {
    const dbPwdAt = new Date(user.passwordUpdatedAt).getTime();
    if (tokenPwdAt === undefined || tokenPwdAt < dbPwdAt) {
      return null;
    }
  }

  return user;
});

export const requireAdmin = cache(async function requireAdmin() {
  const user = await getAuthenticatedOwner();

  if (!user) {
    redirect('/unauthorized');
  }

  return user;
});

