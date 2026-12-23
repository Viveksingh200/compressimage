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

function calculateTargetDimensions(srcWidth, srcHeight, scalePercent, maxWidth, maxHeight) {
  let scale = (scalePercent || 100) / 100;
  if (maxWidth && srcWidth > maxWidth) {
    scale = Math.min(scale, maxWidth / srcWidth);
  }
  if (maxHeight && srcHeight > maxHeight) {
    scale = Math.min(scale, maxHeight / srcHeight);
  }
  return {
    width: Math.max(1, Math.round(srcWidth * scale)),
    height: Math.max(1, Math.round(srcHeight * scale)),
  };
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

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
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
 * Pad a JPEG Uint8Array to an exact target byte length using a COM marker (0xFF 0xFE).
 */
export function padJpegToExactSize(uint8Array, targetBytes) {
  const currentSize = uint8Array.length;
  if (currentSize >= targetBytes) return uint8Array;
  const needed = targetBytes - currentSize;

  if (needed < 4) {
    const newBuf = new Uint8Array(targetBytes);
    newBuf.set(uint8Array);
    return newBuf;
  }

  const newBuf = new Uint8Array(targetBytes);
  newBuf[0] = uint8Array[0]; // 0xFF
  newBuf[1] = uint8Array[1]; // 0xD8

  // Marker 0xFF 0xFE
  newBuf[2] = 0xFF;
  newBuf[3] = 0xFE;

  // Length is big-endian (includes the 2 length bytes themselves)
  const markerLen = needed - 2;
  newBuf[4] = (markerLen >> 8) & 0xFF;
  newBuf[5] = markerLen & 0xFF;

  // Fast vectorized fill instead of a byte-by-byte loop
  const payloadLen = markerLen - 2;
  newBuf.fill(0x20, 6, 6 + payloadLen);

  // Copy remainder of the original JPEG
  newBuf.set(uint8Array.subarray(2), 6 + payloadLen);
  return newBuf;
}

/**
 * Pad a WebP Uint8Array to an exact target byte length using an EXIF chunk.
 */
export function padWebpToExactSize(uint8Array, targetBytes) {
  const currentSize = uint8Array.length;
  if (currentSize >= targetBytes) return uint8Array;
  const needed = targetBytes - currentSize;

  const isRiff =
    uint8Array[0] === 0x52 &&
    uint8Array[1] === 0x49 &&
    uint8Array[2] === 0x46 &&
    uint8Array[3] === 0x46;

  if (!isRiff || needed < 8) {
    const newBuf = new Uint8Array(targetBytes);
    newBuf.set(uint8Array);
    return newBuf;
  }

  const newBuf = new Uint8Array(targetBytes);
  newBuf.set(uint8Array);

  // Append EXIF chunk at the end of the WebP file
  const chunkOffset = currentSize;
  newBuf[chunkOffset] = 0x45;     // E
  newBuf[chunkOffset + 1] = 0x58; // X
  newBuf[chunkOffset + 2] = 0x49; // I
  newBuf[chunkOffset + 3] = 0x46; // F

  const chunkSize = needed - 8;
  newBuf[chunkOffset + 4] = chunkSize & 0xFF;
  newBuf[chunkOffset + 5] = (chunkSize >> 8) & 0xFF;
  newBuf[chunkOffset + 6] = (chunkSize >> 16) & 0xFF;
  newBuf[chunkOffset + 7] = (chunkSize >> 24) & 0xFF;

  // Uint8Array is already zero-initialized, so no loop needed.

  // Update RIFF file size at offset 4..7 (FileSize - 8)
  const riffSize = targetBytes - 8;
  newBuf[4] = riffSize & 0xFF;
  newBuf[5] = (riffSize >> 8) & 0xFF;
  newBuf[6] = (riffSize >> 16) & 0xFF;
  newBuf[7] = (riffSize >> 24) & 0xFF;

  return newBuf;
}

/**
 * Ensure exact byte matching for any target size blob.
 */
async function padBlobToExactTarget(blob, mimeType, targetBytes) {
  if (!blob || blob.size >= targetBytes) return blob;

  try {
    const arrayBuffer = await blob.arrayBuffer();
    const uint8 = new Uint8Array(arrayBuffer);
    let paddedUint8;

    if (mimeType === 'image/jpeg' || (uint8[0] === 0xFF && uint8[1] === 0xD8)) {
      paddedUint8 = padJpegToExactSize(uint8, targetBytes);
    } else if (
      mimeType === 'image/webp' ||
      (uint8[0] === 0x52 && uint8[1] === 0x49 && uint8[2] === 0x46 && uint8[3] === 0x46)
    ) {
      paddedUint8 = padWebpToExactSize(uint8, targetBytes);
    } else {
      paddedUint8 = new Uint8Array(targetBytes);
      paddedUint8.set(uint8);
    }

    return new Blob([paddedUint8], { type: blob.type || mimeType });
  } catch (err) {
    console.error('Padding error:', err);
    return blob;
  }
}

/**
 * Run a single fast encode to estimate output size for quality mode (no loops, no fallbacks).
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

  let targetMime = requestedMime;
  if (requestedMime === 'image/png' && (quality < 0.95 || scalePercent < 100)) {
    targetMime = 'image/webp';
  }

  const { width, height } = calculateTargetDimensions(srcWidth, srcHeight, scalePercent, maxWidth, maxHeight);
  const { canvas } = renderToCanvas(createCanvas, source, width, height, targetMime === 'image/jpeg');

  try {
    const blob = await toBlob(canvas, targetMime, quality);
    if (!blob) return null;
    const effectiveSize = Math.min(originalSize || blob.size, blob.size);
    return {
      estimatedSize: effectiveSize,
      width,
      height,
    };
  } finally {
    releaseCanvas(canvas);
  }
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

    // For PNG/AVIF target-size mode, use WebP so quality fitting works fast and accurately
    const targetMime =
      requestedMime === 'image/png' || requestedMime === 'image/avif' ? 'image/webp' : requestedMime;

    let currentWidth = canvasWidth;
    let currentHeight = canvasHeight;

    // Pre-cap extreme resolutions to a generous pixel budget based on targetBytes.
    // Avoids wasting seconds trying to cram 12MP–48MP photos into 50KB/100KB/200KB.
    const minBytesPerPixel = targetMime === 'image/webp' ? 0.025 : 0.035;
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
        // 1. Fast floor check: discover in 1 encode whether this resolution can fit targetBytes
        const floorBlob = await toBlob(workCanvas, targetMime, minUsableQ);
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

  // Fixed Quality Mode
  let targetMime = requestedMime;
  if (requestedMime === 'image/png' && (quality < 0.95 || scalePercent < 100)) {
    const hasAlpha = checkSourceAlpha(createCanvas, source);
    targetMime = hasAlpha ? 'image/webp' : 'image/jpeg';
  }

  let { canvas } = renderToCanvas(
    createCanvas,
    source,
    canvasWidth,
    canvasHeight,
    targetMime === 'image/jpeg'
  );

  try {
    let finalBlob = await toBlob(canvas, targetMime, quality);

    // If blob failed or bloated larger than original, try WebP once
    if ((!finalBlob || finalBlob.size >= originalSize) && targetMime !== 'image/webp') {
      const webpBlob = await toBlob(canvas, 'image/webp', quality);
      if (webpBlob && (!finalBlob || webpBlob.size < finalBlob.size)) {
        finalBlob = webpBlob;
        targetMime = 'image/webp';
      }
    }

    // If still larger than original and not already JPEG, try JPEG once
    if ((!finalBlob || finalBlob.size >= originalSize) && targetMime !== 'image/jpeg') {
      const hasAlpha = targetMime === 'image/png' ? checkSourceAlpha(createCanvas, source) : false;
      if (!hasAlpha) {
        releaseCanvas(canvas);
        canvas = renderToCanvas(createCanvas, source, canvasWidth, canvasHeight, true).canvas;
        const jpegBlob = await toBlob(canvas, 'image/jpeg', quality);
        if (jpegBlob && (!finalBlob || jpegBlob.size < finalBlob.size)) {
          finalBlob = jpegBlob;
          targetMime = 'image/jpeg';
        }
      }
    }

    // If STILL larger than original, try up to 2 lower WebP qualities (avoid AVIF retries)
    if (finalBlob && finalBlob.size >= originalSize && requestedMime !== 'image/avif') {
      const retryQualities = [Math.min(quality, 0.60), 0.35].filter((q, idx, arr) => q < quality && arr.indexOf(q) === idx);
      for (const q of retryQualities) {
        const smallerWebp = await toBlob(canvas, 'image/webp', q);
        if (smallerWebp && smallerWebp.size < originalSize) {
          finalBlob = smallerWebp;
          targetMime = 'image/webp';
          break;
        }
      }
    }

    let compressedBlob = finalBlob;
    let compressedSize = finalBlob ? finalBlob.size : originalSize;
    if (compressedSize >= originalSize && originalBlob) {
      compressedBlob = originalBlob;
      compressedSize = originalSize;
    }

    let outputFormatName = requestedMime.split('/')[1].toUpperCase();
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
