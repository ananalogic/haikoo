import React from 'react';
import type { SavedHaiku, WordVisualProfile } from '../types';

interface ArchiveDrawerProps {
  isOpen: boolean;
  poems: SavedHaiku[];
  activePoemId: string | null;
  onClose: () => void;
  onSelectPoem: (poem: SavedHaiku) => void;
  onDeletePoem: (id: string) => void;
}

function buildStoryPreviewGradient(tokens: WordVisualProfile[]): string {
  const meaningful = tokens.filter((t) => t.category !== 'function');
  const source = meaningful.length > 0 ? meaningful : tokens;

  if (source.length === 0) {
    return 'linear-gradient(135deg, #f3f4f6 0%, #e5e7eb 100%)';
  }

  const stops = source.slice(0, 4).map((t, idx, arr) => {
    const pct = arr.length === 1 ? 50 : Math.round((idx / (arr.length - 1)) * 100);
    const sat = Math.round(Math.min(95, t.saturation * 100));
    const lum = Math.round(Math.max(12, Math.min(86, t.luminance * 100)));
    return `hsl(${Math.round(t.hue)}deg ${sat}% ${lum}%) ${pct}%`;
  });

  if (source.length === 1) {
    const t = source[0];
    const s1 = `hsl(${Math.round(t.hue)}deg ${Math.round(t.saturation * 95)}% ${Math.round(t.luminance * 100)}%)`;
    const s2 = `hsl(${Math.round(t.secondaryHue)}deg ${Math.round(t.saturation * 88)}% ${Math.round(Math.min(88, t.luminance * 100 + 12))}%)`;
    return `linear-gradient(135deg, ${s1} 0%, ${s2} 100%)`;
  }

  return `linear-gradient(135deg, ${stops.join(', ')})`;
}

function formatArchiveDate(ts: number): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleDateString();
  }
}

export const ArchiveDrawer: React.FC<ArchiveDrawerProps> = ({
  isOpen,
  poems,
  activePoemId,
  onClose,
  onSelectPoem,
  onDeletePoem,
}) => {
  return (
    <>
      {/* Soft backdrop */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-black/10 backdrop-blur-[2px] transition-opacity duration-500 ${
          isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Slide-over drawer */}
      <aside
        aria-label="Living Branches Archive"
        aria-hidden={!isOpen}
        className={`fixed top-0 right-0 z-50 h-full w-full max-w-sm bg-white/92 backdrop-blur-xl border-l border-neutral-900/8 shadow-2xl shadow-neutral-950/8 flex flex-col transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-7 pt-7 pb-5 border-b border-neutral-900/6">
          <div>
            <h2 className="text-xs uppercase tracking-[0.22em] text-neutral-800 font-medium">
              Living Branches
            </h2>
            <p className="text-[11px] text-neutral-400 mt-1">
              {poems.length} {poems.length === 1 ? 'preserved haiku' : 'preserved haikus'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close archive"
            className="w-8 h-8 rounded-full flex items-center justify-center text-neutral-400 hover:text-neutral-800 hover:bg-neutral-900/5 transition-colors cursor-pointer"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M2 2l10 10M12 2L2 12" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto stories-scroll px-6 py-5 space-y-3.5">
          {poems.length === 0 ? (
            <div className="h-56 flex flex-col items-center justify-center text-center px-6">
              <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-indigo-950/15 via-amber-300/25 to-sky-300/25 mb-3.5" />
              <p className="font-poetic italic text-sm text-neutral-500">
                No preserved poems yet.
              </p>
              <p className="text-xs text-neutral-400 mt-1.5 leading-relaxed">
                Preserve a haiku to keep its words and living branches here.
              </p>
            </div>
          ) : (
            poems.map((poem) => {
              const isSelected = poem.id === activePoemId;
              const gradientCss = buildStoryPreviewGradient(poem.tokens);
              return (
                <div
                  key={poem.id}
                  onClick={() => onSelectPoem(poem)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectPoem(poem);
                    }
                  }}
                  className={`group relative rounded-2xl p-4 transition-all duration-300 cursor-pointer border text-left ${
                    isSelected
                      ? 'bg-neutral-900/[0.045] border-neutral-900/20 shadow-sm'
                      : 'bg-white/60 hover:bg-neutral-900/[0.025] border-neutral-900/8 hover:border-neutral-900/16'
                  }`}
                >
                  {/* Unique Gradient Story ribbon */}
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-6 h-6 rounded-full shadow-inner ring-1 ring-black/8 shrink-0"
                        style={{ background: gradientCss }}
                      />
                      <span className="text-[10px] uppercase tracking-[0.16em] text-neutral-400 font-mono-num">
                        {formatArchiveDate(poem.createdAt)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-neutral-400/80 font-mono-num tracking-wider">
                        {poem.syllables.join('·')}
                      </span>
                      <button
                        type="button"
                        aria-label="Delete saved haiku"
                        title="Delete poem"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeletePoem(poem.id);
                        }}
                        className="opacity-0 group-hover:opacity-100 focus:opacity-100 w-6 h-6 rounded-full flex items-center justify-center text-neutral-400 hover:text-red-600 hover:bg-red-500/10 transition-all cursor-pointer"
                      >
                        <svg
                          width="12"
                          height="12"
                          viewBox="0 0 14 14"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.4"
                        >
                          <path
                            d="M2.5 4h9M5.2 4V2.6c0-.4.3-.7.7-.7h2.2c.4 0 .7.3.7.7V4M4 4l.6 7.4c0 .5.4.9.9.9h3c.5 0 .9-.4.9-.9L10 4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </button>
                    </div>
                  </div>

                  {/* Haiku lines */}
                  <div className="font-poetic text-[15px] leading-relaxed text-[#2D2D2D] space-y-0.5 pl-0.5">
                    {poem.lines.map((line, i) => (
                      <p key={i} className="truncate">
                        {line.trim() || <span className="text-neutral-300 italic">—</span>}
                      </p>
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </>
  );
};
