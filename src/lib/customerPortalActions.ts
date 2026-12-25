'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import prisma, { hasPrismaField } from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';
import { getDummyStore, isDummyMode } from '@/lib/devDummyStore';
import {
  CUSTOMER_PORTAL_COOKIE,
  CUSTOMER_PORTAL_HINT_COOKIE,
  createCustomerPortalToken,
  generatePortalShareToken,
  getCustomerPortalSecurityState,
  hashPortalPin,
  verifyPortalPin,
} from '@/lib/customerPortalAuth';

const MAX_PIN_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

export async function setCustomerPortalPinAction(
  customerId: string,
  rawPin: string,
  enabled = true
) {
  await requireAdmin();

  const pin = rawPin.trim();
  if (!/^\d{4}$/.test(pin)) {
    return { success: false as const, error: 'Please enter a valid 4-digit secret code.' };
  }

  const sec = await getCustomerPortalSecurityState(customerId);
  if (!sec) {
    return { success: false as const, error: 'Customer not found.' };
  }

  const pinHash = hashPortalPin(pin);
  const nextVersion = sec.portalPinVersion + 1;
  const shareToken = sec.portalShareToken || generatePortalShareToken();

  if (isDummyMode()) {
    const cust = getDummyStore().customers.find((c) => c.id === customerId) as Record<string, unknown> | undefined;
    if (cust) {
      cust.portalEnabled = enabled;
      cust.portalPinPlain = pin;
      cust.portalShareToken = shareToken;
      cust.portalPinVersion = nextVersion;
    }
    revalidatePath(`/owner/customers/${customerId}`);
    revalidatePath('/owner/customers');
    return {
      success: true as const,
      portalEnabled: enabled,
      portalPinPlain: pin,
      portalShareToken: shareToken,
    };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { success: false as const, error: 'Database is not configured yet.' };
  }

  if (hasPrismaField('Customer', 'portalShareToken')) {
    await prisma.customer.update({
      where: { id: customerId },
      data: {
        portalEnabled: enabled,
        portalPinHash: pinHash,
        portalPinPlain: pin,
        portalShareToken: shareToken,
        portalPinVersion: nextVersion,
        portalPinAttempts: 0,
        portalLockedUntil: null,
      } as Record<string, unknown>,
    });
  } else {
    await prisma.$executeRaw`
      UPDATE "Customer"
      SET "portalEnabled" = ${enabled},
          "portalPinHash" = ${pinHash},
          "portalPinPlain" = ${pin},
          "portalShareToken" = ${shareToken},
          "portalPinVersion" = ${nextVersion},
          "portalPinAttempts" = 0,
          "portalLockedUntil" = NULL,
          "updatedAt" = NOW()
      WHERE "id" = ${customerId}
    `;
  }

  revalidatePath(`/owner/customers/${customerId}`);
  revalidatePath('/owner/customers');
  return {
    success: true as const,
    portalEnabled: enabled,
    portalPinPlain: pin,
    portalShareToken: shareToken,
  };
}

export async function toggleCustomerPortalAction(customerId: string, enabled: boolean) {
  await requireAdmin();

  const sec = await getCustomerPortalSecurityState(customerId);
  if (!sec) {
    return { success: false as const, error: 'Customer not found.' };
  }

  const shareToken =
    enabled && !sec.portalShareToken ? generatePortalShareToken() : sec.portalShareToken;

  if (isDummyMode()) {
    const cust = getDummyStore().customers.find((c) => c.id === customerId) as Record<string, unknown> | undefined;
    if (cust) {
      cust.portalEnabled = enabled;
      cust.portalShareToken = shareToken;
    }
    revalidatePath(`/owner/customers/${customerId}`);
    revalidatePath('/owner/customers');
    return {
      success: true as const,
      portalEnabled: enabled,
      portalShareToken: shareToken,
    };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { success: false as const, error: 'Database is not configured yet.' };
  }

  if (hasPrismaField('Customer', 'portalShareToken')) {
    await prisma.customer.update({
      where: { id: customerId },
      data: {
        portalEnabled: enabled,
        portalShareToken: shareToken,
      } as Record<string, unknown>,
    });
  } else {
    await prisma.$executeRaw`
      UPDATE "Customer"
      SET "portalEnabled" = ${enabled},
          "portalShareToken" = ${shareToken},
          "updatedAt" = NOW()
      WHERE "id" = ${customerId}
    `;
  }

  revalidatePath(`/owner/customers/${customerId}`);
  revalidatePath('/owner/customers');
  return {
    success: true as const,
    portalEnabled: enabled,
    portalShareToken: shareToken,
  };
}

