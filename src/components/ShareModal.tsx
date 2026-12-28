import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { NebulaRenderer } from '../engine/nebulaRenderer';
import {
  buildShareUrl,
  buildSinglePagePdfBlob,
  canvasToBlob,
  copyTextToClipboard,
  getSafeExportDimensions,
  PRINT_FORMATS,
  printCanvasAtFormat,
  renderHaikuExportCanvas,
  slugifyHaikuFilename,
  triggerBlobDownload,
  type PrintFormatId,
} from '../engine/share';
import type { HaikuLines } from '../types';

interface ShareModalProps {
  isOpen: boolean;
  lines: HaikuLines;
  formattedDate: string;
  masterSeed: number;
  createdAt: number;
  renderer: NebulaRenderer | null;
  onClose: () => void;
}

type ShareTab = 'share' | 'print';

export const ShareModal: React.FC<ShareModalProps> = ({
  isOpen,
  lines,
  formattedDate,
  masterSeed,
  createdAt,
  renderer,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<ShareTab>('share');
  const [selectedFormat, setSelectedFormat] = useState<PrintFormatId>('a4');
  const [copiedState, setCopiedState] = useState<'none' | 'link' | 'text'>('none');
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);

  const feedbackTimerRef = useRef<number | null>(null);

  const activeSpec = useMemo(
    () => PRINT_FORMATS.find((f) => f.id === selectedFormat) ?? PRINT_FORMATS[1],
    [selectedFormat],
  );

  const shareUrl = useMemo(
    () => buildShareUrl({ lines, masterSeed, createdAt }),
    [lines, masterSeed, createdAt],
  );

  const showFeedback = (msg: string) => {
    setStatusMessage(msg);
    if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => setStatusMessage(null), 2600);
  };

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  // Render crisp scaled preview whenever modal opens or selected print format changes
  useEffect(() => {
    if (!isOpen || !renderer) return;
    const previewMaxH = 420;
    const aspect = activeSpec.widthPx / activeSpec.heightPx;
    const previewH = previewMaxH;
    const previewW = Math.round(previewH * aspect);
    const canvas = renderHaikuExportCanvas(renderer, {
      lines,
      formattedDate,
      width: previewW,
      height: previewH,
      ringRadiusRatio: activeSpec.ringRadiusRatio,
      centerYRatio: activeSpec.centerYRatio,
    });
    setPreviewDataUrl(canvas.toDataURL('image/png'));
  }, [isOpen, renderer, lines, formattedDate, activeSpec]);

  if (!isOpen) return null;

  const handleCopyLink = async () => {
    const ok = await copyTextToClipboard(shareUrl);
    if (ok) {
      setCopiedState('link');
      showFeedback('Interactive link copied');
      window.setTimeout(() => setCopiedState('none'), 2200);
    }
  };

  const handleCopyPoemText = async () => {
    const text = lines.filter((l) => l.trim()).join('\n');
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedState('text');
      showFeedback('Poem text copied');
      window.setTimeout(() => setCopiedState('none'), 2200);
    }
  };

  const handleShareOrDownloadImage = async () => {
    if (!renderer || isExporting) return;
    setIsExporting(true);
    try {
      const canvas = renderHaikuExportCanvas(renderer, {
        lines,
        formattedDate,
        width: 1600,
        height: 2000,
        ringRadiusRatio: 0.315,
        centerYRatio: 0.475,
      });
      const blob = await canvasToBlob(canvas);
      const filename = slugifyHaikuFilename(lines, 'share');
      const file = new File([blob], filename, { type: 'image/png' });

      // Prefer native mobile/desktop OS Share Sheet when files sharing is supported
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        try {
          await navigator.share({
            title: 'haiko',
            text: lines.filter((l) => l.trim()).join(' / '),
            files: [file],
          });
          showFeedback('Shared');
          return;
        } catch (err) {
          // User cancelled native sheet — do not force download
          if (err instanceof Error && err.name === 'AbortError') return;
        }
      }

      triggerBlobDownload(blob, filename);
      showFeedback('Image saved');
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadPrintPng = async () => {
    if (!renderer || isExporting) return;
    setIsExporting(true);
    try {
      const { width, height } = getSafeExportDimensions(activeSpec);
      const canvas = renderHaikuExportCanvas(renderer, {
        lines,
        formattedDate,
        width,
        height,
        ringRadiusRatio: activeSpec.ringRadiusRatio,
        centerYRatio: activeSpec.centerYRatio,
      });
      const blob = await canvasToBlob(canvas);
      const filename = slugifyHaikuFilename(lines, `${activeSpec.id}-300dpi`);

      // On mobile browsers where file sharing is supported, open native Save/Share sheet
      const isMobile = window.matchMedia?.('(pointer: coarse)').matches;
      if (isMobile && typeof navigator.share === 'function' && typeof navigator.canShare === 'function') {
        const file = new File([blob], filename, { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({ title: `haiko — ${activeSpec.label}`, files: [file] });
            showFeedback(`${activeSpec.label} ready`);
            return;
          } catch (err) {
            if (err instanceof Error && err.name === 'AbortError') return;
          }
        }
      }

      triggerBlobDownload(blob, filename);
      showFeedback(`${activeSpec.label} 300 DPI PNG saved`);
    } finally {
      setIsExporting(false);
    }
  };

  const handlePrintPdf = async () => {
    if (!renderer || isExporting) return;
    const isMobile =
      window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 640;

    const { width, height } = getSafeExportDimensions(activeSpec);
    const canvas = renderHaikuExportCanvas(renderer, {
      lines,
      formattedDate,
      width,
      height,
      ringRadiusRatio: activeSpec.ringRadiusRatio,
      centerYRatio: activeSpec.centerYRatio,
    });

    if (!isMobile) {
      // Desktop: open native print dialog pre-sized to A5 / A4 / A3 / Square
      printCanvasAtFormat(canvas, activeSpec);
      return;
    }

    // Mobile: build a real physical-size PDF (A5 / A4 / A3 / Square) and open the native
    // Share/Print sheet (or PDF download) since many mobile browsers no-op window.print()
    setIsExporting(true);
    try {
      const pdfBlob = buildSinglePagePdfBlob(canvas, activeSpec);
      const filename = slugifyHaikuFilename(lines, activeSpec.id, 'pdf');

      if (
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function'
      ) {
        const pdfFile = new File([pdfBlob], filename, { type: 'application/pdf' });
        if (navigator.canShare({ files: [pdfFile] })) {
          try {
            await navigator.share({
              title: `haiko — ${activeSpec.label} Print`,
              files: [pdfFile],
            });
            showFeedback(`${activeSpec.label} PDF ready`);
            return;
          } catch (err) {
            if (err instanceof Error && err.name === 'AbortError') return;
          }
        }
      }

      triggerBlobDownload(pdfBlob, filename);
      showFeedback(`${activeSpec.label} PDF saved`);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Share or print haiku"
    >
      {/* Subtle backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-neutral-950/15 backdrop-blur-[2px] transition-opacity"
      />

      {/* Clean minimalist sheet/card */}
      <div
        style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
        className="relative z-10 w-full sm:max-w-[420px] bg-white/95 backdrop-blur-xl border-t sm:border border-neutral-900/10 rounded-t-3xl sm:rounded-3xl shadow-2xl shadow-neutral-950/10 px-6 pt-5 pb-6 flex flex-col gap-5"
      >
        {/* Header with subtle segmented tabs & close button */}
        <div className="flex items-center justify-between">
          <div
            role="tablist"
            aria-label="Share modes"
            className="inline-flex items-center p-1 rounded-full bg-neutral-900/[0.045] border border-neutral-900/[0.06]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'share'}
              onClick={() => setActiveTab('share')}
              className={`px-4 py-1.5 rounded-full text-[11px] uppercase tracking-[0.16em] transition-all duration-200 cursor-pointer ${
                activeTab === 'share'
                  ? 'bg-white text-neutral-900 shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-800'
              }`}
            >
              Share
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'print'}
              onClick={() => setActiveTab('print')}
              className={`px-4 py-1.5 rounded-full text-[11px] uppercase tracking-[0.16em] transition-all duration-200 cursor-pointer ${
                activeTab === 'print'
                  ? 'bg-white text-neutral-900 shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-800'
              }`}
            >
              Print
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close share menu"
            className="p-2 rounded-full text-neutral-400 hover:text-neutral-800 hover:bg-neutral-900/5 transition-colors cursor-pointer"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
            >
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        {activeTab === 'share' ? (
          <div className="flex flex-col gap-3">
            {/* Live interactive link card */}
            <button
              type="button"
              onClick={handleCopyLink}
              data-testid="share-copy-link"
              className="group w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl border border-neutral-900/10 hover:border-neutral-900/25 bg-white hover:bg-neutral-50/70 transition-all text-left cursor-pointer"
            >
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="text-[12px] font-medium tracking-[0.06em] uppercase text-neutral-800">
                  {copiedState === 'link' ? 'Link Copied' : 'Copy Interactive Link'}
                </span>
                <span className="text-[11px] text-neutral-400 truncate">
                  Opens this living circle, branches &amp; hums directly
                </span>
              </div>
              <span className="shrink-0 text-neutral-400 group-hover:text-neutral-800 transition-colors">
                {copiedState === 'link' ? (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 6L9 17l-5-5" />
                  </svg>
                ) : (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                  </svg>
                )}
              </span>
            </button>

            {/* Share or download high-res image */}
            <button
              type="button"
              onClick={handleShareOrDownloadImage}
              disabled={isExporting}
              data-testid="share-image-button"
              className="group w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl border border-neutral-900/10 hover:border-neutral-900/25 bg-white hover:bg-neutral-50/70 transition-all text-left cursor-pointer disabled:opacity-50"
            >
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="text-[12px] font-medium tracking-[0.06em] uppercase text-neutral-800">
                  {isExporting ? 'Preparing Image…' : 'Share Image'}
                </span>
                <span className="text-[11px] text-neutral-400">
                  High-resolution PNG for messages &amp; stories
                </span>
              </div>
              <span className="shrink-0 text-neutral-400 group-hover:text-neutral-800 transition-colors">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
                  <polyline points="16 6 12 2 8 6" />
                  <line x1="12" y1="2" x2="12" y2="15" />
                </svg>
              </span>
            </button>

            {/* Copy poem plain text */}
            <button
              type="button"
              onClick={handleCopyPoemText}
              className="w-full flex items-center justify-between px-4 py-2.5 rounded-2xl text-neutral-500 hover:text-neutral-800 hover:bg-neutral-900/[0.03] transition-colors text-left cursor-pointer"
            >
              <span className="text-[11px] uppercase tracking-[0.14em]">
                {copiedState === 'text' ? 'Poem Copied' : 'Copy Poem Text'}
              </span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {/* Scaled live sheet preview */}
            <div className="w-full h-[185px] rounded-2xl bg-neutral-100/75 border border-neutral-900/[0.06] flex items-center justify-center p-3 overflow-hidden">
              {previewDataUrl ? (
                <img
                  src={previewDataUrl}
                  alt={`${activeSpec.label} print preview`}
                  className="max-h-full max-w-full rounded-sm shadow-md shadow-neutral-900/10 border border-neutral-900/[0.06] object-contain"
                />
              ) : (
                <div className="text-[11px] text-neutral-400">Rendering preview…</div>
              )}
            </div>

            {/* Paper format selector: A5, A4, A3, Square */}
            <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Print size">
              {PRINT_FORMATS.map((fmt) => {
                const isSelected = fmt.id === selectedFormat;
                return (
                  <button
                    key={fmt.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    data-testid={`print-format-${fmt.id}`}
                    onClick={() => setSelectedFormat(fmt.id)}
                    className={`flex flex-col items-center justify-center py-2.5 px-1.5 rounded-2xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'border-neutral-900/40 bg-neutral-900/[0.04] text-neutral-900'
                        : 'border-neutral-900/10 bg-white text-neutral-500 hover:border-neutral-900/25 hover:text-neutral-800'
                    }`}
                  >
                    <span className="text-[12px] font-medium tracking-[0.08em]">
                      {fmt.label}
                    </span>
                    <span className="font-mono-num text-[9px] opacity-65 mt-0.5">
                      {fmt.id === 'square' ? '20×20cm' : fmt.dimensionsMm.replace(' mm', '')}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Selected size technical details */}
            <div className="flex items-center justify-between px-1 text-[10.5px] text-neutral-400 font-mono-num">
              <span>{activeSpec.subtitle}</span>
              <span>
                {activeSpec.dimensionsMm} · 300 DPI
              </span>
            </div>

            {/* Print / Download actions */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleDownloadPrintPng}
                disabled={isExporting}
                data-testid="print-download-png"
                className="px-4 py-2.5 rounded-full text-[11px] uppercase tracking-[0.14em] text-neutral-800 bg-white border border-neutral-900/20 hover:border-neutral-900/45 transition-all cursor-pointer disabled:opacity-50"
              >
                {isExporting ? 'Rendering…' : 'Save 300 DPI'}
              </button>
              <button
                type="button"
                onClick={handlePrintPdf}
                disabled={isExporting}
                data-testid="print-pdf-button"
                className="px-4 py-2.5 rounded-full text-[11px] uppercase tracking-[0.14em] text-white bg-neutral-900 hover:bg-neutral-800 transition-all cursor-pointer disabled:opacity-50"
              >
                Print / PDF
              </button>
            </div>
          </div>
        )}

        {/* Quiet status feedback line */}
        {statusMessage && (
          <p className="text-center font-mono-num text-[10.5px] tracking-[0.14em] uppercase text-emerald-800/80">
            {statusMessage}
          </p>
        )}
      </div>
    </div>
  );
};
