import React, { useState, useEffect } from 'react';
import { Eye, X } from 'lucide-react';

export default function BeforeAfterSlider({ originalUrl, compressedUrl, fileName, onClose }) {
  const [imgSrc, setImgSrc] = useState(compressedUrl || originalUrl);

  useEffect(() => {
    setImgSrc(compressedUrl || originalUrl);
  }, [compressedUrl, originalUrl]);

  const handleImgError = () => {
    if (originalUrl && imgSrc !== originalUrl) {
      setImgSrc(originalUrl);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-surface-900/70 dark:bg-black/80 backdrop-blur-xs p-3 sm:p-4 animate-fade-in">
      <div className="bg-white dark:bg-[#131b2e] border border-surface-200 dark:border-surface-800 rounded-2xl shadow-modal max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden transition-colors">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 sm:py-4 border-b border-surface-200 dark:border-surface-800 bg-surface-50 dark:bg-[#0e1626] flex-shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <div className="p-1.5 sm:p-2 bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-400 rounded-lg flex-shrink-0">
              <Eye className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-semibold text-surface-900 dark:text-white text-sm truncate" title={fileName}>{fileName}</h3>
              <p className="text-xs text-surface-500 dark:text-surface-400 truncate">Compressed Image Quality Preview</p>
            </div>
          </div>
          <button 
            onClick={onClose} 
            className="p-2 text-surface-500 dark:text-surface-400 hover:text-surface-900 dark:hover:text-white hover:bg-surface-200 dark:hover:bg-surface-800 rounded-lg transition-colors flex-shrink-0"
            aria-label="Close preview"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Clean Compressed Image Preview Area */}
        <div className="p-3 sm:p-6 flex-1 flex flex-col items-center justify-center bg-surface-100 dark:bg-[#0b0f19] min-h-[220px] sm:min-h-[360px] overflow-auto">
          <img 
            src={imgSrc} 
            onError={handleImgError}
            alt={fileName}
            className="max-h-[65vh] sm:max-h-[480px] w-full object-contain block rounded-lg shadow-sm"
          />
        </div>

      </div>
    </div>
  );
}