export async function generateCustomerShareLinkAction(
  customerId: string,
  regenerate = false
) {
  await requireAdmin();

  const sec = await getCustomerPortalSecurityState(customerId);
  if (!sec) {
    return { success: false as const, error: 'Customer not found.' };
  }

  const shareToken =
    regenerate || !sec.portalShareToken ? generatePortalShareToken() : sec.portalShareToken;

  if (isDummyMode()) {
    const cust = getDummyStore().customers.find((c) => c.id === customerId) as Record<string, unknown> | undefined;
    if (cust) {
      cust.portalEnabled = true;
      cust.portalShareToken = shareToken;
    }
    revalidatePath(`/owner/customers/${customerId}`);
    revalidatePath('/owner/customers');
    return {
      success: true as const,
      portalEnabled: true,
      portalShareToken: shareToken,
    };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { success: false as const, error: 'Database is not configured yet.' };
  }

  if (hasPrismaField('Customer', 'portalShareToken')) {
    await prisma.customer.update({
      where: { id: customerId },
      data: {
        portalEnabled: true,
        portalShareToken: shareToken,
      } as Record<string, unknown>,
    });
  } else {
    await prisma.$executeRaw`
      UPDATE "Customer"
      SET "portalEnabled" = true,
          "portalShareToken" = ${shareToken},
          "updatedAt" = NOW()
      WHERE "id" = ${customerId}
    `;
  }

  revalidatePath(`/owner/customers/${customerId}`);
  revalidatePath('/owner/customers');
  return {
    success: true as const,
    portalEnabled: true,
    portalShareToken: shareToken,
  };
}

export async function customerPortalLoginAction(rawPhone: string, rawPin: string) {
  const digits = rawPhone.replace(/\D/g, '').slice(-10);
  const pin = rawPin.trim();

  if (digits.length < 10) {
    return { success: false as const, error: 'Enter a valid 10-digit mobile number.' };
  }
  if (!/^\d{4}$/.test(pin)) {
    return { success: false as const, error: 'Enter your 4-digit secret code.' };
  }
  if (isDummyMode()) {
    const store = getDummyStore();
    const cust = store.customers.find(
      (c) => c.phone.replace(/\D/g, '').slice(-10) === digits
    );
    if (!cust) {
      return { success: false as const, error: 'Invalid mobile number or secret code.' };
    }
    if (!cust.portalEnabled || !cust.portalPinPlain) {
      return {
        success: false as const,
        error: 'Portal access is not enabled for this mobile number. Contact the shop owner.',
      };
    }
    if (cust.portalPinPlain !== pin) {
      return { success: false as const, error: 'Invalid secret code.' };
    }

    const pinVersion = Number(
      (cust as unknown as { portalPinVersion?: number }).portalPinVersion ?? 1
    );
    const token = createCustomerPortalToken(cust.id, pinVersion);
    const cookieStore = await cookies();
    cookieStore.set(CUSTOMER_PORTAL_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 14 * 24 * 60 * 60,
    });
    cookieStore.set(CUSTOMER_PORTAL_HINT_COOKIE, '1', {
      httpOnly: false,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 14 * 24 * 60 * 60,
    });

    revalidatePath('/my-bills');
    return { success: true as const };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { success: false as const, error: 'Database is not configured yet.' };
  }

  const trimmedPhone = rawPhone.trim();
  const rows = await prisma.$queryRaw<
    Array<{
      id: string;
      portalEnabled: boolean;
      portalPinHash: string | null;
      portalPinVersion: number;
      portalPinAttempts: number;
      portalLockedUntil: Date | null;
    }>
  >`
    SELECT "id", "portalEnabled", "portalPinHash", "portalPinVersion", "portalPinAttempts", "portalLockedUntil"
    FROM "Customer"
    WHERE "phone" = ${digits} OR "phone" = ${trimmedPhone}
    LIMIT 1
  `;
  const sec = rows[0];
  if (!sec) {
    return { success: false as const, error: 'Invalid mobile number or secret code.' };
  }
  const customer = { id: sec.id };
  if (!sec.portalEnabled || !sec.portalPinHash) {
    return {
      success: false as const,
      error: 'Portal access is not enabled for this mobile number. Contact the shop owner.',
    };
  }

  if (sec.portalLockedUntil && new Date(sec.portalLockedUntil).getTime() > Date.now()) {
    const minsLeft = Math.ceil(
      (new Date(sec.portalLockedUntil).getTime() - Date.now()) / 60000
    );
    return {
      success: false as const,
      error: `Too many wrong attempts. Try again in ${minsLeft} minute(s).`,
    };
  }

  const isValid = verifyPortalPin(pin, sec.portalPinHash);
  if (!isValid) {
    const nextAttempts = sec.portalPinAttempts + 1;
    const lockUntil =
      nextAttempts >= MAX_PIN_ATTEMPTS
        ? new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000)
        : null;

    if (hasPrismaField('Customer', 'portalPinAttempts')) {
      await prisma.customer.update({
        where: { id: customer.id },
        data: {
          portalPinAttempts: nextAttempts,
          portalLockedUntil: lockUntil,
        } as Record<string, unknown>,
      });
    } else {
      await prisma.$executeRaw`
        UPDATE "Customer"
        SET "portalPinAttempts" = ${nextAttempts},
            "portalLockedUntil" = ${lockUntil},
            "updatedAt" = NOW()
        WHERE "id" = ${customer.id}
      `;
    }

    return {
      success: false as const,
      error: lockUntil
        ? `Too many wrong attempts. Locked for ${LOCKOUT_MINUTES} minutes.`
        : `Invalid secret code. ${MAX_PIN_ATTEMPTS - nextAttempts} attempt(s) left.`,
    };
  }

  // Reset attempt counter on success
  if (sec.portalPinAttempts > 0 || sec.portalLockedUntil) {
    if (hasPrismaField('Customer', 'portalPinAttempts')) {
      await prisma.customer.update({
        where: { id: customer.id },
        data: {
          portalPinAttempts: 0,
          portalLockedUntil: null,
        } as Record<string, unknown>,
      });
    } else {
      await prisma.$executeRaw`
        UPDATE "Customer"
        SET "portalPinAttempts" = 0,
            "portalLockedUntil" = NULL,
            "updatedAt" = NOW()
        WHERE "id" = ${customer.id}
      `;
    }
  }

  const token = createCustomerPortalToken(customer.id, sec.portalPinVersion);
  const cookieStore = await cookies();
  cookieStore.set(CUSTOMER_PORTAL_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 14 * 24 * 60 * 60,
  });
  cookieStore.set(CUSTOMER_PORTAL_HINT_COOKIE, '1', {
    httpOnly: false,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 14 * 24 * 60 * 60,
  });

  revalidatePath('/my-bills');
  return { success: true as const };
}

