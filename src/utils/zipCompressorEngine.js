import JSZip from 'jszip';
import { optimizeBlobOffThread } from './compressorEngine.js';

const IMAGE_EXTENSIONS = /\.(jpe?g|png|webp|avif|gif|bmp)$/i;
const ALREADY_COMPRESSED_EXTENSIONS = /\.(jpe?g|png|webp|avif|gif|mp4|mov|avi|mkv|webm|mp3|aac|m4a|ogg|flac|zip|rar|7z|gz|bz2|pdf|docx|xlsx|pptx)$/i;

export function getFileCategory(filename) {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  if (['jpg', 'jpeg', 'png', 'webp', 'avif', 'gif', 'bmp', 'svg'].includes(ext)) return 'image';
  if (['pdf', 'doc', 'docx', 'txt', 'rtf', 'odt', 'pages'].includes(ext)) return 'document';
  if (['json', 'xml', 'csv', 'yaml', 'yml', 'tsv', 'sql', 'md'].includes(ext)) return 'data';
  if (['js', 'jsx', 'ts', 'tsx', 'html', 'css', 'scss', 'py', 'java', 'c', 'cpp', 'rs', 'go', 'php', 'sh'].includes(ext)) return 'code';
  if (['mp3', 'wav', 'ogg', 'flac', 'm4a', 'aac'].includes(ext)) return 'audio';
  if (['mp4', 'mov', 'avi', 'mkv', 'webm'].includes(ext)) return 'video';
  if (['zip', 'rar', '7z', 'tar', 'gz', 'bz2'].includes(ext)) return 'archive';
  return 'file';
}

function getEntryUncompressedSize(entry) {
  const data = entry?._data;
  if (data && typeof data.uncompressedSize === 'number' && data.uncompressedSize >= 0) {
    return data.uncompressedSize;
  }
  return null;
}

/**
 * Inspect an uploaded ZIP file lazily without eagerly extracting every file into RAM.
 */
export async function inspectZipArchive(zipFile) {
  const zip = new JSZip();
  const loadedZip = await zip.loadAsync(zipFile);
  const entries = [];
  let totalUncompressedSize = 0;

  for (const relativePath of Object.keys(loadedZip.files)) {
    const entry = loadedZip.files[relativePath];
    if (entry.dir) continue; // Skip directory markers

    let size = getEntryUncompressedSize(entry);
    let rawBlob = null;

    // Fallback only if JSZip metadata does not provide uncompressedSize
    if (size === null) {
      rawBlob = await entry.async('blob');
      size = rawBlob.size;
    }

    totalUncompressedSize += size;

    const fileName = relativePath.split('/').pop() || relativePath;
    const isImage = IMAGE_EXTENSIONS.test(fileName);
    const category = getFileCategory(fileName);

    entries.push({
      id: `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
      relativePath,
      fileName,
      size,
      isImage,
      category,
      rawBlob,
      entry,
    });
  }

  return {
    archiveName: zipFile.name,
    originalZipSize: zipFile.size,
    totalUncompressedSize,
    totalFiles: entries.length,
    entries,
  };
}

/**
 * Re-compresses the ZIP archive using the Web Worker for embedded images and
 * smart per-file compression (STORE for already-compressed media, DEFLATE for compressible text/code/data).
 */
export async function compressZipArchive(inspectedData, options = {}, onProgress = () => {}) {
  const {
    mode = 'smart', // 'smart' | 'lossless' | 'webp'
    imageQuality = 80, // 10 to 100
    scalePercent = 100, // 25 to 100
  } = options;

  const newZip = new JSZip();
  const entries = inspectedData.entries;
  const total = entries.length;
  const fileStats = [];

  const qualityRatio = Math.max(0.1, Math.min(1.0, imageQuality / 100));
  const deflateLevel = mode === 'lossless' ? 9 : 6;

  for (let i = 0; i < total; i++) {
    const item = entries[i];
    const progressPercent = Math.round(((i + 1) / total) * 85);
    onProgress(progressPercent, item.fileName);

    // Lazily read entry blob only when compressing it
    const sourceBlob = item.rawBlob || (item.entry ? await item.entry.async('blob') : null);
    if (!sourceBlob) continue;

    let outputBlob = sourceBlob;
    let outputPath = item.relativePath;
    let isOptimized = false;
    const originalItemSize = sourceBlob.size;

    if (item.isImage && (mode === 'smart' || mode === 'webp')) {
      const targetFormat = mode === 'webp' ? 'webp' : 'original';
      const result = await optimizeBlobOffThread(sourceBlob, {
        format: targetFormat,
        quality: qualityRatio,
        scalePercent,
      });

      if (result.changed) {
        outputBlob = result.blob;
        isOptimized = true;
        if (mode === 'webp' && !outputPath.toLowerCase().endsWith('.webp')) {
          outputPath = outputPath.replace(/\.[^/.]+$/, '.webp');
        }
      }
    }

    // Use STORE for already-compressed binary formats (images, video, audio, archives, etc.)
    // so JSZip doesn't burn CPU on DEFLATE for ~0% savings.
    const isAlreadyCompressed = ALREADY_COMPRESSED_EXTENSIONS.test(outputPath);
    newZip.file(outputPath, outputBlob, {
      compression: isAlreadyCompressed ? 'STORE' : 'DEFLATE',
      compressionOptions: isAlreadyCompressed ? undefined : { level: deflateLevel },
    });

    fileStats.push({
      relativePath: outputPath,
      fileName: outputPath.split('/').pop() || outputPath,
      originalSize: originalItemSize,
      newSize: outputBlob.size,
      category: item.category,
      isImage: item.isImage,
      isOptimized,
      savedBytes: Math.max(0, originalItemSize - outputBlob.size),
      savedPercent:
        originalItemSize > 0 ? Math.round(((originalItemSize - outputBlob.size) / originalItemSize) * 100) : 0,
    });
  }

  onProgress(90, 'Building final ZIP archive...');

  const compressedZipBlob = await newZip.generateAsync(
    {
      type: 'blob',
    },
    (metadata) => {
      const genProgress = 90 + Math.round((metadata.percent / 100) * 10);
      onProgress(Math.min(99, genProgress), 'Packaging ZIP stream...');
    }
  );

  onProgress(100, 'Complete!');

  const originalSize = inspectedData.originalZipSize || inspectedData.totalUncompressedSize;
  const compressedSize = compressedZipBlob.size;
  const savedBytes = Math.max(0, originalSize - compressedSize);
  const savedPercent = originalSize > 0 ? Math.round((savedBytes / originalSize) * 100) : 0;

  return {
    zipBlob: compressedZipBlob,
    originalSize,
    compressedSize,
    savedBytes,
    savedPercent,
    totalFiles: entries.length,
    fileStats,
  };
}
