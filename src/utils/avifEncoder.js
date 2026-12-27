/**
 * Lazy-loaded single-threaded WebAssembly AVIF encoder powered by @jsquash/avif.
 * Only fetched/instantiated when the user actually compresses to image/avif.
 * Single-threaded mode requires no SharedArrayBuffer / COOP / COEP headers.
 */

let encoderModulePromise = null;

async function getAvifModule() {
  if (!encoderModulePromise) {
    encoderModulePromise = (async () => {
      const [{ default: avifEncFactory }, { default: wasmUrl }, { defaultOptions }] =
        await Promise.all([
          import('@jsquash/avif/codec/enc/avif_enc.js'),
          import('@jsquash/avif/codec/enc/avif_enc.wasm?url'),
          import('@jsquash/avif/meta.js'),
        ]);

      const module = await avifEncFactory({
        noInitialRun: true,
        locateFile: () => wasmUrl,
      });

      return { module, defaultOptions };
    })();
  }
  return encoderModulePromise;
}

/**
 * Encode an OffscreenCanvas or HTMLCanvasElement to a real image/avif Blob.
 * @param {OffscreenCanvas | HTMLCanvasElement} canvas
 * @param {number} quality - 0.0 to 1.0
 * @returns {Promise<Blob | null>}
 */
export async function encodeCanvasToAvif(canvas, quality = 0.8) {
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const { module, defaultOptions } = await getAvifModule();

    const qPercent = Math.max(1, Math.min(100, Math.round((quality ?? 0.8) * 100)));
    const options = {
      ...defaultOptions,
      quality: qPercent,
      qualityAlpha: qPercent,
      // speed 8 gives a strong balance of fast browser encoding and compact AVIF size
      speed: 8,
      bitDepth: 8,
      lossless: qPercent >= 100,
    };

    const output = module.encode(
      new Uint8Array(imageData.data.buffer),
      imageData.width,
      imageData.height,
      options
    );
    if (!output) return null;

    return new Blob([output.buffer], { type: 'image/avif' });
  } catch (err) {
    console.warn('WASM AVIF encoding failed:', err?.message || err);
    return null;
  }
}
