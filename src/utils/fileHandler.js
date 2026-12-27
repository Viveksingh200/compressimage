import JSZip from 'jszip';

export function formatBytes(bytes, decimals = 1) {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

const SUPPORTED_IMAGE_EXTENSIONS = /\.(jpe?g|png|webp|avif|gif|bmp)$/i;

export async function processInputFiles(fileList) {
  const processed = [];
  const filesArray = Array.from(fileList);

  for (const file of filesArray) {
    const isZip = file.name.toLowerCase().endsWith('.zip') || file.type === 'application/zip' || file.type === 'application/x-zip-compressed';

    if (isZip) {
      try {
        const zip = new JSZip();
        const zipContent = await zip.loadAsync(file);

        for (const relativePath of Object.keys(zipContent.files)) {
          const zipEntry = zipContent.files[relativePath];
          if (!zipEntry.dir && SUPPORTED_IMAGE_EXTENSIONS.test(zipEntry.name)) {
            const blob = await zipEntry.async('blob');
            const fileName = zipEntry.name.split('/').pop() || zipEntry.name;
            const ext = fileName.split('.').pop().toLowerCase();
            const mimeType = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : ext === 'avif' ? 'image/avif' : 'image/jpeg';

            const extractedFile = new File([blob], fileName, { type: mimeType });
            const previewUrl = URL.createObjectURL(extractedFile);

            processed.push({
              id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
              file: extractedFile,
              name: fileName,
              originalSize: extractedFile.size,
              type: extractedFile.type || mimeType,
              previewUrl,
              status: 'pending',
              isFromZip: true,
              zipName: file.name,
              relativePath
            });

            // Yield every 5 entries to keep UI 100% smooth
            if (processed.length % 5 === 0) {
              await new Promise(r => setTimeout(r, 0));
            }
          }
        }
      } catch (err) {
        console.error("Error unzipping file:", err);
      }
    } else if (SUPPORTED_IMAGE_EXTENSIONS.test(file.name) || file.type.startsWith('image/')) {
      const ext = (file.name.split('.').pop() || '').toLowerCase();
      const inferredMime =
        ext === 'png'
          ? 'image/png'
          : ext === 'webp'
          ? 'image/webp'
          : ext === 'avif'
          ? 'image/avif'
          : 'image/jpeg';
      const previewUrl = URL.createObjectURL(file);
      processed.push({
        id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        file,
        name: file.name,
        originalSize: file.size,
        type: file.type || inferredMime,
        previewUrl,
        status: 'pending',
        isFromZip: false
      });
    }
  }

  return processed;
}
