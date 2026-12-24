import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAuthenticatedOwner } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!process.env.DATABASE_URL?.trim()) {
    return NextResponse.json({
      customerRequests: [],
      ownerResetRequests: [],
      totalCount: 0,
    });
  }

  const owner = await getAuthenticatedOwner();
  if (!owner) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const [customerRequests, ownerResetRequests] = await Promise.all([
    prisma.$queryRaw<
      Array<{
        id: string;
        customerId: string;
        requestType: string;
        phone: string;
        note: string | null;
        createdAt: Date;
        customerName: string;
        customerNameGu: string | null;
        portalShareToken: string | null;
        portalEnabled: boolean;
      }>
    >`
      SELECT r."id", r."customerId", r."requestType", r."phone", r."note", r."createdAt",
             c."name" AS "customerName", c."nameGu" AS "customerNameGu",
             c."portalShareToken", c."portalEnabled"
      FROM "CustomerPortalRequest" r
      JOIN "Customer" c ON c."id" = r."customerId"
      WHERE r."status" = 'PENDING'
      ORDER BY r."createdAt" DESC
      LIMIT 30
    `.catch(() => []),
    owner.isPrimary
      ? prisma.$queryRaw<
          Array<{
            id: string;
            channel: string;
            createdAt: Date;
            username: string;
            email: string | null;
            phone: string | null;
          }>
        >`
          SELECT pr."id", pr."channel", pr."createdAt",
                 o."username", o."email", o."phone"
          FROM "PasswordResetRequest" pr
          JOIN "Owner" o ON o."id" = pr."ownerId"
          WHERE pr."status" = 'PENDING'
            AND pr."expiresAt" > NOW()
          ORDER BY pr."createdAt" DESC
          LIMIT 20
        `.catch(() => [])
      : Promise.resolve([]),
  ]);

  return NextResponse.json({
    customerRequests: customerRequests.map((r) => ({
      ...r,
      createdAt: new Date(r.createdAt).toISOString(),
    })),
    ownerResetRequests: ownerResetRequests.map((r) => ({
      ...r,
      createdAt: new Date(r.createdAt).toISOString(),
    })),
    totalCount: customerRequests.length + ownerResetRequests.length,
  });
}
