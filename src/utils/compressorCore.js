/**
 * Shared, DOM-independent image compression core.
 * Runs identically inside a Web Worker (OffscreenCanvas + createImageBitmap)
 * and on the main thread (HTMLCanvasElement + HTMLImageElement).
 */

const VALID_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];

function releaseCanvas(canvas) {
  if (!canvas) return;
  try {
    canvas.width = 0;
    canvas.height = 0;
  } catch (_) {}
}

function resolveRequestedMime(format, originalType) {
  if (format && format !== 'original') {
    return VALID_MIMES.includes(format) ? format : 'image/jpeg';
  }
  if (originalType && VALID_MIMES.includes(originalType)) {
    return originalType;
  }
  return 'image/jpeg';
}

// Safe upper pixel ceiling (~4K UHD, 8.3 MP) so giant 24–100 MP images encode quickly
// without freezing/exhausting browser RAM (e.g. 5600×7500 PNG -> ~2490×3334).
const MAX_SAFE_PIXELS = 8_300_000;

function calculateTargetDimensions(srcWidth, srcHeight, scalePercent, maxWidth, maxHeight) {
  let scale = (scalePercent || 100) / 100;
  if (maxWidth && srcWidth > maxWidth) {
    scale = Math.min(scale, maxWidth / srcWidth);
  }
  if (maxHeight && srcHeight > maxHeight) {
    scale = Math.min(scale, maxHeight / srcHeight);
  }

  let width = Math.max(1, Math.round(srcWidth * scale));
  let height = Math.max(1, Math.round(srcHeight * scale));

  // Cap extreme megapixel images to stay snappy inside the browser
  const pixels = width * height;
  if (pixels > MAX_SAFE_PIXELS) {
    const capScale = Math.sqrt(MAX_SAFE_PIXELS / pixels);
    width = Math.max(1, Math.round(width * capScale));
    height = Math.max(1, Math.round(height * capScale));
  }

  return { width, height };
}

/**
 * Draw image onto a fresh canvas created via the provided adapter.
 */
function renderToCanvas(createCanvas, source, width, height, opaqueWhiteBg) {
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d', { alpha: !opaqueWhiteBg });
  if (!ctx) return { canvas, ctx: null };

  if (opaqueWhiteBg) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
  }

  const srcW = source.width || source.naturalWidth || width;
  const srcH = source.height || source.naturalHeight || height;
  const needsResize = srcW !== width || srcH !== height;
  ctx.imageSmoothingEnabled = needsResize;
  if (needsResize) {
    ctx.imageSmoothingQuality = width * height > 2_000_000 ? 'medium' : 'high';
  }
  ctx.drawImage(source, 0, 0, width, height);
  return { canvas, ctx };
}

/**
 * Fast alpha check on a tiny 32x32 scratch canvas to avoid a full-resolution
 * synchronous GPU->CPU readback stall.
 */
function checkSourceAlpha(createCanvas, source) {
  let scratch = null;
  try {
    scratch = createCanvas(32, 32);
    const ctx = scratch.getContext('2d', { alpha: true });
    if (!ctx) return false;
    ctx.clearRect(0, 0, 32, 32);
    ctx.drawImage(source, 0, 0, 32, 32);
    const data = ctx.getImageData(0, 0, 32, 32).data;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 255) return true;
    }
  } catch (_) {
    // Ignore readback errors
  } finally {
    releaseCanvas(scratch);
  }
  return false;
}

/**
 * Pad a JPEG Uint8Array to an exact target byte length using one or more valid COM markers (0xFF 0xFE).
 * Splits large gaps into segments <= 65535 bytes so the 16-bit marker length never overflows,
 * and keeps APP0 (JFIF) immediately after SOI when present for strict decoder compatibility.
 */
