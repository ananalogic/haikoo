import React, { useEffect } from 'react';

interface GuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const GuideModal: React.FC<GuideModalProps> = ({ isOpen, onClose }) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  return (
    <div
      className={`fixed inset-0 z-50 overflow-hidden flex items-end sm:items-center justify-center p-0 sm:p-6 ${
        isOpen ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
      role="dialog"
      aria-modal={isOpen}
      aria-hidden={!isOpen}
      aria-label="A Note on Haiko"
    >
      {/* Subtle backdrop — fades in and out slowly */}
      <div
        onClick={onClose}
        className={`fixed inset-0 bg-neutral-950/15 backdrop-blur-[2px] transition-opacity duration-[850ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${
          isOpen ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Minimalist glass guide card — glides up slowly and retracts at the exact same pace on mobile & desktop */}
      <div
        style={{ paddingBottom: 'max(1.4rem, env(safe-area-inset-bottom))' }}
        className={`relative z-10 w-full sm:max-w-[440px] max-h-[86dvh] overflow-y-auto stories-scroll bg-white/95 backdrop-blur-xl border-t sm:border border-neutral-900/10 rounded-t-3xl sm:rounded-3xl shadow-2xl shadow-neutral-950/10 px-6 pt-5 pb-6 flex flex-col gap-5 text-[#2D2D2D] transition-[transform,opacity] duration-[850ms] ease-[cubic-bezier(0.32,0.72,0,1)] will-change-transform ${
          isOpen
            ? 'translate-y-0 opacity-100 sm:scale-100'
            : 'translate-y-[105%] sm:translate-y-10 opacity-100 sm:opacity-0 sm:scale-[0.985]'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[11px] uppercase tracking-[0.2em] font-medium text-[#2D2D2D]">
              A Note on Haiko
            </h2>
            <p className="font-poetic italic text-[13px] mt-0.5 text-[#2D2D2D]">
              Words painted into a living ink circle
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guide"
            className="p-2 rounded-full text-[#2D2D2D] hover:bg-neutral-900/5 transition-colors cursor-pointer"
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

        {/* 4 concise scannable steps */}
        <div className="flex flex-col gap-3.5 text-left">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 w-6 h-6 rounded-full bg-neutral-900/[0.05] text-[#2D2D2D] flex items-center justify-center shrink-0">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <line x1="6" y1="7" x2="18" y2="7" />
                <line x1="4" y1="12" x2="20" y2="12" />
                <line x1="6" y1="17" x2="18" y2="17" />
              </svg>
            </span>
            <div>
              <h3 className="text-[11.5px] font-medium uppercase tracking-[0.1em] text-[#2D2D2D]">
                Haiku Rhythm
              </h3>
              <p className="text-[12.5px] leading-relaxed mt-0.5 text-[#2D2D2D]">
                Write across three lines. Quiet counters light up with a green dot when a line hits
                5, 7, or 5 syllables, without ever blocking free writing.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <span className="mt-0.5 w-6 h-6 rounded-full bg-neutral-900/[0.05] text-[#2D2D2D] flex items-center justify-center shrink-0">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <path d="M18.5 6.5a9 9 0 1 1-13 0" />
              </svg>
            </span>
            <div>
              <h3 className="text-[11.5px] font-medium uppercase tracking-[0.1em] text-[#2D2D2D]">
                Words Become Ink
              </h3>
              <p className="text-[12.5px] leading-relaxed mt-0.5 text-[#2D2D2D]">
                Each word paints the open circle clockwise by meaning. Using 2 or more words from
                the same family sprouts a branch; 3 or more words grow deeper forks and splatters.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <span className="mt-0.5 w-6 h-6 rounded-full bg-neutral-900/[0.05] text-[#2D2D2D] flex items-center justify-center shrink-0">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              </svg>
            </span>
            <div>
              <h3 className="text-[11.5px] font-medium uppercase tracking-[0.1em] text-[#2D2D2D]">
                Touch &amp; Listen
              </h3>
              <p className="text-[12.5px] leading-relaxed mt-0.5 text-[#2D2D2D]">
                Hover on desktop or tap on mobile over any branch to gently sway it, glow the words
                that grew it, and hear its low melodic hum.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <span className="mt-0.5 w-6 h-6 rounded-full bg-neutral-900/[0.05] text-[#2D2D2D] flex items-center justify-center shrink-0">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
                <polyline points="16 6 12 2 8 6" />
                <line x1="12" y1="2" x2="12" y2="15" />
              </svg>
            </span>
            <div>
              <h3 className="text-[11.5px] font-medium uppercase tracking-[0.1em] text-[#2D2D2D]">
                Preserve, Share &amp; Print
              </h3>
              <p className="text-[12.5px] leading-relaxed mt-0.5 text-[#2D2D2D]">
                Preserve plays your poem&apos;s melody and saves it to Living Branches. Share copies
                a live link, saves an image, or prints in A5, A4, A3, or Square.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
