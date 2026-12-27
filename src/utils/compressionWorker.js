import { compressWithAdapter, probeWithAdapter } from './compressorCore.js';

function createOffscreenCanvas(width, height) {
  return new OffscreenCanvas(width, height);
}

async function offscreenToBlob(canvas, type, quality) {
  if (type === 'image/avif') {
    const { encodeCanvasToAvif } = await import('./avifEncoder.js');
    return await encodeCanvasToAvif(canvas, quality);
  }
  try {
    return await canvas.convertToBlob({ type, quality });
  } catch (_) {
    return null;
  }
}

self.onmessage = async (event) => {
  const { id, task, payload } = event.data || {};
  let bitmap = null;

  try {
    const { blob, originalType, originalSize, options } = payload;
    bitmap = await createImageBitmap(blob);

    const commonArgs = {
      source: bitmap,
      srcWidth: bitmap.width,
      srcHeight: bitmap.height,
      originalType,
      originalSize,
      originalBlob: blob,
      options,
      createCanvas: createOffscreenCanvas,
      toBlob: offscreenToBlob,
    };

    if (task === 'probe') {
      const result = await probeWithAdapter(commonArgs);
      self.postMessage({ id, ok: true, result });
    } else if (task === 'thumbnail') {
      const maxSize = options?.maxSize || 128;
      const ratio = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
      const tw = Math.max(1, Math.round(bitmap.width * ratio));
      const th = Math.max(1, Math.round(bitmap.height * ratio));
      const canvas = createOffscreenCanvas(tw, th);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(bitmap, 0, 0, tw, th);
      const thumbBlob = await offscreenToBlob(canvas, 'image/webp', 0.72) || await offscreenToBlob(canvas, 'image/jpeg', 0.72);
      canvas.width = 0;
      canvas.height = 0;
      self.postMessage({ id, ok: true, result: thumbBlob });
    } else {
      const result = await compressWithAdapter(commonArgs);
      self.postMessage({ id, ok: true, result });
    }
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      error: err?.message || 'Worker compression failed',
    });
  } finally {
    if (bitmap && typeof bitmap.close === 'function') {
      try {
        bitmap.close();
      } catch (_) {}
    }
  }
};