export function padJpegToExactSize(uint8Array, targetBytes) {
  const currentSize = uint8Array.length;
  if (currentSize >= targetBytes) return uint8Array;
  let remaining = targetBytes - currentSize;

  if (remaining < 4) {
    const newBuf = new Uint8Array(targetBytes);
    newBuf.set(uint8Array);
    return newBuf;
  }

  // Keep JFIF APP0 (0xFF 0xE0) immediately after SOI (0xFF 0xD8) when present
  let insertOffset = 2;
  if (
    uint8Array.length >= 6 &&
    uint8Array[0] === 0xFF &&
    uint8Array[1] === 0xD8 &&
    uint8Array[2] === 0xFF &&
    uint8Array[3] === 0xE0
  ) {
    const app0Len = (uint8Array[4] << 8) | uint8Array[5];
    if (4 + app0Len < uint8Array.length) {
      insertOffset = 4 + app0Len;
    }
  }

  const chunks = [];
  while (remaining >= 4) {
    const segTotal = Math.min(remaining, 65535);
    const after = remaining - segTotal;
    // Avoid leaving a 1..3 byte tail that cannot hold a valid COM marker
    const adjustedTotal = after > 0 && after < 4 ? segTotal - (4 - after) : segTotal;
    const markerLen = adjustedTotal - 2; // includes the 2 length bytes themselves
    const payloadLen = markerLen - 2;
    const seg = new Uint8Array(adjustedTotal);
    seg[0] = 0xFF;
    seg[1] = 0xFE;
    seg[2] = (markerLen >> 8) & 0xFF;
    seg[3] = markerLen & 0xFF;
    seg.fill(0x20, 4, 4 + payloadLen);
    chunks.push(seg);
    remaining -= adjustedTotal;
  }

  const newBuf = new Uint8Array(targetBytes);
  newBuf.set(uint8Array.subarray(0, insertOffset), 0);

  let offset = insertOffset;
  for (const seg of chunks) {
    newBuf.set(seg, offset);
    offset += seg.length;
  }

  // Copy remainder of the original JPEG
  newBuf.set(uint8Array.subarray(insertOffset), offset);
  return newBuf;
}

function getWebpDimensionsFromChunk(uint8Array) {
  if (uint8Array.length < 30) return null;
  const f0 = String.fromCharCode(uint8Array[12], uint8Array[13], uint8Array[14], uint8Array[15]);
  if (f0 === 'VP8X') {
    const w = (uint8Array[24] | (uint8Array[25] << 8) | (uint8Array[26] << 16)) + 1;
    const h = (uint8Array[27] | (uint8Array[28] << 8) | (uint8Array[29] << 16)) + 1;
    return { width: w, height: h, flags: uint8Array[20], isExtended: true };
  }
  if (f0 === 'VP8 ') {
    // Keyframe start code 0x9D 0x01 0x2A at payload offset 3..5 (file offset 23..25)
    if (
      uint8Array[23] === 0x9D &&
      uint8Array[24] === 0x01 &&
      uint8Array[25] === 0x2A
    ) {
      const w = (uint8Array[26] | (uint8Array[27] << 8)) & 0x3FFF;
      const h = (uint8Array[28] | (uint8Array[29] << 8)) & 0x3FFF;
      return { width: w, height: h, flags: 0, isExtended: false };
    }
  }
  if (f0 === 'VP8L') {
    // Signature 0x2F at payload offset 0 (file offset 20)
    if (uint8Array[20] === 0x2F) {
      const word =
        uint8Array[21] |
        (uint8Array[22] << 8) |
        (uint8Array[23] << 16) |
        (uint8Array[24] << 24);
      const w = (word & 0x3FFF) + 1;
      const h = ((word >> 14) & 0x3FFF) + 1;
      const hasAlpha = (word >>> 28) & 1;
      return { width: w, height: h, flags: hasAlpha ? 0x10 : 0, isExtended: false };
    }
  }
  return null;
}

/**
 * Pad a WebP Uint8Array to an exact target byte length using a spec-compliant
 * VP8X extended container + even-aligned XMP metadata chunk so browsers and
 * image viewers always decode it cleanly.
 */
