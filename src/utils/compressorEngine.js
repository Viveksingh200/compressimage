/**
 * High-precision client-side image compression engine.
 * Runs off the main UI thread using a Web Worker + OffscreenCanvas when supported,
 * with a seamless main-thread HTML5 Canvas fallback.
 */
import { compressWithAdapter, probeWithAdapter } from './compressorCore.js';

let workerInstance = null;
let workerSupported = null;
let nextRequestId = 1;
const pendingRequests = new Map();

function canUseWorker() {
  if (workerSupported !== null) return workerSupported;
  workerSupported =
    typeof window !== 'undefined' &&
    typeof Worker !== 'undefined' &&
    typeof OffscreenCanvas !== 'undefined' &&
    typeof createImageBitmap === 'function';
  return workerSupported;
}

function getWorker() {
  if (!canUseWorker()) return null;
  if (workerInstance) return workerInstance;

  try {
    workerInstance = new Worker(new URL('./compressionWorker.js', import.meta.url), {
      type: 'module',
    });

    workerInstance.onmessage = (event) => {
      const { id, ok, result, error } = event.data || {};
      const pending = pendingRequests.get(id);
      if (!pending) return;
      pendingRequests.delete(id);
      if (ok) {
        pending.resolve(result);
      } else {
        pending.reject(new Error(error || 'Worker error'));
      }
    };

    workerInstance.onerror = (err) => {
      console.warn('Compression worker unavailable, falling back to main thread:', err?.message);
      workerSupported = false;
      for (const [, pending] of pendingRequests) {
        pending.reject(new Error('Worker failed'));
      }
      pendingRequests.clear();
      try {
        workerInstance?.terminate();
      } catch (_) {}
      workerInstance = null;
    };

    return workerInstance;
  } catch (err) {
    workerSupported = false;
    return null;
  }
}

function runWorkerTask(task, payload) {
  const worker = getWorker();
  if (!worker) return Promise.reject(new Error('Worker unavailable'));

  const id = nextRequestId++;
  return new Promise((resolve, reject) => {
    pendingRequests.set(id, { resolve, reject });
    worker.postMessage({ id, task, payload });
  });
}

function createDomCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

async function domCanvasToBlob(canvas, type, quality) {
  if (type === 'image/avif') {
    const { encodeCanvasToAvif } = await import('./avifEncoder.js');
    return await encodeCanvasToAvif(canvas, quality);
  }
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), type, quality);
    } catch (_) {
      resolve(null);
    }
  });
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

async function getSourceBlob(imageItem) {
  if (imageItem.file instanceof Blob) {
    return imageItem.file;
  }
  if (imageItem.previewUrl) {
    const res = await fetch(imageItem.previewUrl);
    return await res.blob();
  }
  throw new Error('No source blob available for image compression');
}

/**
 * Compress a single image off the main thread when possible.
 */
export async function compressSingleImage(imageItem, options = {}) {
  const { createObjectUrl = true } = options;

  if (!imageItem || (!imageItem.file && !imageItem.previewUrl)) {
    throw new Error('Invalid imageItem provided to compressSingleImage');
  }

  let result = null;

  if (canUseWorker()) {
    try {
      const blob = await getSourceBlob(imageItem);
      result = await runWorkerTask('compress', {
        blob,
        originalType: imageItem.type || blob.type || 'image/jpeg',
        originalSize: imageItem.originalSize || blob.size,
        options,
      });
    } catch (err) {
      // Fallback transparently to main thread
      result = null;
    }
  }

  if (!result) {
    const srcUrl = imageItem.previewUrl || (imageItem.file ? URL.createObjectURL(imageItem.file) : '');
    const createdTempUrl = !imageItem.previewUrl && !!srcUrl;
    try {
      const img = await loadImage(srcUrl);
      result = await compressWithAdapter({
        source: img,
        srcWidth: img.naturalWidth || img.width,
        srcHeight: img.naturalHeight || img.height,
        originalType: imageItem.type || 'image/jpeg',
        originalSize: imageItem.originalSize,
        originalBlob: imageItem.file || null,
        options,
        createCanvas: createDomCanvas,
        toBlob: domCanvasToBlob,
      });
    } finally {
      if (createdTempUrl) {
        URL.revokeObjectURL(srcUrl);
      }
    }
  }

  const compressedUrl =
    createObjectUrl && result.compressedBlob
      ? URL.createObjectURL(result.compressedBlob)
      : imageItem.previewUrl || '';

  return {
    ...imageItem,
    ...result,
    compressedUrl,
    status: 'success',
  };
}

