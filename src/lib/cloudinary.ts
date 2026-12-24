import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export async function uploadImageToCloudinaryOrLocal(
  buffer: Buffer,
  fileName: string = 'photo.jpg',
  customFolder?: string
): Promise<string> {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  // Try Cloudinary upload if environment variables are set
  if (cloudName && apiKey && apiSecret) {
    try {
      const folder = customFolder || process.env.CLOUDINARY_FOLDER || 'GeneralShop';
      const timestamp = Math.floor(Date.now() / 1000).toString();

      // Cloudinary signature parameters must be in alphabetical order: folder, timestamp
      const signatureStr = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
      const signature = crypto.createHash('sha1').update(signatureStr).digest('hex');

      const formData = new FormData();
      const blob = new Blob([new Uint8Array(buffer)], { type: 'image/jpeg' });
      formData.append('file', blob, fileName);
      formData.append('folder', folder);
      formData.append('api_key', apiKey);
      formData.append('timestamp', timestamp);
      formData.append('signature', signature);

      const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
        method: 'POST',
        body: formData,
      });

      if (res.ok) {
        const data = await res.json();
        if (data.secure_url || data.url) {
          return data.secure_url || data.url;
        }
      } else {
        const errText = await res.text();
        throw new Error(`Cloudinary API Error (${res.status}): ${errText}`);
      }
    } catch (err: any) {
      if (err instanceof Error && err.message.startsWith('Cloudinary API Error')) {
        throw err;
      }
      throw new Error(`Cloudinary Connection Error: ${err?.message || 'Failed to upload image'}`);
    }
  }

  // Fallback local storage
  const uploadDir = path.join(process.cwd(), 'public', 'uploads');
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }

  const ext = path.extname(fileName) || '.jpg';
  const uniqueName = `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
  const filePath = path.join(uploadDir, uniqueName);

  fs.writeFileSync(filePath, buffer);
  return `/uploads/${uniqueName}`;
}

/**
 * Extracts Cloudinary public_id from a standard Cloudinary delivery URL
 * and deletes the image from Cloudinary (or removes a local /uploads/ file).
 */
export async function deleteImageFromCloudinaryOrLocal(url?: string | null): Promise<void> {
  if (!url || typeof url !== 'string') return;

  // Local fallback file cleanup
  if (url.startsWith('/uploads/')) {
    try {
      const filePath = path.join(process.cwd(), 'public', url.replace(/^\/+/, ''));
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch (err) {
      console.warn('Local upload cleanup failed:', err);
    }
    return;
  }

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret || !url.includes('res.cloudinary.com')) {
    return;
  }

  try {
    const uploadMarker = '/upload/';
    const idx = url.indexOf(uploadMarker);
    if (idx === -1) return;

    let publicIdPart = url.slice(idx + uploadMarker.length).split('?')[0];
    // Strip optional version segment like v1712345678/
    publicIdPart = publicIdPart.replace(/^v\d+\//, '');
    // Strip file extension
    const publicId = decodeURIComponent(publicIdPart.replace(/\.[^/.]+$/, ''));
    if (!publicId) return;

    const timestamp = Math.floor(Date.now() / 1000).toString();
    // Alphabetical order: public_id, timestamp
    const signatureStr = `public_id=${publicId}&timestamp=${timestamp}${apiSecret}`;
    const signature = crypto.createHash('sha1').update(signatureStr).digest('hex');

    const formData = new FormData();
    formData.append('public_id', publicId);
    formData.append('api_key', apiKey);
    formData.append('timestamp', timestamp);
    formData.append('signature', signature);

    const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/destroy`, {
      method: 'POST',
      body: formData,
    });

    if (!res.ok) {
      const errText = await res.text();
      console.warn(`Cloudinary destroy failed (${res.status}): ${errText}`);
    }
  } catch (err) {
    console.warn('Cloudinary image delete error (non-critical):', err);
  }
}
