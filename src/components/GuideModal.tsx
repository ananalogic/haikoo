import React, { useEffect, useState } from 'react';

interface GuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface OnboardingStep {
  title: string;
  body: string;
}

const STEPS: readonly OnboardingStep[] = [
  {
    title: 'Haiku Rhythm',
    body: 'Write across three lines. Quiet counters light up with a green dot when a line hits 5, 7, or 5 syllables, without ever blocking free writing.',
  },
  {
    title: 'Words Become Ink',
    body: 'Each word paints the open circle clockwise by meaning. Using 2 or more words from the same family sprouts a branch; 3 or more words grow deeper forks and splatters.',
  },
  {
    title: 'Touch & Listen',
    body: 'Hover on desktop or tap on mobile over any branch to gently sway it, glow the words that grew it, and hear its low melodic hum.',
  },
  {
    title: 'Preserve, Share & Print',
    body: "Preserve plays your poem's melody and saves it to Living Branches. Share copies a live link, saves an image, or prints in A5, A4, A3, or Square.",
  },
];

// Open-top circle geometry: 1 o'clock (-60deg) sweeping 300deg clockwise to 11 o'clock (240deg)
const RING_RADIUS = 194;
const RING_CX = 210;
const RING_CY = 210;
const START_ANGLE = -Math.PI / 3;
const END_ANGLE = (4 * Math.PI) / 3;
const ARC_LENGTH = 2 * Math.PI * RING_RADIUS * (300 / 360);

const START_X = (RING_CX + RING_RADIUS * Math.cos(START_ANGLE)).toFixed(2);
const START_Y = (RING_CY + RING_RADIUS * Math.sin(START_ANGLE)).toFixed(2);
const END_X = (RING_CX + RING_RADIUS * Math.cos(END_ANGLE)).toFixed(2);
const END_Y = (RING_CY + RING_RADIUS * Math.sin(END_ANGLE)).toFixed(2);
const OPEN_ARC_PATH = `M ${START_X} ${START_Y} A ${RING_RADIUS} ${RING_RADIUS} 0 1 1 ${END_X} ${END_Y}`;

