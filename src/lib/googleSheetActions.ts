'use server';

import prisma from '@/lib/prisma';
import crypto from 'crypto';
import { revalidatePath, revalidateTag, unstable_cache } from 'next/cache';
import { getDummyStore, isDummyMode } from '@/lib/devDummyStore';

export interface GoogleSheetRecord {
  id: string;
  name: string;
  url: string;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
}

function serializeSheet(sheet: any): GoogleSheetRecord {
  return {
    id: sheet.id,
    name: sheet.name,
    url: sheet.url,
    notes: sheet.notes ?? null,
    createdAt: sheet.createdAt instanceof Date ? sheet.createdAt.toISOString() : String(sheet.createdAt),
    updatedAt: sheet.updatedAt instanceof Date ? sheet.updatedAt.toISOString() : String(sheet.updatedAt),
  };
}

function formatUrl(rawUrl: string): string {
  let url = rawUrl.trim();
  if (!url) return '';
  if (!/^https?:\/\//i.test(url)) {
    url = `https://${url}`;
  }
  return url;
}

const getCachedGoogleSheets = unstable_cache(
  async (): Promise<GoogleSheetRecord[]> => {
    if (!process.env.DATABASE_URL?.trim()) {
      return [];
    }
    try {
      if ((prisma as any).googleSheet) {
        const sheets = await (prisma as any).googleSheet.findMany({
          orderBy: { createdAt: 'desc' },
        });
        return sheets.map(serializeSheet);
      }

      // Direct SQL fallback if Prisma Client in dev server hasn't reloaded model delegates
      const sheets: any[] = await (prisma as any).$queryRawUnsafe(
        'SELECT "id", "name", "url", "notes", "createdAt", "updatedAt" FROM "GoogleSheet" ORDER BY "createdAt" DESC'
      );
      return sheets.map(serializeSheet);
    } catch (err) {
      console.error('Failed to get Google Sheets:', err);
      return [];
    }
  },
  ['all-google-sheets'],
  { tags: ['google-sheets'], revalidate: 3600 }
);

export async function getGoogleSheets(): Promise<GoogleSheetRecord[]> {
  if (isDummyMode()) {
    return [...getDummyStore().sheets];
  }
  return getCachedGoogleSheets();
}

// Server Action: Create new Google Sheet
export async function createGoogleSheet(data: {
  name: string;
  url: string;
  notes?: string;
}): Promise<GoogleSheetRecord> {
  const name = data.name ? data.name.trim() : '';
  const url = data.url ? formatUrl(data.url) : '';
  const notes = data.notes && data.notes.trim() ? data.notes.trim() : null;

  if (!name) {
    throw new Error('Sheet name is required');
  }
  if (!url) {
    throw new Error('Valid Google Sheet URL is required');
  }

  if (isDummyMode()) {
    const now = new Date().toISOString();
    const created: GoogleSheetRecord = {
      id: `dummy-sheet-${Date.now()}`,
      name,
      url,
      notes,
      createdAt: now,
      updatedAt: now,
    };
    getDummyStore().sheets.unshift(created);
    revalidatePath('/owner/sheets');
    return created;
  }

  let created: any = null;

  if ((prisma as any).googleSheet) {
    created = await (prisma as any).googleSheet.create({
      data: { name, url, notes },
    });
  } else {
    const id = crypto.randomUUID();
    const now = new Date();
    const rows: any[] = await (prisma as any).$queryRawUnsafe(
      'INSERT INTO "GoogleSheet" ("id", "name", "url", "notes", "createdAt", "updatedAt") VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
      id,
      name,
      url,
      notes,
      now,
      now
    );
    created = rows[0];
  }

  try {
    (revalidateTag as any)('google-sheets', 'max');
    revalidatePath('/owner/sheets');
  } catch (e) {
    // ignore
  }

  return serializeSheet(created);
}

// Server Action: Update existing Google Sheet
export async function updateGoogleSheet(
  id: string,
  data: {
    name: string;
    url: string;
    notes?: string;
  }
): Promise<GoogleSheetRecord> {
  if (!id) throw new Error('Sheet ID is required');

  const name = data.name ? data.name.trim() : '';
  const url = data.url ? formatUrl(data.url) : '';
  const notes = data.notes && data.notes.trim() ? data.notes.trim() : null;

  if (!name) {
    throw new Error('Sheet name is required');
  }
  if (!url) {
    throw new Error('Valid Google Sheet URL is required');
  }

  if (isDummyMode()) {
    const store = getDummyStore();
    const idx = store.sheets.findIndex((s) => s.id === id);
    if (idx === -1) throw new Error('Sheet not found');
    const updated: GoogleSheetRecord = {
      ...store.sheets[idx],
      name,
      url,
      notes,
      updatedAt: new Date().toISOString(),
    };
    store.sheets[idx] = updated;
    revalidatePath('/owner/sheets');
    return updated;
  }

  let updated: any = null;

  if ((prisma as any).googleSheet) {
    updated = await (prisma as any).googleSheet.update({
      where: { id },
      data: { name, url, notes },
    });
  } else {
    const now = new Date();
    const rows: any[] = await (prisma as any).$queryRawUnsafe(
      'UPDATE "GoogleSheet" SET "name" = $1, "url" = $2, "notes" = $3, "updatedAt" = $4 WHERE "id" = $5 RETURNING *',
      name,
      url,
      notes,
      now,
      id
    );
    updated = rows[0];
  }

  try {
    (revalidateTag as any)('google-sheets', 'max');
    revalidatePath('/owner/sheets');
  } catch (e) {
    // ignore
  }

  return serializeSheet(updated);
}

// Server Action: Delete Google Sheet
export async function deleteGoogleSheet(id: string): Promise<{ success: boolean; id: string }> {
  if (!id) throw new Error('Sheet ID is required');

  if (isDummyMode()) {
    const store = getDummyStore();
    store.sheets = store.sheets.filter((s) => s.id !== id);
    revalidatePath('/owner/sheets');
    return { success: true, id };
  }

  if ((prisma as any).googleSheet) {
    await (prisma as any).googleSheet.delete({
      where: { id },
    });
  } else {
    await (prisma as any).$queryRawUnsafe('DELETE FROM "GoogleSheet" WHERE "id" = $1', id);
  }

  try {
    (revalidateTag as any)('google-sheets', 'max');
    revalidatePath('/owner/sheets');
  } catch (e) {
    // ignore
  }

  return { success: true, id };
}

