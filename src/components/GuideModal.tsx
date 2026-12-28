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
      className={`fixed inset-0 z-50 overflow-hidden bg-white transition-[opacity,translate] duration-[1350ms] ease-in-out ${
        isOpen
          ? 'opacity-100 translate-y-0 pointer-events-auto'
          : 'opacity-0 translate-y-3 pointer-events-none'
      }`}
      role="dialog"
      aria-modal={isOpen}
      aria-hidden={!isOpen}
      aria-label="A Note on Haiko"
    >
      {/* Top header keeping the quiet haiko mark */}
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
      </div>

      {/* Centered Dynamic Open-Circle Onboarding Wheel (30% larger) */}
      <div className="w-full h-full flex items-center justify-center px-3 sm:px-6 pb-16 sm:pb-0">
        <div className="relative w-[min(92vw,420px)] h-[min(92vw,420px)] sm:w-[min(78vh,600px)] sm:h-[min(78vh,600px)] flex items-center justify-center">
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
              strokeWidth="1.25"
              strokeLinecap="round"
            />
            {/* Dynamic clockwise stepping-stone progress arc */}
            <path
              d={OPEN_ARC_PATH}
              fill="none"
              stroke="#767676"
              strokeWidth="1.85"
              strokeLinecap="round"
              strokeDasharray={ARC_LENGTH}
              strokeDashoffset={dashOffset}
              style={{
                transition: 'stroke-dashoffset 1150ms cubic-bezier(0.37, 0, 0.63, 1)',
              }}
            />
          </svg>

          {/* Centered onboarding copy & home-style pill buttons inside the circle */}
          <div className="relative z-10 w-[80%] sm:w-[78%] flex flex-col items-center text-center">
            <div
              key={stepIndex}
              className="flex flex-col items-center animate-[fadeIn_900ms_ease-in-out]"
            >
              <h2 className="text-[13px] sm:text-[17px] uppercase tracking-[0.22em] font-normal text-[#2D2D2D]">
                {currentStep.title}
              </h2>
              <p className="mt-3.5 sm:mt-5 text-[14px] sm:text-[17px] leading-relaxed text-[#818181] max-w-[275px] sm:max-w-[400px]">
                {currentStep.body}
              </p>
            </div>

            {/* Home-style pill buttons inside the circle */}
            <div className="mt-8 sm:mt-12 flex items-center justify-center gap-3 sm:gap-3.5">
              <button
                type="button"
                onClick={onClose}
                data-testid="guide-write-button"
                className="px-4.5 sm:px-5 py-2.5 sm:py-2 rounded-full text-[11px] sm:text-xs uppercase tracking-[0.18em] text-neutral-500 hover:text-neutral-800 bg-white/85 backdrop-blur-md border border-neutral-900/10 hover:border-neutral-900/25 transition-all duration-300 cursor-pointer"
              >
                Write a poem
              </button>
              <button
                type="button"
                onClick={handleNext}
                data-testid="guide-next-button"
                className="px-5 sm:px-6 py-2.5 sm:py-2 rounded-full text-[11px] sm:text-xs uppercase tracking-[0.18em] text-neutral-600 hover:text-neutral-900 bg-white/85 backdrop-blur-md border border-neutral-900/14 hover:border-neutral-900/30 transition-all duration-300 cursor-pointer"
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
        <p className="mt-1.5 text-[11px] sm:text-[12.5px] font-light tracking-[0.02em] text-[#B8B8B8]">
          Words painted into a living ink circle
        </p>
      </div>
    </div>
  );
};
