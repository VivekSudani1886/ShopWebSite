import prisma, { hasPrismaField } from '@/lib/prisma';

export interface CustomerGuFields {
  id: string;
  nameGu?: string | null;
  addressGu?: string | null;
}

/**
 * Attaches real-time `nameGu` and `addressGu` from PostgreSQL directly.
 * Ensures 100% reliability even if long-lived dev process in Node memory
 * holds pre-migration Prisma client definitions.
 */
export async function attachCustomerGuData<T extends { id: string; nameGu?: string | null; addressGu?: string | null }>(
  customers: T[]
): Promise<T[]> {
  if (!Array.isArray(customers) || customers.length === 0) return customers;
  if (!process.env.DATABASE_URL?.trim()) {
    return customers.map((c) => ({
      ...c,
      nameGu: c.nameGu ?? null,
      addressGu: c.addressGu ?? null,
    }));
  }

  try {
    const rawRows: Array<{ id: string; nameGu: string | null; addressGu: string | null }> =
      await prisma.$queryRaw`
        SELECT "id", "nameGu", "addressGu"
        FROM "Customer"
        WHERE "nameGu" IS NOT NULL OR "addressGu" IS NOT NULL
      `;

    if (!Array.isArray(rawRows) || rawRows.length === 0) {
      return customers.map((c) => ({
        ...c,
        nameGu: c.nameGu ?? null,
        addressGu: c.addressGu ?? null,
      }));
    }

    const map = new Map(rawRows.map((r) => [r.id, r]));
    return customers.map((c) => {
      const row = map.get(c.id);
      return {
        ...c,
        nameGu: (row?.nameGu || c.nameGu) ?? null,
        addressGu: (row?.addressGu || c.addressGu) ?? null,
      };
    });
  } catch (err) {
    console.error('attachCustomerGuData query fallback:', err);
    return customers.map((c) => ({
      ...c,
      nameGu: c.nameGu ?? null,
      addressGu: c.addressGu ?? null,
    }));
  }
}

/**
 * Attaches real-time `nameGu` and `addressGu` for a single customer directly from DB.
 */
export async function attachSingleCustomerGuData<T extends { id: string; nameGu?: string | null; addressGu?: string | null }>(
  customer: T | null
): Promise<T | null> {
  if (!customer) return null;
  if (!process.env.DATABASE_URL?.trim()) {
    return {
      ...customer,
      nameGu: customer.nameGu ?? null,
      addressGu: customer.addressGu ?? null,
    };
  }

  try {
    const rawRows: Array<{ id: string; nameGu: string | null; addressGu: string | null }> =
      await prisma.$queryRaw`
        SELECT "id", "nameGu", "addressGu"
        FROM "Customer"
        WHERE "id" = ${customer.id}
        LIMIT 1
      `;

    if (Array.isArray(rawRows) && rawRows.length > 0) {
      return {
        ...customer,
        nameGu: rawRows[0].nameGu || customer.nameGu || null,
        addressGu: rawRows[0].addressGu || customer.addressGu || null,
      };
    }
  } catch (err) {
    console.error('attachSingleCustomerGuData query fallback:', err);
  }

  return {
    ...customer,
    nameGu: customer.nameGu ?? null,
    addressGu: customer.addressGu ?? null,
  };
}
