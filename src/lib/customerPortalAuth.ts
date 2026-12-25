import crypto from 'crypto';
import { cookies } from 'next/headers';
import prisma, { hasPrismaField } from './prisma';
import { getDummyStore, isDummyMode } from './devDummyStore';

export const CUSTOMER_PORTAL_COOKIE = 'shop_customer_portal';
export const CUSTOMER_PORTAL_HINT_COOKIE = 'shop_customer_hint';

function getSecret(): string {
  return (
    process.env.NEXTAUTH_SECRET ||
    process.env.AUTH_SECRET ||
    'fallback_secret_for_development_only_123'
  );
}

export function generatePortalShareToken(): string {
  return crypto.randomBytes(16).toString('base64url');
}

export function hashPortalPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPortalPin(pin: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  const derived = crypto.scryptSync(pin, salt, 32);
  const expected = Buffer.from(hashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function createCustomerPortalToken(
  customerId: string,
  pinVersion: number,
  ttlDays = 14
): string {
  const exp = Math.floor(Date.now() / 1000) + ttlDays * 24 * 60 * 60;
  const payload = `${customerId}:${pinVersion}:${exp}`;
  const sig = crypto
    .createHmac('sha256', getSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyCustomerPortalToken(
  token: string
): { customerId: string; pinVersion: number } | null {
  if (!token) return null;
  const dotIdx = token.lastIndexOf('.');
  if (dotIdx <= 0) return null;
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const parts = payload.split(':');
  if (parts.length !== 3) return null;

  const [customerId, verStr, expStr] = parts;
  const pinVersion = Number(verStr);
  const exp = Number(expStr);
  if (!customerId || !Number.isFinite(pinVersion) || !Number.isFinite(exp)) return null;
  if (exp < Math.floor(Date.now() / 1000)) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSecret())
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  return { customerId, pinVersion };
}

export async function getCustomerPortalSecurityState(customerId: string): Promise<{
  portalEnabled: boolean;
  portalPinHash: string | null;
  portalPinPlain: string | null;
  portalShareToken: string | null;
  portalPinVersion: number;
  portalPinAttempts: number;
  portalLockedUntil: Date | null;
} | null> {
  if (isDummyMode()) {
    const cust = getDummyStore().customers.find((c) => c.id === customerId);
    if (!cust) return null;
    return {
      portalEnabled: cust.portalEnabled,
      portalPinHash: null,
      portalPinPlain: cust.portalPinPlain,
      portalShareToken: cust.portalShareToken,
      portalPinVersion: 1,
      portalPinAttempts: 0,
      portalLockedUntil: null,
    };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return null;
  }
  if (hasPrismaField('Customer', 'portalShareToken')) {
    const c = await prisma.customer.findUnique({
      where: { id: customerId },
      select: {
        portalEnabled: true,
        portalPinHash: true,
        portalPinPlain: true,
        portalShareToken: true,
        portalPinVersion: true,
        portalPinAttempts: true,
        portalLockedUntil: true,
      } as Record<string, boolean>,
    });
    if (!c) return null;
    const row = c as unknown as {
      portalEnabled?: boolean;
      portalPinHash?: string | null;
      portalPinPlain?: string | null;
      portalShareToken?: string | null;
      portalPinVersion?: number;
      portalPinAttempts?: number;
      portalLockedUntil?: Date | null;
    };
    return {
      portalEnabled: Boolean(row.portalEnabled),
      portalPinHash: row.portalPinHash ?? null,
      portalPinPlain: row.portalPinPlain ?? null,
      portalShareToken: row.portalShareToken ?? null,
      portalPinVersion: Number(row.portalPinVersion ?? 1),
      portalPinAttempts: Number(row.portalPinAttempts ?? 0),
      portalLockedUntil: row.portalLockedUntil ?? null,
    };
  }

  const rows = await prisma.$queryRaw<
    Array<{
      portalEnabled: boolean;
      portalPinHash: string | null;
      portalPinPlain: string | null;
      portalShareToken: string | null;
      portalPinVersion: number;
      portalPinAttempts: number;
      portalLockedUntil: Date | null;
    }>
  >`
    SELECT "portalEnabled", "portalPinHash", "portalPinPlain", "portalShareToken", "portalPinVersion", "portalPinAttempts", "portalLockedUntil"
    FROM "Customer"
    WHERE "id" = ${customerId}
    LIMIT 1
  `;
  return rows[0] || null;
}

export async function getCustomerByShareToken(token: string): Promise<{
  customer: AuthenticatedPortalCustomerData;
  portalEnabled: boolean;
} | null> {
  const clean = token.trim();
  if (!clean || clean.length < 10) return null;

  if (isDummyMode()) {
    const cust = getDummyStore().customers.find((c) => c.portalShareToken === clean);
    if (!cust) return null;
    return {
      customer: {
        id: cust.id,
        name: cust.name,
        nameGu: cust.nameGu,
        phone: cust.phone,
        address: cust.address,
        addressGu: cust.addressGu,
        gstNumber: cust.gstNumber,
      },
      portalEnabled: Boolean(cust.portalEnabled),
    };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return null;
  }

  const rows = await prisma.$queryRaw<
    Array<AuthenticatedPortalCustomerData & { portalEnabled: boolean }>
  >`
    SELECT "id", "name", "nameGu", "phone", "address", "addressGu", "gstNumber", "portalEnabled"
    FROM "Customer"
    WHERE "portalShareToken" = ${clean}
    LIMIT 1
  `;
  const row = rows[0];
  if (!row) return null;

  return {
    customer: {
      id: row.id,
      name: row.name,
      nameGu: row.nameGu,
      phone: row.phone,
      address: row.address,
      addressGu: row.addressGu,
      gstNumber: row.gstNumber,
    },
    portalEnabled: Boolean(row.portalEnabled),
  };
}

export type PortalInvalidReason = 'DISABLED' | 'CODE_CHANGED' | null;

export interface AuthenticatedPortalCustomerData {
  id: string;
  name: string;
  nameGu: string | null;
  phone: string;
  address: string | null;
  addressGu: string | null;
  gstNumber: string | null;
}

export async function getPortalSessionWithReason(): Promise<{
  customer: AuthenticatedPortalCustomerData | null;
  invalidReason: PortalInvalidReason;
}> {
  const cookieStore = await cookies();
  const token = cookieStore.get(CUSTOMER_PORTAL_COOKIE)?.value;
  if (!token) return { customer: null, invalidReason: null };

  const parsed = verifyCustomerPortalToken(token);
  if (!parsed) return { customer: null, invalidReason: null };

  if (isDummyMode()) {
    const cust = getDummyStore().customers.find((c) => c.id === parsed.customerId);
    if (!cust) return { customer: null, invalidReason: null };
    const profile: AuthenticatedPortalCustomerData = {
      id: cust.id,
      name: cust.name,
      nameGu: cust.nameGu,
      phone: cust.phone,
      address: cust.address,
      addressGu: cust.addressGu,
      gstNumber: cust.gstNumber,
    };
    if (!cust.portalEnabled || !cust.portalPinPlain) {
      return { customer: profile, invalidReason: 'DISABLED' };
    }
    const pinVersion = Number(
      (cust as unknown as { portalPinVersion?: number }).portalPinVersion ?? 1
    );
    if (pinVersion !== parsed.pinVersion) {
      return { customer: profile, invalidReason: 'CODE_CHANGED' };
    }
    return { customer: profile, invalidReason: null };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { customer: null, invalidReason: null };
  }

  if (hasPrismaField('Customer', 'portalEnabled')) {
    const c = await prisma.customer.findUnique({
      where: { id: parsed.customerId },
      select: {
        id: true,
        name: true,
        nameGu: true,
        phone: true,
        address: true,
        addressGu: true,
        gstNumber: true,
        portalEnabled: true,
        portalPinHash: true,
        portalPinVersion: true,
      } as Record<string, boolean>,
    });
    if (!c) return { customer: null, invalidReason: null };
    const row = c as unknown as AuthenticatedPortalCustomerData & {
      portalEnabled?: boolean;
      portalPinHash?: string | null;
      portalPinVersion?: number;
    };
    const profile: AuthenticatedPortalCustomerData = {
      id: row.id,
      name: row.name,
      nameGu: row.nameGu,
      phone: row.phone,
      address: row.address,
      addressGu: row.addressGu,
      gstNumber: row.gstNumber,
    };
    if (!row.portalEnabled || !row.portalPinHash) {
      return { customer: profile, invalidReason: 'DISABLED' };
    }
    if (Number(row.portalPinVersion ?? 1) !== parsed.pinVersion) {
      return { customer: profile, invalidReason: 'CODE_CHANGED' };
    }
    return {
      customer: profile,
      invalidReason: null,
    };
  }

  const rows = await prisma.$queryRaw<
    Array<
      AuthenticatedPortalCustomerData & {
        portalEnabled: boolean;
        portalPinHash: string | null;
        portalPinVersion: number;
      }
    >
  >`
    SELECT "id", "name", "nameGu", "phone", "address", "addressGu", "gstNumber",
           "portalEnabled", "portalPinHash", "portalPinVersion"
    FROM "Customer"
    WHERE "id" = ${parsed.customerId}
    LIMIT 1
  `;
  const row = rows[0];
  if (!row) return { customer: null, invalidReason: null };
  const profile: AuthenticatedPortalCustomerData = {
    id: row.id,
    name: row.name,
    nameGu: row.nameGu,
    phone: row.phone,
    address: row.address,
    addressGu: row.addressGu,
    gstNumber: row.gstNumber,
  };
  if (!row.portalEnabled || !row.portalPinHash) {
    return { customer: profile, invalidReason: 'DISABLED' };
  }
  if (Number(row.portalPinVersion ?? 1) !== parsed.pinVersion) {
    return { customer: profile, invalidReason: 'CODE_CHANGED' };
  }

  return {
    customer: profile,
    invalidReason: null,
  };
}

export async function getAuthenticatedPortalCustomer() {
  const { customer, invalidReason } = await getPortalSessionWithReason();
  if (invalidReason !== null) return null;
  return customer;
}