export function padWebpToExactSize(uint8Array, targetBytes) {
  const currentSize = uint8Array.length;
  if (currentSize >= targetBytes) return uint8Array;

  const isRiff =
    uint8Array.length >= 20 &&
    uint8Array[0] === 0x52 &&
    uint8Array[1] === 0x49 &&
    uint8Array[2] === 0x46 &&
    uint8Array[3] === 0x46 &&
    uint8Array[8] === 0x57 &&
    uint8Array[9] === 0x45 &&
    uint8Array[10] === 0x42 &&
    uint8Array[11] === 0x50;

  if (!isRiff) {
    return uint8Array;
  }

  const info = getWebpDimensionsFromChunk(uint8Array);
  if (!info || info.width < 1 || info.height < 1 || currentSize % 2 !== 0) {
    return uint8Array;
  }

  // RIFF containers must end on an even byte boundary when all chunks are even-aligned.
  const alignedTarget = targetBytes % 2 === 0 ? targetBytes : targetBytes - 1;
  const vp8xOverhead = info.isExtended ? 0 : 18; // 8-byte chunk header + 10-byte VP8X payload
  const baseLen = currentSize + vp8xOverhead;
  const availForXmp = alignedTarget - baseLen;

  // Need at least 8 bytes for the 'XMP ' chunk header. If gap is too small, return valid unpadded WebP.
  if (availForXmp < 8) {
    return uint8Array;
  }

  const newBuf = new Uint8Array(alignedTarget);
  // Copy RIFF....WEBP header
  newBuf.set(uint8Array.subarray(0, 12), 0);

  let copyDst = 12;
  if (info.isExtended) {
    newBuf.set(uint8Array.subarray(12), 12);
    // Set XMP flag (bit 2 = 0x04) on existing VP8X chunk
    newBuf[20] = info.flags | 0x04;
    copyDst = currentSize;
  } else {
    // Insert a valid 10-byte VP8X chunk right after WEBP
    newBuf[12] = 0x56; // V
    newBuf[13] = 0x50; // P
    newBuf[14] = 0x38; // 8
    newBuf[15] = 0x58; // X
    newBuf[16] = 10;   // payload size = 10 (LE uint32)
    newBuf[17] = 0;
    newBuf[18] = 0;
    newBuf[19] = 0;
    newBuf[20] = info.flags | 0x04; // preserve alpha flag if any + enable XMP
    // bytes 21..23 reserved (0)
    const wm1 = info.width - 1;
    const hm1 = info.height - 1;
    newBuf[24] = wm1 & 0xFF;
    newBuf[25] = (wm1 >> 8) & 0xFF;
    newBuf[26] = (wm1 >> 16) & 0xFF;
    newBuf[27] = hm1 & 0xFF;
    newBuf[28] = (hm1 >> 8) & 0xFF;
    newBuf[29] = (hm1 >> 16) & 0xFF;
    // Copy original chunks (VP8 / VP8L ...)
    newBuf.set(uint8Array.subarray(12), 30);
    copyDst = baseLen;
  }

  // Append valid even-aligned 'XMP ' chunk filled with UTF-8 spaces (0x20)
  const xmpSize = availForXmp - 8;
  newBuf[copyDst] = 0x58;     // X
  newBuf[copyDst + 1] = 0x4D; // M
  newBuf[copyDst + 2] = 0x50; // P
  newBuf[copyDst + 3] = 0x20; // ' '
  newBuf[copyDst + 4] = xmpSize & 0xFF;
  newBuf[copyDst + 5] = (xmpSize >> 8) & 0xFF;
  newBuf[copyDst + 6] = (xmpSize >> 16) & 0xFF;
  newBuf[copyDst + 7] = (xmpSize >> 24) & 0xFF;
  newBuf.fill(0x20, copyDst + 8, copyDst + 8 + xmpSize);

  // Update RIFF file size at offset 4..7 (totalBytes - 8)
  const riffSize = alignedTarget - 8;
  newBuf[4] = riffSize & 0xFF;
  newBuf[5] = (riffSize >> 8) & 0xFF;
  newBuf[6] = (riffSize >> 16) & 0xFF;
  newBuf[7] = (riffSize >> 24) & 0xFF;

  return newBuf;
}

