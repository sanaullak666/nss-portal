import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, FileText, Trash2, UploadCloud } from 'lucide-react';

export default function FileDropzone({
  id = 'file-upload',
  accept = '.pdf,.jpg,.jpeg,.png',
  file = null,
  onChange,
  error = '',
  title = 'Upload NSS Certificate / ID Card',
  subtitle = 'PDF, JPG, PNG · Max 150 KB',
  existingUrl = null,
  existingLabel = 'View Current Certificate'
}) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');

  useEffect(() => {
    if (file && file.type && file.type.startsWith('image/')) {
      const url = URL.createObjectURL(file);
      setPreviewUrl(url);
      return () => URL.revokeObjectURL(url);
    }
    setPreviewUrl('');
  }, [file]);

  const forwardFiles = (files) => {
    if (!files || files.length === 0) return;
    onChange?.({
      target: {
        files,
        value: files[0]?.name || ''
      }
    });
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    if (e.dataTransfer?.files?.length) {
      forwardFiles(e.dataTransfer.files);
    }
  };

  const handleClear = () => {
    if (inputRef.current) inputRef.current.value = '';
    onChange?.({ target: { files: [], value: '' } });
  };

  const hasError = Boolean(error);
  const hasValidFile = Boolean(file) && !hasError;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[13px] font-semibold text-[#172033]">{title}</span>
        {existingUrl && (
          <a
            href={existingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-semibold text-[#991B1B] hover:underline"
          >
            {existingLabel}
          </a>
        )}
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`rounded-xl border-2 border-dashed p-5 transition-all duration-150 ${
          hasError
            ? 'border-[#DC2626] bg-[#FEF2F2]/60'
            : hasValidFile
            ? 'border-[#15803D] bg-[#F0FDF4]/60'
            : dragging
            ? 'border-[#991B1B] bg-[#FEF2F2]/70'
            : 'border-[#E2E8F0] bg-white hover:border-[#991B1B]/60 hover:bg-[#F8FAFC]'
        }`}
      >
        <input
          ref={inputRef}
          id={id}
          type="file"
          accept={accept}
          onChange={onChange}
          className="hidden"
        />

        {hasValidFile ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="Uploaded file preview"
                    className="w-12 h-12 rounded-lg object-cover border border-[#E2E8F0] shrink-0 bg-white"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-lg bg-[#F0FDF4] border border-[#15803D]/25 text-[#15803D] flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5" strokeWidth={1.6} />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#172033] truncate">{file.name}</div>
                  <div className="text-xs text-[#15803D] font-medium flex items-center gap-1 mt-0.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                    <span>{(file.size / 1024).toFixed(1)} KB &middot; Ready for submission</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-xs font-semibold text-[#172033] cursor-pointer"
                >
                  Replace
                </button>
                <button
                  type="button"
                  onClick={handleClear}
                  aria-label="Remove file"
                  className="p-1.5 rounded-lg border border-red-200 text-[#DC2626] hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>
            </div>

            <div className="w-full h-1.5 rounded-full bg-emerald-100 overflow-hidden">
              <div className="h-full w-full bg-[#15803D] rounded-full" />
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center text-center gap-2">
            <div className="w-11 h-11 rounded-full bg-[#FEF2F2] text-[#991B1B] flex items-center justify-center">
              <UploadCloud className="w-5 h-5" strokeWidth={1.6} />
            </div>
            <div className="text-sm font-medium text-[#172033]">
              Drag &amp; drop your file here, or{' '}
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="text-[#991B1B] hover:text-[#B91C1C] font-semibold underline cursor-pointer"
              >
                Browse files
              </button>
            </div>
            <p className="text-xs text-[#64748B]">{subtitle}</p>
          </div>
        )}
      </div>

      {hasError && (
        <div className="flex items-center gap-1.5 text-xs font-medium text-[#DC2626] px-1">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
