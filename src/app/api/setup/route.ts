import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcrypt';
import { revalidatePath, revalidateTag } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { uploadImageToCloudinaryOrLocal } from '@/lib/cloudinary';
import { SHOP_SETTINGS_CACHE_TAG } from '@/lib/shopSettingsServer';

function parseBase64Image(dataUrl: string): { buffer: Buffer; ext: string } | null {
  const matches = dataUrl.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!matches || matches.length !== 3) return null;
  const rawExt = matches[1].toLowerCase();
  const ext = rawExt === 'jpeg' ? 'jpg' : rawExt === 'svg+xml' ? 'svg' : rawExt;
  return {
    buffer: Buffer.from(matches[2], 'base64'),
    ext,
  };
}

export async function GET() {
  if (!process.env.DATABASE_URL?.trim()) {
    return NextResponse.json({
      hasOwner: false,
      isConfigured: false,
      databaseConfigured: false,
    });
  }
  try {
    const [ownerCount, settings] = await Promise.all([
      prisma.owner.count(),
      prisma.shopSettings.findUnique({ where: { id: 'default' } }).catch(() => null),
    ]);
    return NextResponse.json({
      hasOwner: ownerCount > 0,
      isConfigured: Boolean(settings?.isConfigured),
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to check setup status' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  if (!process.env.DATABASE_URL?.trim()) {
    return NextResponse.json(
      { error: 'Database is not configured yet. Add DATABASE_URL in .env.' },
      { status: 503 }
    );
  }

  try {
    const ownerCount = await prisma.owner.count();
    if (ownerCount > 0) {
      return NextResponse.json(
        { error: 'Initial setup is already completed. Please sign in to edit shop settings.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const ownerData = body.owner || {};
    const shopData = body.shop || {};

    const username = String(ownerData.username || '').trim();
    const password = String(ownerData.password || '');
    const ownerEmail = String(ownerData.email || '').trim() || null;
    const ownerPhone = String(ownerData.phone || '').trim() || null;

    if (!username || username.length < 3) {
      return NextResponse.json(
        { error: 'Owner username must be at least 3 characters.' },
        { status: 400 }
      );
    }
    if (!password || password.length < 6) {
      return NextResponse.json(
        { error: 'Owner password must be at least 6 characters.' },
        { status: 400 }
      );
    }

    const shopNameEn = String(shopData.shopNameEn || '').trim();
    if (!shopNameEn) {
      return NextResponse.json(
        { error: 'Shop name (English) is required.' },
        { status: 400 }
      );
    }

    let logoUrl = String(shopData.logoUrl || '').trim() || '/logo.png';
    if (typeof shopData.logoDataUrl === 'string' && shopData.logoDataUrl.startsWith('data:image/')) {
      const parsed = parseBase64Image(shopData.logoDataUrl);
      if (parsed) {
        logoUrl = await uploadImageToCloudinaryOrLocal(
          parsed.buffer,
          `shop-logo-${Date.now()}.${parsed.ext}`,
          'shop-branding'
        );
      }
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const shortNameEn =
      String(shopData.shortNameEn || '').trim() ||
      shopNameEn.split(/\s+/)[0] ||
      'Shop';
    const shopNameGu = String(shopData.shopNameGu || '').trim() || shopNameEn;
    const shortNameGu = String(shopData.shortNameGu || '').trim() || shopNameGu;
    const billPrefix =
      String(shopData.billPrefix || 'BILL')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '') || 'BILL';

    await prisma.$transaction(async (tx) => {
      await tx.owner.create({
        data: {
          username,
          email: ownerEmail,
          phone: ownerPhone,
          password: hashedPassword,
          isPrimary: true,
          isActive: true,
        },
      });

      await tx.shopSettings.upsert({
        where: { id: 'default' },
        create: {
          id: 'default',
          shopNameEn,
          shopNameGu,
          shortNameEn,
          shortNameGu,
          billPrefix,
          taglineEn: String(shopData.taglineEn || '').trim() || null,
          taglineGu: String(shopData.taglineGu || '').trim() || null,
          ownerNameEn: String(shopData.ownerNameEn || '').trim() || null,
          ownerNameGu: String(shopData.ownerNameGu || '').trim() || null,
          phone: String(shopData.phone || '').trim() || ownerPhone,
          whatsapp: String(shopData.whatsapp || '').trim() || null,
          email: String(shopData.email || '').trim() || ownerEmail,
          addressEn: String(shopData.addressEn || '').trim() || null,
          addressGu: String(shopData.addressGu || '').trim() || null,
          city: String(shopData.city || '').trim() || null,
          state: String(shopData.state || '').trim() || null,
          country: String(shopData.country || 'IN').trim() || 'IN',
          mapLink: String(shopData.mapLink || '').trim() || null,
          mapEmbedUrl: String(shopData.mapEmbedUrl || '').trim() || null,
          gstNumber: String(shopData.gstNumber || '').trim() || null,
          logoUrl,
          invoiceFooterEn: String(shopData.invoiceFooterEn || '').trim() || null,
          invoiceFooterGu: String(shopData.invoiceFooterGu || '').trim() || null,
          isConfigured: true,
        },
        update: {
          shopNameEn,
          shopNameGu,
          shortNameEn,
          shortNameGu,
          billPrefix,
          taglineEn: String(shopData.taglineEn || '').trim() || null,
          taglineGu: String(shopData.taglineGu || '').trim() || null,
          ownerNameEn: String(shopData.ownerNameEn || '').trim() || null,
          ownerNameGu: String(shopData.ownerNameGu || '').trim() || null,
          phone: String(shopData.phone || '').trim() || ownerPhone,
          whatsapp: String(shopData.whatsapp || '').trim() || null,
          email: String(shopData.email || '').trim() || ownerEmail,
          addressEn: String(shopData.addressEn || '').trim() || null,
          addressGu: String(shopData.addressGu || '').trim() || null,
          city: String(shopData.city || '').trim() || null,
          state: String(shopData.state || '').trim() || null,
          country: String(shopData.country || 'IN').trim() || 'IN',
          mapLink: String(shopData.mapLink || '').trim() || null,
          mapEmbedUrl: String(shopData.mapEmbedUrl || '').trim() || null,
          gstNumber: String(shopData.gstNumber || '').trim() || null,
          logoUrl,
          invoiceFooterEn: String(shopData.invoiceFooterEn || '').trim() || null,
          invoiceFooterGu: String(shopData.invoiceFooterGu || '').trim() || null,
          isConfigured: true,
        },
      });
    });

    revalidateTag(SHOP_SETTINGS_CACHE_TAG, 'max');
    revalidatePath('/', 'layout');

    return NextResponse.json({ ok: true });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Setup failed' },
      { status: 500 }
    );
  }
}