export const GuideModal: React.FC<GuideModalProps> = ({ isOpen, onClose }) => {
  const [stepIndex, setStepIndex] = useState<number>(0);

  // Reset cleanly to step 1 whenever the note opens
  useEffect(() => {
    if (isOpen) {
      setStepIndex(0);
    }
  }, [isOpen]);

  // Keyboard navigation: Escape closes, ArrowRight advances, ArrowLeft goes back
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        setStepIndex((prev) => (prev < STEPS.length - 1 ? prev + 1 : 0));
      } else if (e.key === 'ArrowLeft') {
        setStepIndex((prev) => (prev > 0 ? prev - 1 : STEPS.length - 1));
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const currentStep = STEPS[stepIndex];
  const isLastStep = stepIndex === STEPS.length - 1;
  const progress = (stepIndex + 1) / STEPS.length;
  const dashOffset = ARC_LENGTH * (1 - progress);

  const handleNext = () => {
    if (isLastStep) {
      setStepIndex(0);
    } else {
      setStepIndex((prev) => prev + 1);
    }
  };

  return (
    <div
      className={`fixed inset-0 z-50 overflow-hidden bg-white transition-[opacity,translate] duration-[750ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${
        isOpen
          ? 'opacity-100 translate-y-0 pointer-events-auto'
          : 'opacity-0 translate-y-6 pointer-events-none'
      }`}
      role="dialog"
      aria-modal={isOpen}
      aria-hidden={!isOpen}
      aria-label="A Note on Haiko"
    >
      {/* Top header keeping the quiet haiko mark and close action */}
      <div
        style={{ paddingTop: 'max(1.15rem, env(safe-area-inset-top))' }}
        className="fixed top-0 left-0 right-0 z-20 flex items-center justify-between px-4 sm:px-10 pb-4 pointer-events-none"
      >
        <div
          aria-label="haiko"
          className="flex items-center px-1.5 sm:px-2.5 py-1.5 text-[#919191]"
        >
          <svg
            viewBox="0 0 86 26"
            className="h-[22px] sm:h-[29px] w-auto select-none"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M 2 2.2 V 23.8" />
            <path d="M 2 16.5 A 6.6 6.6 0 0 1 15.2 16.5 V 23.8" />
            <circle cx="28.6" cy="16.8" r="6.9" />
            <path d="M 35.5 9.9 V 23.8" />
            <path d="M 43.2 9.9 V 23.8" />
            <circle cx="43.2" cy="4.2" r="1.05" fill="currentColor" stroke="none" />
            <path d="M 51 2.2 V 23.8" />
            <path d="M 51.3 17.1 L 61.2 9.9" />
            <path d="M 55.0 14.4 L 62.0 23.8" />
            <path d="M 79.1 10.9 A 6.9 6.9 0 1 1 71.1 10.9" />
          </svg>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close A Note on Haiko"
          className="pointer-events-auto p-2 rounded-full text-[#919191] hover:text-[#2D2D2D] hover:bg-neutral-900/5 transition-colors cursor-pointer"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          >
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        </button>
      </div>

      {/* Centered Dynamic Open-Circle Onboarding Wheel */}
      <div className="w-full h-full flex items-center justify-center px-5 pb-14 sm:pb-0">
        <div className="relative w-[min(86vw,340px)] h-[min(86vw,340px)] sm:w-[min(72vh,460px)] sm:h-[min(72vh,460px)] flex items-center justify-center">
          {/* Open-top circle track + smooth clockwise stepping-stone progress arc */}
          <svg
            viewBox="0 0 420 420"
            className="absolute inset-0 w-full h-full overflow-visible pointer-events-none"
            aria-hidden="true"
          >
            {/* Subtle full 1-to-11 open ring track */}
            <path
              d={OPEN_ARC_PATH}
              fill="none"
              stroke="#E3E3E3"
              strokeWidth="1.35"
              strokeLinecap="round"
            />
            {/* Dynamic clockwise stepping-stone progress arc */}
            <path
              d={OPEN_ARC_PATH}
              fill="none"
              stroke="#767676"
              strokeWidth="1.95"
              strokeLinecap="round"
              strokeDasharray={ARC_LENGTH}
              strokeDashoffset={dashOffset}
              style={{
                transition: 'stroke-dashoffset 850ms cubic-bezier(0.32, 0.72, 0, 1)',
              }}
            />
          </svg>

          {/* Centered onboarding copy & controls inside the circle */}
          <div className="relative z-10 w-[78%] sm:w-[76%] flex flex-col items-center text-center">
            <div
              key={stepIndex}
              className="flex flex-col items-center animate-[fadeIn_550ms_ease-out]"
            >
              <h2 className="text-[11px] sm:text-[13px] uppercase tracking-[0.2em] font-normal text-[#2D2D2D]">
                {currentStep.title}
              </h2>
              <p className="mt-3 sm:mt-4 text-[12px] sm:text-[13.5px] leading-relaxed text-[#2D2D2D] max-w-[260px] sm:max-w-[300px]">
                {currentStep.body}
              </p>
            </div>

            {/* Write a poem + Next buttons inside the circle */}
            <div className="mt-7 sm:mt-10 flex items-center justify-center gap-2.5 sm:gap-3.5">
              <button
                type="button"
                onClick={onClose}
                data-testid="guide-write-button"
                className="px-4 sm:px-5 py-2 rounded-full text-[11px] sm:text-[12px] tracking-[0.06em] text-[#2D2D2D] bg-neutral-100/90 hover:bg-neutral-200/80 border border-neutral-900/[0.06] transition-colors duration-300 cursor-pointer"
              >
                Write a poem
              </button>
              <button
                type="button"
                onClick={handleNext}
                data-testid="guide-next-button"
                className="px-5 sm:px-6 py-2 rounded-full text-[11px] sm:text-[12px] tracking-[0.06em] text-[#2D2D2D] bg-neutral-100/90 hover:bg-neutral-200/80 border border-neutral-900/[0.06] transition-colors duration-300 cursor-pointer"
              >
                {isLastStep ? 'Start over' : 'Next'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom-left editorial title & subtitle */}
      <div
        style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
        className="fixed bottom-0 left-0 z-20 px-6 sm:px-10 pointer-events-none select-none"
      >
        <p className="text-[22px] sm:text-[34px] font-light tracking-[0.06em] uppercase text-[#919191] leading-none">
          A Note on Haiko
        </p>
        <p className="mt-1.5 text-[11px] sm:text-[12.5px] font-light tracking-[0.02em] text-[#919191]">
          Words painted into a living ink circle
        </p>
      </div>
    </div>
  );
};
