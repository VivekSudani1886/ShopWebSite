/**
 * Directly downloads an attachment image (e.g. Cloudinary bill photo) to the user's device
 * without redirecting or opening a new browser tab.
 */
export async function downloadAttachmentImage(url: string, fileName: string): Promise<void> {
  const safeName = fileName.endsWith('.jpg') || fileName.endsWith('.png') || fileName.endsWith('.webp')
    ? fileName
    : `${fileName}.jpg`;

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error('Failed to fetch image');
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = safeName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 2000);
  } catch {
    // Fallback for Cloudinary fl_attachment direct download
    const attachmentUrl = url.includes('/upload/')
      ? url.replace('/upload/', '/upload/fl_attachment/')
      : url;
    const link = document.createElement('a');
    link.href = attachmentUrl;
    link.download = safeName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }
}