export async function customerPortalLogoutAction() {
  const cookieStore = await cookies();
  cookieStore.delete(CUSTOMER_PORTAL_COOKIE);
  cookieStore.delete(CUSTOMER_PORTAL_HINT_COOKIE);
  revalidatePath('/my-bills');
  return { success: true as const };
}

export async function submitCustomerPortalRequestAction(
  rawPhone: string,
  requestType: 'UPDATE_PIN' | 'GET_LINK' | 'ENABLE_ACCESS',
  note?: string
) {
  const digits = rawPhone.replace(/\D/g, '').slice(-10);
  const trimmedPhone = rawPhone.trim();
  if (digits.length < 10) {
    return { success: false as const, error: 'Enter a valid 10-digit mobile number.' };
  }
  if (isDummyMode()) {
    return { success: true as const, alreadySent: false };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { success: false as const, error: 'Database is not configured yet.' };
  }

  const customer = await prisma.customer.findFirst({
    where: {
      OR: [{ phone: digits }, { phone: trimmedPhone }],
    },
    select: { id: true, phone: true },
  });

  if (!customer) {
    return {
      success: false as const,
      error: 'No customer account found for this mobile number.',
    };
  }

  // Prevent duplicate pending requests of the same type within 10 minutes
  const recent = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT "id"
    FROM "CustomerPortalRequest"
    WHERE "customerId" = ${customer.id}
      AND "requestType" = ${requestType}
      AND "status" = 'PENDING'
      AND "createdAt" > NOW() - INTERVAL '10 minutes'
    LIMIT 1
  `;

  if (recent.length > 0) {
    return {
      success: true as const,
      alreadySent: true,
    };
  }

  const cleanNote = note?.trim().slice(0, 200) || null;
  await prisma.$executeRaw`
    INSERT INTO "CustomerPortalRequest" ("id", "customerId", "requestType", "phone", "note", "status", "createdAt", "updatedAt")
    VALUES (gen_random_uuid()::text, ${customer.id}, ${requestType}, ${customer.phone}, ${cleanNote}, 'PENDING', NOW(), NOW())
  `;

  return { success: true as const, alreadySent: false };
}

export async function resolveCustomerPortalRequestAction(requestId: string) {
  await requireAdmin();
  if (isDummyMode()) {
    return { success: true as const };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { success: false as const, error: 'Database is not configured yet.' };
  }
  await prisma.$executeRaw`
    UPDATE "CustomerPortalRequest"
    SET "status" = 'RESOLVED', "updatedAt" = NOW()
    WHERE "id" = ${requestId}
  `;
  return { success: true as const };
}
