import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { getAuthenticatedOwner } from '@/lib/auth';
import { uploadImageToCloudinaryOrLocal } from '@/lib/cloudinary';
import { getShopSettingsFresh, SHOP_SETTINGS_CACHE_TAG } from '@/lib/shopSettingsServer';
import { getDummyStore, isDummyMode } from '@/lib/devDummyStore';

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
  const settings = await getShopSettingsFresh();
  return NextResponse.json(settings);
}

export async function PUT(req: NextRequest) {
  if (isDummyMode()) {
    const body = await req.json();
    const shopNameEn = String(body.shopNameEn || '').trim();
    if (!shopNameEn) {
      return NextResponse.json({ error: 'Shop name (English) is required.' }, { status: 400 });
    }
    const store = getDummyStore();
    store.shopSettings = {
      ...store.shopSettings,
      shopNameEn,
      shopNameGu: String(body.shopNameGu || '').trim() || shopNameEn,
      shortNameEn: String(body.shortNameEn || '').trim() || shopNameEn.split(/\s+/)[0] || 'Shop',
      shortNameGu: String(body.shortNameGu || '').trim() || String(body.shopNameGu || shopNameEn),
      billPrefix: String(body.billPrefix || 'BILL').trim().toUpperCase() || 'BILL',
      taglineEn: String(body.taglineEn || '').trim(),
      taglineGu: String(body.taglineGu || '').trim(),
      ownerNameEn: String(body.ownerNameEn || '').trim(),
      ownerNameGu: String(body.ownerNameGu || '').trim(),
      phone: String(body.phone || '').trim(),
      whatsapp: String(body.whatsapp || '').trim(),
      email: String(body.email || '').trim(),
      addressEn: String(body.addressEn || '').trim(),
      addressGu: String(body.addressGu || '').trim(),
      city: String(body.city || '').trim(),
      state: String(body.state || '').trim(),
      country: String(body.country || 'IN').trim() || 'IN',
      mapLink: String(body.mapLink || '').trim(),
      mapEmbedUrl: String(body.mapEmbedUrl || '').trim(),
      gstNumber: String(body.gstNumber || '').trim(),
      logoUrl: String(body.logoDataUrl || body.logoUrl || '/logo.svg').trim() || '/logo.svg',
      invoiceFooterEn: String(body.invoiceFooterEn || '').trim(),
      invoiceFooterGu: String(body.invoiceFooterGu || '').trim(),
      isConfigured: true,
    };
    revalidatePath('/', 'layout');
    revalidatePath('/owner', 'layout');
    return NextResponse.json(store.shopSettings);
  }

  if (!process.env.DATABASE_URL?.trim()) {
    return NextResponse.json(
      { error: 'Database is not configured yet. Add DATABASE_URL in .env.' },
      { status: 503 }
    );
  }

  try {
    const owner = await getAuthenticatedOwner();
    if (!owner) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const shopNameEn = String(body.shopNameEn || '').trim();
    if (!shopNameEn) {
      return NextResponse.json(
        { error: 'Shop name (English) is required.' },
        { status: 400 }
      );
    }

    let logoUrl = String(body.logoUrl || '').trim() || '/logo.png';
    if (typeof body.logoDataUrl === 'string' && body.logoDataUrl.startsWith('data:image/')) {
      const parsed = parseBase64Image(body.logoDataUrl);
      if (parsed) {
        logoUrl = await uploadImageToCloudinaryOrLocal(
          parsed.buffer,
          `shop-logo-${Date.now()}.${parsed.ext}`,
          'shop-branding'
        );
      }
    }

    const shortNameEn =
      String(body.shortNameEn || '').trim() ||
      shopNameEn.split(/\s+/)[0] ||
      'Shop';
    const shopNameGu = String(body.shopNameGu || '').trim() || shopNameEn;
    const shortNameGu = String(body.shortNameGu || '').trim() || shopNameGu;
    const billPrefix =
      String(body.billPrefix || 'BILL')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '') || 'BILL';

    const updated = await prisma.shopSettings.upsert({
      where: { id: 'default' },
      create: {
        id: 'default',
        shopNameEn,
        shopNameGu,
        shortNameEn,
        shortNameGu,
        billPrefix,
        taglineEn: String(body.taglineEn || '').trim() || null,
        taglineGu: String(body.taglineGu || '').trim() || null,
        ownerNameEn: String(body.ownerNameEn || '').trim() || null,
        ownerNameGu: String(body.ownerNameGu || '').trim() || null,
        phone: String(body.phone || '').trim() || null,
        whatsapp: String(body.whatsapp || '').trim() || null,
        email: String(body.email || '').trim() || null,
        addressEn: String(body.addressEn || '').trim() || null,
        addressGu: String(body.addressGu || '').trim() || null,
        city: String(body.city || '').trim() || null,
        state: String(body.state || '').trim() || null,
        country: String(body.country || 'IN').trim() || 'IN',
        mapLink: String(body.mapLink || '').trim() || null,
        mapEmbedUrl: String(body.mapEmbedUrl || '').trim() || null,
        gstNumber: String(body.gstNumber || '').trim() || null,
        logoUrl,
        invoiceFooterEn: String(body.invoiceFooterEn || '').trim() || null,
        invoiceFooterGu: String(body.invoiceFooterGu || '').trim() || null,
        isConfigured: true,
      },
      update: {
        shopNameEn,
        shopNameGu,
        shortNameEn,
        shortNameGu,
        billPrefix,
        taglineEn: String(body.taglineEn || '').trim() || null,
        taglineGu: String(body.taglineGu || '').trim() || null,
        ownerNameEn: String(body.ownerNameEn || '').trim() || null,
        ownerNameGu: String(body.ownerNameGu || '').trim() || null,
        phone: String(body.phone || '').trim() || null,
        whatsapp: String(body.whatsapp || '').trim() || null,
        email: String(body.email || '').trim() || null,
        addressEn: String(body.addressEn || '').trim() || null,
        addressGu: String(body.addressGu || '').trim() || null,
        city: String(body.city || '').trim() || null,
        state: String(body.state || '').trim() || null,
        country: String(body.country || 'IN').trim() || 'IN',
        mapLink: String(body.mapLink || '').trim() || null,
        mapEmbedUrl: String(body.mapEmbedUrl || '').trim() || null,
        gstNumber: String(body.gstNumber || '').trim() || null,
        logoUrl,
        invoiceFooterEn: String(body.invoiceFooterEn || '').trim() || null,
        invoiceFooterGu: String(body.invoiceFooterGu || '').trim() || null,
        isConfigured: true,
      },
    });

    revalidateTag(SHOP_SETTINGS_CACHE_TAG, 'max');
    revalidatePath('/', 'layout');
    revalidatePath('/owner', 'layout');

    return NextResponse.json(updated);
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to update shop settings' },
      { status: 500 }
    );
  }
}
