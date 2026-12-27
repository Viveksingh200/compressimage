import React, { useState } from 'react';
import { Download, Eye, Trash2, CheckCircle2, Loader2, FileArchive, Image as ImageIcon, SlidersHorizontal } from 'lucide-react';
import { formatBytes } from '../utils/fileHandler';
import BeforeAfterSlider from './BeforeAfterSlider';

export default function FileCard({
  item,
  onRemove,
  showPerImageControls = false,
  globalQuality = 80,
  globalScalePercent = 100,
  onUpdateSettings,
  onResetSettings,
}) {
  const [showComparison, setShowComparison] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const effectiveQuality = item.customQuality ?? globalQuality;
  const effectiveScale = item.customScalePercent ?? globalScalePercent;
  const hasCustomSettings = item.customQuality != null || item.customScalePercent != null;

  const handleSingleDownload = () => {
    if (!item.compressedBlob) return;
    
    let extension = item.outputFormat ? item.outputFormat.toLowerCase() : 'jpg';
    if (extension === 'jpeg') extension = 'jpg';
    
    let fileName = item.name;
    const parts = fileName.split('.');
    if (parts.length > 1) {
      parts.pop();
      fileName = `${parts.join('.')}.${extension}`;
    } else {
      fileName = `${fileName}.${extension}`;
    }

    const url = URL.createObjectURL(item.compressedBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `compressed_${fileName}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  return (
    <>
      <div className="bg-white dark:bg-[#131b2e] border border-surface-200 dark:border-surface-800 rounded-xl p-3.5 sm:p-4 flex flex-col gap-3 transition-all hover:border-surface-300 dark:hover:border-surface-700 shadow-subtle animate-fade-in">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        
        {/* Left: Thumbnail & Info */}
        <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
          <div 
            onClick={() => item.status === 'success' && setShowComparison(true)}
            className={`relative w-12 h-12 sm:w-14 sm:h-14 rounded-lg border border-surface-200 dark:border-surface-700 bg-surface-50 dark:bg-surface-800 overflow-hidden flex-shrink-0 flex items-center justify-center ${
              item.status === 'success' ? 'cursor-pointer group hover:ring-2 hover:ring-brand-500' : ''
            }`}
            title={item.status === 'success' ? 'Click to preview quality & compare' : ''}
          >
            {item.previewUrl ? (
              <img 
                src={item.thumbnailUrl || item.compressedUrl || item.previewUrl} 
                alt={item.name} 
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover"
              />
            ) : (
              <ImageIcon className="w-5 h-5 sm:w-6 sm:h-6 text-surface-400" />
            )}
            {item.status === 'success' && (
              <div className="absolute inset-0 bg-surface-900/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                <Eye className="w-4 h-4 text-white" />
              </div>
            )}
            {item.isFromZip && (
              <span className="absolute top-1 left-1 bg-surface-900 text-white p-0.5 rounded text-[10px]" title={`From ZIP: ${item.zipName}`}>
                <FileArchive className="w-3 h-3" />
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <h4 className="font-semibold text-sm sm:text-base text-surface-900 dark:text-white truncate min-w-0" title={item.name}>
                {item.name}
              </h4>
              {item.outputFormat && (
                <span className="flex-shrink-0 bg-surface-100 dark:bg-surface-800 text-surface-700 dark:text-surface-300 text-[10px] sm:text-xs uppercase font-bold px-1.5 sm:px-2 py-0.5 rounded border border-surface-200 dark:border-surface-700">
                  {item.outputFormat}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-xs sm:text-sm text-surface-500 dark:text-surface-400">
              <span>Original: <strong className="text-surface-700 dark:text-surface-300 font-semibold">{formatBytes(item.originalSize)}</strong></span>
              {item.width && item.height && (
                <>
                  <span className="hidden sm:inline">•</span>
                  <span className="font-medium">{item.width}×{item.height}px</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Middle & Right: Compression Result Status + Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-end gap-3 sm:gap-5 border-t sm:border-t-0 pt-3 sm:pt-0 border-surface-100 dark:border-surface-800">
          
          {item.status === 'processing' && (
            <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-brand-600 dark:text-brand-400">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Compressing...</span>
            </div>
          )}

          {item.status === 'success' && (
            <div className="flex flex-col items-start sm:items-end">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-normal text-surface-900 dark:text-white tabular-nums">
                 Output : {formatBytes(item.compressedSize)}
                </span>
                {/* <span className="bg-success-50 dark:bg-emerald-950/40 text-success-600 dark:text-success border border-success/20 dark:border-emerald-800/40 text-xs font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1 whitespace-nowrap">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {item.savedPercent}% saved
                </span> */}
              </div>
              {/* <span className="text-xs text-surface-500 dark:text-surface-400 mt-0.5 font-medium tabular-nums">
                Saved {formatBytes(item.savedBytes)} (Quality: {item.qualityUsed}%)
              </span> */}
            </div>
          )}

          {item.status === 'pending' && (
            <div className="flex flex-col items-start sm:items-end">
              {item.isCalculatingEstimate ? (
                <>
                  <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-brand-600 dark:text-brand-400 bg-brand-50 dark:bg-brand-950/40 px-3 py-1 rounded-lg border border-brand-100 dark:border-brand-900/60">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Calculating...</span>
                  </div>
                  <span className="text-xs text-surface-500 dark:text-surface-400 mt-0.5 font-medium">
                    Measuring output size
                  </span>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-brand-600 dark:text-brand-400 bg-brand-50 dark:bg-brand-950/40 px-3 py-1 rounded-lg border border-brand-100 dark:border-brand-900/60 tabular-nums">
                    <span>Target: {item.isExactEstimate ? '' : '~'}{item.estimatedOutputText}</span>
                  </div>
                  <span className="text-xs text-surface-500 dark:text-surface-400 mt-0.5 font-medium tabular-nums">
                    Est. saved: {item.isExactEstimate ? '' : '~'}{item.estimatedSavedText}
                  </span>
                </>
              )}
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex items-center gap-2 w-full sm:w-auto">
            {item.status === 'success' && (
              <>
                <button
                  onClick={() => setShowComparison(true)}
                  className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 bg-surface-100 dark:bg-surface-800 hover:bg-surface-200 dark:hover:bg-surface-700 text-surface-800 dark:text-surface-200 rounded-xl font-semibold text-xs sm:text-sm transition-colors border border-surface-200 dark:border-surface-700 shadow-subtle"
                  title="Compare original & compressed quality"
                >
                  <Eye className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                  <span>Preview</span>
                </button>

                <button
                  onClick={handleSingleDownload}
                  className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 bg-brand-600 text-white rounded-xl font-semibold text-xs sm:text-sm hover:bg-brand-700 transition-colors shadow-subtle"
                  title="Download Compressed Image"
                >
                  <Download className="w-4 h-4" />
                  <span>Save</span>
                </button>
              </>
            )}

            {showPerImageControls && (
              <button
                type="button"
                onClick={() => setShowSettings((prev) => !prev)}
                className={`relative ml-auto sm:ml-0 p-2.5 sm:p-2 rounded-lg transition-colors flex-shrink-0 cursor-pointer ${
                  showSettings || hasCustomSettings
                    ? 'text-brand-600 dark:text-brand-400 bg-brand-50 dark:bg-brand-950/60 border border-brand-200 dark:border-brand-800'
                    : 'text-surface-400 dark:text-surface-500 hover:text-brand-600 dark:hover:text-brand-400 hover:bg-surface-100 dark:hover:bg-surface-800'
                }`}
                title="Custom quality & resolution for this image"
                aria-label="Toggle custom compression settings"
                aria-expanded={showSettings}
              >
                <SlidersHorizontal className="w-4 h-4" />
                {hasCustomSettings && (
                  <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-brand-600 dark:bg-brand-400" />
                )}
              </button>
            )}

            <button
              onClick={() => onRemove(item.id)}
              className={`${showPerImageControls ? '' : 'ml-auto sm:ml-0 '}p-2.5 sm:p-2 text-surface-400 dark:text-surface-500 hover:text-danger hover:bg-danger-50 dark:hover:bg-danger-950/40 rounded-lg transition-colors flex-shrink-0`}
              title="Remove File"
              aria-label="Remove image"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>

        </div>

        </div>

        {/* Per-Image Compression Quality & Resolution Scaling Dropdown (shown when > 1 image) */}
        {showPerImageControls && showSettings && (
          <div className="pt-3 border-t border-surface-100 dark:border-surface-800 animate-fade-in">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-5">
              <div className="flex flex-col gap-1 sm:gap-1.5">
                <label className="text-xs sm:text-sm font-semibold text-surface-700 dark:text-surface-300 flex justify-between">
                  <span>Compression Quality</span>
                  <span className="font-bold text-brand-600 dark:text-brand-400 tabular-nums">{effectiveQuality}%</span>
                </label>
                <input
                  type="range"
                  min="5"
                  max="95"
                  value={effectiveQuality}
                  onChange={(e) => onUpdateSettings?.(item.id, { customQuality: Number(e.target.value) })}
                  className="w-full my-auto"
                />
              </div>

              <div className="flex flex-col gap-1 sm:gap-1.5">
                <label className="text-xs sm:text-sm font-semibold text-surface-700 dark:text-surface-300 flex justify-between">
                  <span>Resolution Scaling</span>
                  <span className="font-bold text-brand-600 dark:text-brand-400 tabular-nums">{effectiveScale}%</span>
                </label>
                <input
                  type="range"
                  min="20"
                  max="100"
                  step="5"
                  value={effectiveScale}
                  onChange={(e) => onUpdateSettings?.(item.id, { customScalePercent: Number(e.target.value) })}
                  className="w-full my-auto"
                />
              </div>
            </div>

            {hasCustomSettings && (
              <div className="flex justify-end mt-2">
                <button
                  type="button"
                  onClick={() => onResetSettings?.(item.id)}
                  className="text-xs font-semibold text-surface-500 dark:text-surface-400 hover:text-brand-600 dark:hover:text-brand-400 underline underline-offset-2 cursor-pointer"
                >
                  Reset to global settings
                </button>
              </div>
            )}
          </div>
        )}

      </div>

      {/* Before / After Comparison Modal */}
      {showComparison && item.status === 'success' && (
        <BeforeAfterSlider 
          originalUrl={item.previewUrl} 
          compressedUrl={item.compressedUrl} 
          originalSize={item.originalSize}
          compressedSize={item.compressedSize}
          fileName={item.name}
          onClose={() => setShowComparison(false)}
        />
      )}
    </>
  );
}
