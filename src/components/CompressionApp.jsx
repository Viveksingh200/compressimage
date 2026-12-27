import React, { useState, useRef, useEffect } from 'react';
import { Upload, FolderArchive, RefreshCw, Download, Zap, Settings2, Trash2, CheckCircle2, Loader2 } from 'lucide-react';
import confetti from 'canvas-confetti';
import FileCard from './FileCard';
import { compressSingleImage, generateThumbnailUrl } from '../utils/compressorEngine';
import { processInputFiles, formatBytes } from '../utils/fileHandler';
import { downloadAllAsZip } from '../utils/zipGenerator';

export default function CompressionApp({ initialPreset = 'custom', initialFormat = 'original' }) {
  const [files, setFiles] = useState([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  // Exact Custom Quality -> target file-size ratio mapping:
  //   80% quality  => exactly 50% (half) of the original image size
  //   5%  -> 80%   => scales linearly from ~3.1% -> 50%  ((q / 80) * 0.50)
  //   80% -> 95%   => scales linearly from 50%   -> 95%  (0.50 + ((q - 80) / 15) * 0.45)
  const getQualityTargetRatio = (qPercent) => {
    const q = Math.max(5, Math.min(95, Number(qPercent) || 80));
    if (q <= 80) {
      return (q / 80) * 0.50;
    }
    return 0.50 + ((q - 80) / 15) * 0.45;
  };

  const getQualityTargetBytes = (originalSize, qPercent) => {
    if (!originalSize || originalSize <= 0) return 0;
    return Math.min(originalSize, Math.max(1024, Math.round(originalSize * getQualityTargetRatio(qPercent))));
  };

  // Helper to parse initial preset
  const parseInitialPreset = (preset) => {
    if (!preset) return { mode: 'quality', kb: 200 };
    const p = String(preset).toLowerCase().trim();
    if (p === 'custom' || p === 'quality') {
      return { mode: 'quality', kb: 200 };
    }
    if (p.includes('mb')) {
      const num = parseFloat(p);
      return { mode: 'targetSize', kb: Math.round(num * 1024) };
    }
    if (p.includes('kb')) {
      const num = parseInt(p, 10);
      return { mode: 'targetSize', kb: num || 200 };
    }
    const parsedNum = parseInt(p, 10);
    if (!isNaN(parsedNum)) {
      return { mode: 'targetSize', kb: parsedNum };
    }
    return { mode: 'quality', kb: 200 };
  };

  const initialParsed = parseInitialPreset(initialPreset);

  // Compression Controls
  const [quality, setQuality] = useState(80);
  const [format, setFormat] = useState(initialFormat || 'original');
  const [scalePercent, setScalePercent] = useState(100);
  const [mode, setMode] = useState(initialParsed.mode);
  const [presetKb, setPresetKb] = useState(initialParsed.kb);

  // Preset definitions
  const allPresets = [
    { label: '50 KB', value: 50 },
    { label: '100 KB', value: 100 },
    { label: '200 KB', value: 200 },
    { label: '500 KB', value: 500 },
    { label: '1 MB', value: 1024 },
    { label: '2 MB', value: 2048 },
  ];

  // If original size of image is less than a preset button, remove that button
  const maxOriginalSize = files.length > 0 ? Math.max(...files.map(f => f.originalSize || 0)) : Infinity;
  const visiblePresets = allPresets.filter(p => files.length === 0 || maxOriginalSize >= (p.value * 1024));

  // Auto-switch away from presets that are larger than the uploaded image
  useEffect(() => {
    if (files.length > 0 && mode === 'targetSize') {
      const maxOriginal = Math.max(...files.map(f => f.originalSize || 0));
      const available = allPresets.filter(p => maxOriginal >= (p.value * 1024));
      if (available.length > 0 && !available.some(p => p.value === presetKb)) {
        setPresetKb(available[available.length - 1].value);
      } else if (available.length === 0) {
        setMode('quality');
      }
    }
  }, [files, mode, presetKb]);

  const fileInputRef = useRef(null);
  const zipInputRef = useRef(null);
  const uploadedSectionRef = useRef(null);
  const prevFilesLength = useRef(files.length);
  const isCancelledRef = useRef(false);
  const filesRef = useRef(files);

  useEffect(() => {
    filesRef.current = files;
  }, [files]);

  const revokeItemUrls = (item, includePreview = true) => {
    if (!item) return;
    if (item.compressedUrl && item.compressedUrl !== item.previewUrl) {
      try { URL.revokeObjectURL(item.compressedUrl); } catch (_) {}
    }
    if (includePreview) {
      if (item.previewUrl) {
        try { URL.revokeObjectURL(item.previewUrl); } catch (_) {}
      }
      if (item.thumbnailUrl) {
        try { URL.revokeObjectURL(item.thumbnailUrl); } catch (_) {}
      }
    }
  };

  // Cleanup all object URLs when component unmounts
  useEffect(() => {
    return () => {
      filesRef.current.forEach((f) => revokeItemUrls(f, true));
    };
  }, []);

  useEffect(() => {
    if (files.length > 0 && prevFilesLength.current === 0) {
      setTimeout(() => {
        uploadedSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 100);
    }
    prevFilesLength.current = files.length;
  }, [files.length]);

  // Drag & Drop Handlers
  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await processFiles(Array.from(e.dataTransfer.files));
    }
  };

  const handleFileSelect = async (e) => {
    if (e.target.files && e.target.files.length > 0) {
      const selectedFiles = Array.from(e.target.files);
      e.target.value = '';
      await processFiles(selectedFiles);
    }
  };

  const processFiles = async (fileList) => {
    setIsUploading(true);
    try {
      const parsedItems = await processInputFiles(fileList);
      setFiles((prev) => [...prev, ...parsedItems]);
    } catch (err) {
      console.error("Error processing files:", err);
    } finally {
      setIsUploading(false);
    }
  };

  // Generate lightweight 128px thumbnails when idle so FileCard doesn't decode full-res bitmaps.
  const missingThumbCount = files.filter((f) => f.file && !f.thumbnailUrl).length;
  useEffect(() => {
    if (missingThumbCount === 0 || isProcessing) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      const targets = filesRef.current.filter((f) => f.file && !f.thumbnailUrl);
      for (const item of targets) {
        if (cancelled) return;
        const thumbUrl = await generateThumbnailUrl(item.file, 128);
        if (!thumbUrl) continue;
        if (cancelled || !filesRef.current.some((f) => f.id === item.id)) {
          URL.revokeObjectURL(thumbUrl);
          continue;
        }
        setFiles((prev) =>
          prev.map((f) => (f.id === item.id ? { ...f, thumbnailUrl: thumbUrl } : f))
        );
      }
    }, 150);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [missingThumbCount, isProcessing]);

  // Run Compression for all pending files (runs off main thread via Web Worker when supported)
  const runCompression = async () => {
    if (files.length === 0 || isProcessing) return;

    isCancelledRef.current = false;
    setIsProcessing(true);
    setProgress(0);

    const snapshot = [...filesRef.current];

    for (let i = 0; i < snapshot.length; i++) {
      if (isCancelledRef.current) {
        setIsProcessing(false);
        return;
      }

      const current = snapshot[i];
      setFiles((prev) =>
        prev.map((f) => (f.id === current.id ? { ...f, status: 'processing' } : f))
      );

      try {
        // Per-image overrides take priority when more than 1 image is uploaded
        const fileQuality = current.customQuality ?? quality;
        const fileScale = current.customScalePercent ?? scalePercent;
        const usePerFileQuality = current.customQuality != null;
        // In targetSize mode use presetKb (unless overridden); in Custom Quality mode derive
        // exact target KB from the quality slider (where 80% = exactly 50% / half of original size).
        const targetKbForFile =
          !usePerFileQuality && mode === 'targetSize'
            ? presetKb
            : getQualityTargetBytes(current.originalSize || 0, fileQuality) / 1024;

        const compressedResult = await compressSingleImage(current, {
          targetSizeKB: targetKbForFile,
          quality: fileQuality / 100,
          format,
          scalePercent: fileScale,
        });

        if (isCancelledRef.current) {
          revokeItemUrls({ compressedUrl: compressedResult.compressedUrl, previewUrl: current.previewUrl }, false);
          setIsProcessing(false);
          return;
        }

        // Revoke any previous compressed URL outside the updater (safe under React StrictMode)
        const prevItem = filesRef.current.find((f) => f.id === current.id);
        if (prevItem) revokeItemUrls(prevItem, false);

        setFiles((prev) =>
          prev.map((f) => {
            if (f.id !== current.id) return f;
            return {
              ...f,
              ...compressedResult,
              thumbnailUrl: f.thumbnailUrl || compressedResult.thumbnailUrl,
              status: 'success',
            };
          })
        );
      } catch (err) {
        if (isCancelledRef.current) {
          setIsProcessing(false);
          return;
        }
        console.error("Compression error for file:", current.name, err);
        setFiles((prev) =>
          prev.map((f) => (f.id === current.id ? { ...f, status: 'error' } : f))
        );
      }

      const percent = Math.round(((i + 1) / snapshot.length) * 100);
      setProgress(percent);
    }

    if (!isCancelledRef.current) {
      setIsProcessing(false);

      // Trigger celebratory confetti if any file was compressed successfully
      try {
        confetti({
          particleCount: 50,
          spread: 60,
          origin: { y: 0.7 }
        });
      } catch (e) {}
    }
  };

  const removeFile = (id) => {
    setFiles((prev) => {
      const target = prev.find((f) => f.id === id);
      if (target) revokeItemUrls(target, true);
      return prev.filter((f) => f.id !== id);
    });
  };

  const clearAll = () => {
    isCancelledRef.current = true;
    setIsProcessing(false);
    setFiles((prev) => {
      prev.forEach((f) => revokeItemUrls(f, true));
      return [];
    });
    setProgress(0);
  };

  const updateFileSettings = (id, patch) => {
    const target = filesRef.current.find((f) => f.id === id);
    if (target && target.status === 'success') {
      revokeItemUrls(target, false);
    }
    setProgress(0);
    setFiles((prev) =>
      prev.map((f) => {
        if (f.id !== id) return f;
        const updated = { ...f, ...patch };
        if (f.status === 'success') {
          return {
            ...updated,
            status: 'pending',
            compressedBlob: null,
            compressedSize: null,
            compressedUrl: null,
          };
        }
        return updated;
      })
    );
  };

  const resetFileSettings = (id) => {
    updateFileSettings(id, { customQuality: null, customScalePercent: null });
  };

  // Compute exact Expected Output Size (0ms live!) for loaded files:
  // - per-image customQuality override (when set via card dropdown)
  // - targetSize mode: capped at presetKb
  // - quality mode: 80% quality = exactly 50% (half) of original image size, scaling smoothly across 5%–95%
  const calculateEstimate = (file) => {
    if (!file) {
      return { estBytes: 0, estText: '0 KB', estSavedText: '0 KB (0% saved)', hasMeasurement: true, isExact: true };
    }
    const fileOriginalSize = file.originalSize || 0;

    if (file.status === 'success' && file.compressedSize) {
      const saved = Math.max(0, fileOriginalSize - file.compressedSize);
      const percent = fileOriginalSize > 0 ? Math.round((saved / fileOriginalSize) * 100) : 0;
      return {
        estBytes: file.compressedSize,
        estText: formatBytes(file.compressedSize),
        estSavedText: `${formatBytes(saved)} (${percent}% saved)`,
        hasMeasurement: true,
        isExact: true,
      };
    }

    const usePerFileQuality = file.customQuality != null;
    const estBytes =
      !usePerFileQuality && mode === 'targetSize'
        ? Math.min(fileOriginalSize, presetKb * 1024)
        : getQualityTargetBytes(fileOriginalSize, usePerFileQuality ? file.customQuality : quality);
    const estSaved = Math.max(0, fileOriginalSize - estBytes);
    const estPercent = fileOriginalSize > 0 ? Math.round((estSaved / fileOriginalSize) * 100) : 0;
    return {
      estBytes,
      estText: formatBytes(estBytes),
      estSavedText: `${formatBytes(estSaved)} (${estPercent}% saved)`,
      hasMeasurement: true,
      isExact: true,
    };
  };

  const hasSuccessFiles = files.some(f => f.status === 'success');
  const successCount = files.filter((f) => f.status === 'success').length;

  // Overall Stats (use live target size for still-pending files during batch compression)
  const totalOriginalSize = files.reduce((acc, f) => acc + (f.originalSize || 0), 0);
  const fileEstimates = files.map((f) => calculateEstimate(f));

  const totalEstimatedOutputBytes = fileEstimates.reduce((acc, e) => acc + e.estBytes, 0);
  const totalEstimatedSavedBytes = Math.max(0, totalOriginalSize - totalEstimatedOutputBytes);
  const totalEstimatedSavedPercent = totalOriginalSize > 0
    ? Math.round((totalEstimatedSavedBytes / totalOriginalSize) * 100)
    : 0;

  const totalCompressedSize = files.reduce((acc, f, idx) => {
    if (f.status === 'success' && f.compressedSize) return acc + f.compressedSize;
    return acc + fileEstimates[idx].estBytes;
  }, 0);
  const totalSavedBytes = Math.max(0, totalOriginalSize - totalCompressedSize);
  const totalSavedPercent = totalOriginalSize > 0
    ? Math.round((totalSavedBytes / totalOriginalSize) * 100)
    : 0;

  // Helper to update settings instantaneously
  const handleSettingChange = (changeFn) => {
    changeFn();
    setProgress(0);
    setFiles((prev) => {
      if (!prev.some((f) => f.status === 'success')) return prev;
      return prev.map((f) => {
        revokeItemUrls(f, false);
        return {
          ...f,
          status: 'pending',
          compressedBlob: null,
          compressedSize: null,
          compressedUrl: null,
        };
      });
    });
  };

  return (
    <div className="w-full max-w-5xl mx-auto flex flex-col gap-4 md:gap-6">
      
      {/* Upload Dropzone */}
      <label 
        htmlFor="file-upload-input"
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`relative block border-2 border-dashed rounded-2xl p-5 sm:p-12 text-center cursor-pointer transition-all duration-200 bg-white dark:bg-[#131b2e] ${
          isDragging 
            ? 'border-brand-600 bg-brand-50/50 dark:bg-brand-950/30 shadow-md scale-[1.005]' 
            : 'border-surface-200 dark:border-surface-700/80 hover:border-brand-500/50 dark:hover:border-brand-400/50 hover:bg-surface-50/50 dark:hover:bg-[#162038] shadow-subtle'
        }`}
      >
        <input 
          ref={fileInputRef}
          type="file" 
          multiple 
          accept="image/*,.zip,application/zip,application/x-zip-compressed" 
          onChange={handleFileSelect} 
          className="sr-only" 
          id="file-upload-input"
          tabIndex={-1}
        />
        <input 
          ref={zipInputRef}
          type="file" 
          accept=".zip,application/zip,application/x-zip-compressed" 
          onChange={handleFileSelect} 
          className="sr-only" 
          id="zip-upload-input"
          tabIndex={-1}
        />

        <div className="flex flex-col items-center justify-center gap-4 max-w-lg mx-auto">
          <div className="w-16 h-16 rounded-2xl bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-400 border border-brand-100 dark:border-brand-900/60 flex items-center justify-center shadow-subtle">
            <Upload className="w-8 h-8" />
          </div>

          <div>
            <h3 className="text-xl sm:text-2xl font-bold text-surface-900 dark:text-white tracking-tight">
              Drop your images or ZIP file here
            </h3>
            <p className="text-sm sm:text-base text-surface-500 dark:text-surface-400 mt-1.5 font-medium">
              Supports JPG, PNG, WebP, AVIF & ZIP archives. 100% private in browser.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 sm:gap-3 pt-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                fileInputRef.current?.click();
              }}
              className="w-full sm:w-auto px-5 py-3 sm:py-2.5 bg-brand-600 text-white font-semibold text-sm rounded-xl shadow-subtle hover:bg-brand-700 transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              Browse Files
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                zipInputRef.current ? zipInputRef.current.click() : fileInputRef.current?.click();
              }}
              className="w-full sm:w-auto px-5 py-3 sm:py-2.5 bg-surface-100 dark:bg-surface-800 text-surface-700 dark:text-surface-200 font-semibold text-sm rounded-xl border border-surface-200 dark:border-surface-700 hover:bg-surface-200 dark:hover:bg-surface-700 transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <FolderArchive className="w-4 h-4 text-surface-500 dark:text-surface-400" />
              Upload ZIP
            </button>
          </div>
        </div>

        {/* Loader Overlay when processing uploaded/unzipped files */}
        {isUploading && (
          <div className="absolute inset-0 bg-white/90 dark:bg-[#131b2e]/90 backdrop-blur-xs rounded-2xl flex flex-col items-center justify-center gap-3 z-30 animate-fade-in pointer-events-auto">
            <div className="w-12 h-12 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-brand-600 dark:text-brand-400" />
            </div>
            <div className="text-center">
              <h4 className="font-semibold text-sm sm:text-base text-surface-900 dark:text-white">Processing & Extracting Files...</h4>
              <p className="text-xs sm:text-sm text-surface-500 dark:text-surface-400 mt-1">Reading images from upload package</p>
            </div>
          </div>
        )}
      </label>

      {/* Uploaded Section: Appears once files are uploaded */}
      {files.length > 0 && (
        <div ref={uploadedSectionRef} className="flex flex-col gap-4 md:gap-6 animate-fade-in">
          
          {/* Compression Control Panel */}
          <div className="bg-white dark:bg-[#131b2e] border border-surface-200 dark:border-surface-800 rounded-2xl p-4 sm:p-8 shadow-subtle flex flex-col gap-2 sm:gap-6 transition-colors">
            
            {/* Preset Selector Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-surface-100 dark:border-surface-800/80">
              <div className="flex items-center gap-2.5">
                <Settings2 className="w-5 h-5 text-brand-600 dark:text-brand-400" />
                <h4 className="font-bold text-base text-surface-900 dark:text-white">Compression Presets</h4>
              </div>

              {/* Preset Buttons: size presets on one line on mobile, Custom Quality on next line */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
                <div className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 sm:gap-2 overflow-x-auto sm:overflow-visible no-scrollbar -mx-1 px-1 py-0.5 sm:mx-0 sm:px-0 sm:py-0">
                  {visiblePresets.map((p) => (
                    <button
                      key={p.label}
                      suppressHydrationWarning
                      onClick={() => handleSettingChange(() => { setMode('targetSize'); setPresetKb(p.value); })}
                      className={`flex-shrink-0 whitespace-nowrap px-2.5 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                        mode === 'targetSize' && presetKb === p.value
                          ? 'bg-brand-600 text-white shadow-subtle'
                          : 'bg-surface-100 dark:bg-surface-800 text-surface-700 dark:text-surface-300 border border-surface-200 dark:border-surface-700 hover:bg-surface-200 dark:hover:bg-surface-700'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <button
                  suppressHydrationWarning
                  onClick={() => handleSettingChange(() => setMode('quality'))}
                  className={`w-full sm:w-auto flex-shrink-0 whitespace-nowrap px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                    mode === 'quality'
                      ? 'bg-brand-600 text-white shadow-subtle'
                      : 'bg-surface-100 dark:bg-surface-800 text-surface-700 dark:text-surface-300 border border-surface-200 dark:border-surface-700 hover:bg-surface-200 dark:hover:bg-surface-700'
                  }`}
                >
                  Custom Quality
                </button>
              </div>
            </div>

            {/* Dynamic Controls Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1 md:gap-5">
              
              {/* Target Size or Quality Setting */}
              {mode === 'targetSize' ? (
                <div className="flex flex-col gap-2">
                  <label className="text-xs sm:text-sm font-semibold text-surface-700 dark:text-surface-300 flex justify-between">
                    <span>Target File Size</span>
                    <span className="font-bold text-brand-600 dark:text-brand-400">{presetKb >= 1024 ? `${(presetKb / 1024).toFixed(1)} MB` : `${presetKb} KB`}</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min="10"
                      max="10000"
                      value={presetKb}
                      onChange={(e) => handleSettingChange(() => setPresetKb(Number(e.target.value)))}
                      className="w-full px-3.5 py-2.5 bg-surface-50 dark:bg-[#0e1626] border border-surface-200 dark:border-surface-700 rounded-xl text-base font-semibold text-surface-900 dark:text-white focus:outline-none focus:border-brand-600 focus:bg-white dark:focus:bg-[#0e1626] transition-colors"
                    />
                    <span className="text-xs sm:text-sm text-surface-500 dark:text-surface-400 font-semibold">KB</span>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-0 md:gap-2">
                  <label className="text-xs sm:text-sm font-semibold text-surface-700 dark:text-surface-300 flex justify-between">
                    <span>Compression Quality</span>
                    <span className="font-bold text-brand-600 dark:text-brand-400">{quality}%</span>
                  </label>
                  <input
                    type="range"
                    min="5"
                    max="95"
                    value={quality}
                    onChange={(e) => handleSettingChange(() => setQuality(Number(e.target.value)))}
                    className="w-full my-auto"
                  />
                </div>
              )}

              {/* Scale / Resize */}
              <div className="flex flex-col gap-0 md:gap-2">
                <label className="text-xs sm:text-sm font-semibold text-surface-700 dark:text-surface-300 flex justify-between">
                  <span>Resolution Scaling</span>
                  <span className="font-bold text-brand-600 dark:text-brand-400">{scalePercent}%</span>
                </label>
                <input
                  type="range"
                  min="20"
                  max="100"
                  step="5"
                  value={scalePercent}
                  onChange={(e) => handleSettingChange(() => setScalePercent(Number(e.target.value)))}
                  className="w-full my-auto"
                />
              </div>

              {/* Format Selector */}
              <div className="flex flex-col gap-1 md:gap-2">
                <label className="text-xs sm:text-sm font-semibold text-surface-700 dark:text-surface-300">Output Format</label>
                <select
                  value={format}
                  onChange={(e) => handleSettingChange(() => setFormat(e.target.value))}
                  className="w-full px-3.5 py-2.5 bg-surface-50 dark:bg-[#0e1626] border border-surface-200 dark:border-surface-700 rounded-xl text-xs sm:text-base font-semibold text-surface-900 dark:text-white focus:outline-none focus:border-brand-600 focus:bg-white dark:focus:bg-[#0e1626] transition-colors"
                >
                  <option value="original">Keep Original Format</option>
                  <option value="image/webp">WEBP (Highly Recommended)</option>
                  <option value="image/jpeg">JPG / JPEG</option>
                  <option value="image/png">PNG</option>
                  <option value="image/avif">AVIF</option>
                </select>
              </div>
            </div>

            {/* Summary Bar & Compress Trigger */}
            <div className="flex flex-wrap items-center justify-between gap-2 md:gap-4 pt-1 md:pt-3 border-t border-surface-100 dark:border-surface-800/80">
              <div className="flex flex-col gap-1">
                {hasSuccessFiles ? (
                  <>
                    <p className="font-bold text-surface-900 dark:text-white text-xs sm:text-base">
                      Original Size: <span className="text-surface-600 dark:text-surface-400 font-semibold">{formatBytes(totalOriginalSize)}</span> → Output Size: <span className="text-brand-600 dark:text-brand-400 font-extrabold">{formatBytes(totalCompressedSize)}</span>
                    </p>
                    <p className="text-xs sm:text-sm text-surface-600 dark:text-surface-400">
                      Saved <strong className="text-success-600 dark:text-success font-bold">{formatBytes(totalSavedBytes)}</strong> ({totalSavedPercent}% smaller)
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-bold text-surface-900 dark:text-white text-xs sm:text-base flex flex-wrap items-center gap-1 md:gap-1.5">
                      <span>Original Size: <span className="text-surface-600 dark:text-surface-400 font-semibold">{formatBytes(totalOriginalSize)}</span> → Output:</span>
                      <span className="text-brand-600 dark:text-brand-400 font-extrabold tabular-nums">
                        {formatBytes(totalEstimatedOutputBytes)}
                      </span>
                    </p>
                    {/* <p className="text-xs sm:text-sm text-surface-600 dark:text-surface-400 tabular-nums">
                      You will save <strong className="text-success-600 dark:text-success font-bold">{formatBytes(totalEstimatedSavedBytes)}</strong> ({totalEstimatedSavedPercent}% smaller)
                    </p> */}
                  </>
                )}
                <p className="text-xs sm:text-sm text-surface-600 dark:text-surface-400 font-semibold mt-0.5">
                  Total Uploaded: <span className="font-bold text-surface-900 dark:text-white">{files.length} {files.length === 1 ? 'image' : 'images'}</span>
                </p>
              </div>

              <div className="flex items-center gap-2.5 sm:gap-3 w-full sm:w-auto">
                <button
                  onClick={clearAll}
                  className="px-3.5 sm:px-4 py-2.5 text-surface-600 dark:text-surface-400 hover:text-danger hover:bg-danger-50 dark:hover:bg-danger-950/40 rounded-xl font-semibold text-xs sm:text-sm transition-colors flex items-center justify-center gap-1.5 cursor-pointer flex-shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                  Clear All
                </button>

                <button
                  onClick={runCompression}
                  disabled={isProcessing}
                  className={`flex-1 sm:flex-none px-4 sm:px-6 py-2 rounded-xl font-bold text-xs sm:text-base text-white shadow-subtle flex items-center justify-center gap-1 sm:gap-2.5 transition-all ${
                    isProcessing
                      ? 'bg-surface-300 dark:bg-surface-700 cursor-not-allowed'
                      : 'bg-brand-600 hover:bg-brand-700 shadow-md hover:scale-[1.01]'
                  }`}
                >
                  {isProcessing ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Compressing...</span>
                    </>
                  ) : (
                    <>
                      <span>Compress Images</span>
                    </>
                  )}
                </button>
              </div>
            </div>

          </div>


          {/* Cards Stack List */}
          <div className="flex flex-col gap-2.5">
            {files.map((file, idx) => {
              const estimate = fileEstimates[idx] || calculateEstimate(file);
              const fileWithEstimate = {
                ...file,
                estimatedOutputText: estimate.estText,
                estimatedSavedText: estimate.estSavedText,
                isCalculatingEstimate: mode === 'quality' && !estimate.hasMeasurement,
                isExactEstimate: estimate.isExact,
              };

              return (
                <FileCard 
                  key={file.id} 
                  item={fileWithEstimate} 
                  onRemove={removeFile}
                  showPerImageControls={files.length > 1}
                  globalQuality={quality}
                  globalScalePercent={scalePercent}
                  onUpdateSettings={updateFileSettings}
                  onResetSettings={resetFileSettings}
                />
              );
            })}
          </div>
             {/* Compressed Batch Result Banner: Visible as soon as compression starts, with button ready once all finish */}
          {successCount > 0 && (
            <div className="bg-success-50 dark:bg-emerald-950/30 border border-success/20 dark:border-emerald-800/40 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-fade-in transition-colors">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-success text-white flex items-center justify-center flex-shrink-0">
                  {isProcessing ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h4 className="font-semibold text-sm text-surface-900 dark:text-white">
                    {isProcessing 
                      ? `Compressing Files (${successCount}/${files.length} Completed)...`
                      : `Successfully Compressed ${successCount} File${successCount > 1 ? 's' : ''}!`
                    }
                  </h4>
                  <p className="text-xs text-surface-600 dark:text-surface-300 mt-0.5">
                    Original <span className="line-through">{formatBytes(totalOriginalSize)}</span> → Final Output <strong className="text-surface-900 dark:text-white font-bold">{formatBytes(totalCompressedSize)}</strong>
                  </p>
                </div>
              </div>

              {isProcessing ? (
                <button
                  disabled
                  className="w-full sm:w-auto px-4 py-2.5 bg-surface-200 dark:bg-surface-800 text-surface-500 dark:text-surface-400 rounded-lg font-semibold text-xs flex items-center justify-center gap-2 cursor-not-allowed opacity-80"
                >
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Preparing ZIP ({progress}%)...</span>
                </button>
              ) : (
                <button
                  onClick={() => downloadAllAsZip(files, 'compressed_images.zip')}
                  className="w-full sm:w-auto px-4 py-2.5 bg-surface-900 dark:bg-surface-100 hover:bg-surface-800 dark:hover:bg-white text-white dark:text-surface-900 rounded-lg font-semibold text-xs shadow-subtle flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Download All as ZIP</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

    </div>
  );
}
