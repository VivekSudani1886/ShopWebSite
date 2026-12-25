import { NextRequest, NextResponse } from 'next/server';
import { uploadImageToCloudinaryOrLocal } from '@/lib/cloudinary';
import { getAuthenticatedOwner } from '@/lib/auth';
import { isDummyMode } from '@/lib/devDummyStore';

export async function POST(req: NextRequest) {
  if (!isDummyMode() && !process.env.DATABASE_URL?.trim()) {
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
    const contentType = req.headers.get('content-type') || '';
    let imageBuffer: Buffer | null = null;
    let fileName = `photo-${Date.now()}.jpg`;
    let mimeType = 'image/jpeg';

    if (contentType.includes('application/json')) {
      const body = await req.json();
      if (body.image) {
        // Base64 data URL string
        const matches = body.image.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
        if (matches && matches.length === 3) {
          mimeType = matches[1] || mimeType;
          imageBuffer = Buffer.from(matches[2], 'base64');
        } else {
          imageBuffer = Buffer.from(body.image, 'base64');
        }
      }
    } else if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const file = formData.get('file') as File | null;
      if (file) {
        const bytes = await file.arrayBuffer();
        imageBuffer = Buffer.from(bytes);
        fileName = file.name || fileName;
        if (file.type) mimeType = file.type;
      }
    }

    if (!imageBuffer) {
      return NextResponse.json({ error: 'No image data provided' }, { status: 400 });
    }

    if (isDummyMode()) {
      const dataUrl = `data:${mimeType};base64,${imageBuffer.toString('base64')}`;
      return NextResponse.json({ url: dataUrl });
    }

    const liveUrl = await uploadImageToCloudinaryOrLocal(imageBuffer, fileName);
    return NextResponse.json({ url: liveUrl });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Upload failed' }, { status: 500 });
  }
}