async function runProbeOnMainThread(payload) {
  const srcUrl = payload.blob ? URL.createObjectURL(payload.blob) : '';
  if (!srcUrl) return null;
  try {
    const img = await loadImage(srcUrl);
    return await probeWithAdapter({
      source: img,
      srcWidth: img.naturalWidth || img.width,
      srcHeight: img.naturalHeight || img.height,
      originalType: payload.originalType,
      originalSize: payload.originalSize,
      originalBlob: payload.blob,
      options: payload.options,
      createCanvas: createDomCanvas,
      toBlob: domCanvasToBlob,
    });
  } catch (err) {
    console.warn('Main-thread probe failed:', err?.message || err);
    return null;
  } finally {
    URL.revokeObjectURL(srcUrl);
  }
}

let probeInFlight = false;
let latestQueuedProbe = null;

function flushNextProbe() {
  if (probeInFlight || !latestQueuedProbe) return;
  const { payload, resolve } = latestQueuedProbe;
  latestQueuedProbe = null;
  probeInFlight = true;

  const taskPromise = canUseWorker()
    ? runWorkerTask('probe', payload).catch((err) => {
        console.warn('Worker probe failed, falling back to main thread:', err?.message || err);
        return runProbeOnMainThread(payload);
      })
    : runProbeOnMainThread(payload);

  taskPromise
    .then((result) => resolve(result))
    .catch(() => resolve(null))
    .finally(() => {
      probeInFlight = false;
      flushNextProbe();
    });
}

/**
 * Accurate size probe running off-thread in the Web Worker (with main-thread fallback).
 * Coalesces rapid slider drags so only the latest position executes once the encoder is free.
 */
export function probeImageSize(imageItem, options = {}) {
  if (!imageItem || !imageItem.file) return Promise.resolve(null);

  const payload = {
    blob: imageItem.file,
    originalType: imageItem.type || imageItem.file.type || 'image/jpeg',
    originalSize: imageItem.originalSize || imageItem.file.size,
    options,
  };

  return new Promise((resolve) => {
    // If an older probe is still waiting in the slot, drop it immediately
    if (latestQueuedProbe) {
      latestQueuedProbe.resolve(null);
    }
    latestQueuedProbe = { payload, resolve };
    flushNextProbe();
  });
}

/**
 * Optimize a standalone Blob (used by the ZIP compressor engine).
 */
export async function optimizeBlobOffThread(blob, options = {}) {
  if (!blob) return { blob, changed: false };

  const formatOpt =
    options.format === 'webp'
      ? 'image/webp'
      : options.format === 'jpeg' || options.format === 'jpg'
      ? 'image/jpeg'
      : 'original';

  const engineOptions = {
    quality: options.quality ?? 0.8,
    format: formatOpt,
    scalePercent: options.scalePercent ?? 100,
    createObjectUrl: false,
  };

  try {
    if (canUseWorker()) {
      const result = await runWorkerTask('compress', {
        blob,
        originalType: blob.type || 'image/jpeg',
        originalSize: blob.size,
        options: engineOptions,
      });
      if (result?.compressedBlob && result.compressedBlob.size < blob.size) {
        return {
          blob: result.compressedBlob,
          mimeType: result.compressedBlob.type || formatOpt,
          changed: true,
        };
      }
      return { blob, changed: false };
    }
  } catch (_) {
    // Fall through to main-thread fallback
  }

  const tempUrl = URL.createObjectURL(blob);
  try {
    const img = await loadImage(tempUrl);
    const result = await compressWithAdapter({
      source: img,
      srcWidth: img.naturalWidth || img.width,
      srcHeight: img.naturalHeight || img.height,
      originalType: blob.type || 'image/jpeg',
      originalSize: blob.size,
      originalBlob: blob,
      options: engineOptions,
      createCanvas: createDomCanvas,
      toBlob: domCanvasToBlob,
    });
    if (result?.compressedBlob && result.compressedBlob.size < blob.size) {
      return {
        blob: result.compressedBlob,
        mimeType: result.compressedBlob.type || formatOpt,
        changed: true,
      };
    }
    return { blob, changed: false };
  } catch (_) {
    return { blob, changed: false };
  } finally {
    URL.revokeObjectURL(tempUrl);
  }
}

/**
 * Create a lightweight thumbnail Blob URL off the main thread for FileCard previews.
 */
export async function generateThumbnailUrl(file, maxSize = 128) {
  if (!file || !canUseWorker()) return null;
  try {
    const thumbBlob = await runWorkerTask('thumbnail', {
      blob: file,
      originalType: file.type || 'image/jpeg',
      originalSize: file.size,
      options: { maxSize },
    });
    if (thumbBlob) {
      return URL.createObjectURL(thumbBlob);
    }
  } catch (_) {
    // Silently fall back to previewUrl
  }
  return null;
}