let crc32Table = null;
function crc32(bytes, start = 0, end = bytes.length) {
  if (!crc32Table) {
    crc32Table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
      }
      crc32Table[i] = c >>> 0;
    }
  }
  let crc = 0xFFFFFFFF;
  for (let i = start; i < end; i++) {
    crc = crc32Table[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

/**
 * Pad a PNG Uint8Array to an exact target byte length using a valid tEXt chunk
 * inserted immediately before IEND (with valid CRC32).
 */
export function padPngToExactSize(uint8Array, targetBytes) {
  const currentSize = uint8Array.length;
  if (currentSize >= targetBytes) return uint8Array;
  const needed = targetBytes - currentSize;

  // Verify PNG signature and 12-byte trailing IEND chunk
  const isPng =
    currentSize >= 24 &&
    uint8Array[0] === 0x89 &&
    uint8Array[1] === 0x50 &&
    uint8Array[2] === 0x4E &&
    uint8Array[3] === 0x47 &&
    uint8Array[currentSize - 8] === 0x49 && // I
    uint8Array[currentSize - 7] === 0x45 && // E
    uint8Array[currentSize - 6] === 0x4E && // N
    uint8Array[currentSize - 5] === 0x44;   // D

  // Minimum tEXt chunk: 4 len + 4 type + 8 ("Comment\0") + 4 CRC = 20 bytes
  if (!isPng || needed < 20) {
    return uint8Array;
  }

  const iendOffset = currentSize - 12;
  const dataLen = needed - 12; // excludes 4 len + 4 type + 4 CRC
  const newBuf = new Uint8Array(targetBytes);
  newBuf.set(uint8Array.subarray(0, iendOffset), 0);

  // Length (big-endian uint32)
  newBuf[iendOffset] = (dataLen >>> 24) & 0xFF;
  newBuf[iendOffset + 1] = (dataLen >>> 16) & 0xFF;
  newBuf[iendOffset + 2] = (dataLen >>> 8) & 0xFF;
  newBuf[iendOffset + 3] = dataLen & 0xFF;

  // Type 'tEXt'
  newBuf[iendOffset + 4] = 0x74;
  newBuf[iendOffset + 5] = 0x45;
  newBuf[iendOffset + 6] = 0x58;
  newBuf[iendOffset + 7] = 0x74;

  // Keyword "Comment\0" + ASCII spaces
  const kw = [0x43, 0x6F, 0x6D, 0x6D, 0x65, 0x6E, 0x74, 0x00];
  newBuf.set(kw, iendOffset + 8);
  newBuf.fill(0x20, iendOffset + 8 + kw.length, iendOffset + 8 + dataLen);

  // CRC32 over type + data
  const crc = crc32(newBuf, iendOffset + 4, iendOffset + 8 + dataLen);
  const crcOff = iendOffset + 8 + dataLen;
  newBuf[crcOff] = (crc >>> 24) & 0xFF;
  newBuf[crcOff + 1] = (crc >>> 16) & 0xFF;
  newBuf[crcOff + 2] = (crc >>> 8) & 0xFF;
  newBuf[crcOff + 3] = crc & 0xFF;

  // Trailing IEND chunk
  newBuf.set(uint8Array.subarray(iendOffset), crcOff + 4);
  return newBuf;
}

/**
 * Ensure exact byte matching for any target size blob using valid format containers.
 */
async function padBlobToExactTarget(blob, mimeType, targetBytes) {
  if (!blob || blob.size >= targetBytes) return blob;

  try {
    const arrayBuffer = await blob.arrayBuffer();
    const uint8 = new Uint8Array(arrayBuffer);
    let paddedUint8 = uint8;

    if (mimeType === 'image/jpeg' || (uint8[0] === 0xFF && uint8[1] === 0xD8)) {
      paddedUint8 = padJpegToExactSize(uint8, targetBytes);
    } else if (
      mimeType === 'image/webp' ||
      (uint8[0] === 0x52 && uint8[1] === 0x49 && uint8[2] === 0x46 && uint8[3] === 0x46)
    ) {
      paddedUint8 = padWebpToExactSize(uint8, targetBytes);
    } else if (
      mimeType === 'image/png' ||
      (uint8[0] === 0x89 && uint8[1] === 0x50 && uint8[2] === 0x4E && uint8[3] === 0x47)
    ) {
      paddedUint8 = padPngToExactSize(uint8, targetBytes);
    }

    return new Blob([paddedUint8], { type: blob.type || mimeType });
  } catch (err) {
    console.error('Padding error:', err);
    return blob;
  }
}

/**
 * Run an accurate estimate using the exact same format, alpha check, and fallback
 * rules as Fixed Quality compression (no object URLs allocated).
 * Skips slow AVIF encoding during live slider feedback.
 */
export async function probeWithAdapter({
  source,
  srcWidth,
  srcHeight,
  originalType,
  originalSize,
  originalBlob,
  options,
  createCanvas,
  toBlob,
}) {
  const { quality = 0.8, format = 'original', scalePercent = 100, maxWidth = null, maxHeight = null } = options;

  const requestedMime = resolveRequestedMime(format, originalType);
  // Skip slow AVIF encoding during live probing
  if (requestedMime === 'image/avif') {
    return null;
  }

  const result = await compressWithAdapter({
    source,
    srcWidth,
    srcHeight,
    originalType,
    originalSize,
    originalBlob,
    options: {
      targetSizeKB: null,
      quality,
      format,
      scalePercent,
      maxWidth,
      maxHeight,
    },
    createCanvas,
    toBlob,
  });

  if (!result) return null;
  return {
    estimatedSize: result.compressedSize,
    width: result.width,
    height: result.height,
    outputFormat: result.outputFormat,
    exactResult: result,
  };
}

/**
 * Full compression using a canvas/encoder adapter.
 */
export async function compressWithAdapter({
  source,
  srcWidth,
  srcHeight,
  originalType,
  originalSize,
  originalBlob,
  options,
  createCanvas,
  toBlob,
}) {
  const {
    targetSizeKB = null,
    quality = 0.80,
    format = 'original',
    scalePercent = 100,
    maxWidth = null,
    maxHeight = null,
  } = options;

  const requestedMime = resolveRequestedMime(format, originalType);
  const { width: canvasWidth, height: canvasHeight } = calculateTargetDimensions(
    srcWidth,
    srcHeight,
    scalePercent,
    maxWidth,
    maxHeight
  );

  // Target Size Mode
  if (targetSizeKB && targetSizeKB > 0) {
    const targetBytes = Math.round(targetSizeKB * 1024);
    const effectiveMaxBytes = Math.min(targetBytes, originalSize);

    // Fast path: original already fits target size with no resizing or format change requested
    const noResizeRequested =
      scalePercent >= 100 &&
      (!maxWidth || srcWidth <= maxWidth) &&
      (!maxHeight || srcHeight <= maxHeight);
    const noFormatChangeRequested = format === 'original' || requestedMime === originalType;
    if (originalBlob && originalSize <= targetBytes && noResizeRequested && noFormatChangeRequested) {
      return {
        compressedBlob: originalBlob,
        compressedSize: originalSize,
        savedBytes: 0,
        savedPercent: 0,
        width: srcWidth,
        height: srcHeight,
        qualityUsed: 100,
        outputFormat: requestedMime.split('/')[1].toUpperCase().replace('JPEG', 'JPG'),
        status: 'success',
      };
    }

    // Always respect the requested format (including "Keep Original Format").
    // Never silently convert PNG/AVIF to WebP.
    let targetMime = requestedMime;

    let currentWidth = canvasWidth;
    let currentHeight = canvasHeight;

    // Pre-cap extreme resolutions to a generous pixel budget based on targetBytes.
    // Avoids wasting seconds trying to cram 12MP–48MP photos into small KB targets.
    const minBytesPerPixel =
      targetMime === 'image/png'
        ? 0.15
        : targetMime === 'image/avif'
        ? 0.02
        : targetMime === 'image/webp'
        ? 0.025
        : 0.035;
    const maxPixels = Math.max(256 * 256, Math.round(effectiveMaxBytes / minBytesPerPixel));
    const currentPixels = currentWidth * currentHeight;
    if (currentPixels > maxPixels) {
      const pixelScale = Math.sqrt(maxPixels / currentPixels);
      currentWidth = Math.max(16, Math.round(currentWidth * pixelScale));
      currentHeight = Math.max(16, Math.round(currentHeight * pixelScale));
    }

    let bestBlob = null;
    let bestQuality = 0.85;
    const minUsableQ = 0.08;

    // Up to 4 passes with immediate floor check + proportional jump-scaling
    for (let pass = 0; pass < 4; pass++) {
      const { canvas: workCanvas } = renderToCanvas(
        createCanvas,
        source,
        currentWidth,
        currentHeight,
        targetMime === 'image/jpeg'
      );

      let floorBlobSize = 0;
      try {
        if (targetMime === 'image/png') {
          // PNG is lossless and ignores the quality parameter — fit by dimension scaling only
          const pngBlob = await toBlob(workCanvas, 'image/png');
          if (!pngBlob) break;
          floorBlobSize = pngBlob.size;
          if (pngBlob.size <= effectiveMaxBytes || pass === 3) {
            bestBlob = pngBlob;
            bestQuality = 1.0;
          }
        } else {
          // 1. Fast floor check: discover in 1 encode whether this resolution can fit targetBytes
          let floorBlob = await toBlob(workCanvas, targetMime, minUsableQ);

          // If the browser does not support encoding AVIF (returns null or silently exports PNG),
          // only then fall back to WebP so compression still succeeds.
          if (
            targetMime === 'image/avif' &&
            (!floorBlob || (floorBlob.type && floorBlob.type !== 'image/avif'))
          ) {
            targetMime = 'image/webp';
            floorBlob = await toBlob(workCanvas, targetMime, minUsableQ);
          }

          if (!floorBlob) break;
          floorBlobSize = floorBlob.size;

          if (floorBlob.size > effectiveMaxBytes) {
            if (pass === 3) {
              const emergencyBlob = await toBlob(workCanvas, targetMime, 0.02);
              if (emergencyBlob) {
                bestBlob = emergencyBlob;
                bestQuality = 0.02;
              }
            }
            // Otherwise skip binary search completely and jump-scale down below
          } else {
            bestBlob = floorBlob;
            bestQuality = minUsableQ;

            // If already within 12% of target, no need to search higher
            if (floorBlob.size < effectiveMaxBytes * 0.88) {
              let minQ = minUsableQ;
              let maxQ = 0.95;
              // Smart initial guess using ratio of floor size to target budget
              let nextQ = Math.min(
                maxQ,
                Math.max(minQ + 0.04, 0.95 - (floorBlob.size / effectiveMaxBytes) * 0.82)
              );

              for (let iter = 0; iter < 5 && minQ <= maxQ; iter++) {
                const testBlob = await toBlob(workCanvas, targetMime, nextQ);
                if (!testBlob) break;

                if (testBlob.size <= effectiveMaxBytes) {
                  bestBlob = testBlob;
                  bestQuality = nextQ;
                  if (testBlob.size >= effectiveMaxBytes * 0.90 || maxQ - minQ < 0.04) {
                    break;
                  }
                  minQ = nextQ + 0.02;
                } else {
                  maxQ = nextQ - 0.02;
                  if (maxQ - minQ < 0.04) break;
                }

                nextQ = (minQ + maxQ) / 2;
              }
            }
          }
        }
      } finally {
        releaseCanvas(workCanvas);
      }

      if ((bestBlob && bestBlob.size <= effectiveMaxBytes) || pass === 3) {
        break;
      }

      // Proportional jump-scale so we reach the right resolution in 1–2 passes instead of 4
      const overshootRatio =
        floorBlobSize > 0 ? Math.sqrt(effectiveMaxBytes / floorBlobSize) * 0.88 : 0.70;
      const scaleFactor = Math.max(0.35, Math.min(0.80, overshootRatio));
      currentWidth = Math.max(16, Math.round(currentWidth * scaleFactor));
      currentHeight = Math.max(16, Math.round(currentHeight * scaleFactor));
    }

    if (bestBlob && originalSize >= targetBytes && bestBlob.size < targetBytes) {
      bestBlob = await padBlobToExactTarget(bestBlob, targetMime, targetBytes);
    }

    let finalBlob = bestBlob;
    let compressedSize = bestBlob ? bestBlob.size : originalSize;
    if (compressedSize > originalSize && originalBlob) {
      finalBlob = originalBlob;
      compressedSize = originalSize;
    }

    const savedBytes = Math.max(0, originalSize - compressedSize);
    const savedPercent = originalSize > 0 ? Math.max(0, Math.round((savedBytes / originalSize) * 100)) : 0;

    return {
      compressedBlob: finalBlob,
      compressedSize,
      savedBytes,
      savedPercent,
      width: currentWidth,
      height: currentHeight,
      qualityUsed: Math.round(bestQuality * 100),
      outputFormat: targetMime.split('/')[1].toUpperCase().replace('JPEG', 'JPG'),
      status: 'success',
    };
  }

  // Fixed Quality Mode: render ONCE from source, then check alpha / encode / fallback on the
  // already-scaled canvas so giant bitmaps are never drawn multiple times.
  const keepAlphaCanvas = requestedMime !== 'image/jpeg';
  let { canvas, ctx } = renderToCanvas(
    createCanvas,
    source,
    canvasWidth,
    canvasHeight,
    !keepAlphaCanvas
  );

  let targetMime = requestedMime;
  let cachedHasAlpha = null;
  const getHasAlpha = () => {
    if (cachedHasAlpha === null) {
      cachedHasAlpha = keepAlphaCanvas ? checkSourceAlpha(createCanvas, canvas) : false;
    }
    return cachedHasAlpha;
  };

  try {
    // Use ONE consistent encoder matching the requested format (never silently convert
    // PNG/AVIF to WebP when Keep Original Format is selected).
    let finalBlob = await toBlob(canvas, targetMime, quality);

    // Fallback ONLY if the browser cannot encode targetMime at all (returned null or wrong type for AVIF)
    const avifUnsupported =
      targetMime === 'image/avif' &&
      (!finalBlob || (finalBlob.type && finalBlob.type !== 'image/avif'));
    if ((!finalBlob || avifUnsupported) && targetMime !== 'image/webp') {
      finalBlob = await toBlob(canvas, 'image/webp', quality);
      if (finalBlob) targetMime = 'image/webp';
    }
    if (!finalBlob && targetMime !== 'image/jpeg') {
      if (!getHasAlpha() && ctx) {
        ctx.globalCompositeOperation = 'destination-over';
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvasWidth, canvasHeight);
        ctx.globalCompositeOperation = 'source-over';
      }
      finalBlob = await toBlob(canvas, 'image/jpeg', quality);
      if (finalBlob) targetMime = 'image/jpeg';
    }

    // Never return a file larger than the original (when keeping the same format)
    let compressedBlob = finalBlob;
    let compressedSize = finalBlob ? finalBlob.size : originalSize;
    if (compressedSize >= originalSize && originalBlob) {
      compressedBlob = originalBlob;
      compressedSize = originalSize;
    }

    const actualMime = compressedBlob?.type && VALID_MIMES.includes(compressedBlob.type)
      ? compressedBlob.type
      : targetMime;
    let outputFormatName = actualMime.split('/')[1].toUpperCase();
    if (outputFormatName === 'JPEG') outputFormatName = 'JPG';

    const savedBytes = Math.max(0, originalSize - compressedSize);
    const savedPercent = originalSize > 0 ? Math.max(0, Math.round((savedBytes / originalSize) * 100)) : 0;

    return {
      compressedBlob,
      compressedSize,
      savedBytes,
      savedPercent,
      width: canvasWidth,
      height: canvasHeight,
      qualityUsed: Math.round(quality * 100),
      outputFormat: outputFormatName,
      status: 'success',
    };
  } finally {
    releaseCanvas(canvas);
  }
}
