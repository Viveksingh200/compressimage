import JSZip from 'jszip';

export async function downloadAllAsZip(fileItems, zipFilename = 'compressed_images.zip') {
  const zip = new JSZip();

  for (const item of fileItems) {
    if (!item.compressedBlob) continue;

    let fileName = item.name;
    // Update file extension if format changed
    if (item.outputFormat) {
      const ext = item.outputFormat.toLowerCase() === 'jpeg' ? 'jpg' : item.outputFormat.toLowerCase();
      const parts = fileName.split('.');
      if (parts.length > 1) {
        parts.pop();
        fileName = `${parts.join('.')}.${ext}`;
      } else {
        fileName = `${fileName}.${ext}`;
      }
    }

    // Add prefix to avoid overwriting
    const nameInZip = item.isFromZip
      ? `${item.zipName ? item.zipName.replace('.zip', '') + '/' : ''}${fileName}`
      : `compressed_${fileName}`;

    // Images (JPG/PNG/WebP/AVIF) are already compressed; STORE is instant and avoids
    // wasting CPU with DEFLATE level 9 for virtually zero extra size reduction.
    zip.file(nameInZip, item.compressedBlob, { compression: 'STORE' });
  }

  const content = await zip.generateAsync({
    type: 'blob',
    compression: 'STORE',
  });

  // Trigger file download in browser and clean up the object URL
  const url = URL.createObjectURL(content);
  const link = document.createElement('a');
  link.href = url;
  link.download = zipFilename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
